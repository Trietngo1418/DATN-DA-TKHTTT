"""1.000 Chuyến mẫu đi qua đúng hàm Cước và sổ cái Ví (story 5.9, NFR-11, AD-30).

`uv run python -m app.cli seed-trips --count 1000` sinh Chuyến đã kết thúc trước 0 giờ ngày `end`
(mặc định hôm nay, giờ Việt Nam), trải trên `days` ngày, giờ cao điểm dày hơn, ba Loại xe, hai loại
Người thuê. Mỗi Chuyến:

- chọn Bảng giá bằng `select_tariff`, tính Cước bằng `compute_fare`, trừ Ví bằng `wallet.apply_txn`
  khóa `trip:<id>` như luồng thật (ví thiếu thì nạp trước, khóa `seed:topup:<id>`); đồng hồ giả đặt
  đúng lúc kết thúc Chuyến cho từng lời gọi, nên giờ giao dịch khớp giờ Chuyến;
- đi theo tuyến của Xe ảo (`sim_routes`), ghi bản tin dọc tuyến để màn chi tiết vẽ được lộ trình;
- có cờ `is_seed`. Không gọi `support.notify`, không phát sự kiện: không sinh Cảnh báo, thông báo.

Mã Chuyến và mọi lựa chọn lấy từ `random.Random(seed)`: chạy lại với cùng seed và cùng `end` ra
cùng dữ liệu; Chuyến đã có thì bỏ qua (không ghi đè, không trừ tiền lần hai). Không có SQL thô.
"""

import math
import random
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from geoalchemy2 import WKTElement
from sqlalchemy import func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import (
    LockState,
    RenterKind,
    UserRole,
    VehicleType,
    ViolationStatus,
    WalletTxnKind,
)
from app.modules.accounts import repo as accounts_repo
from app.modules.accounts import service as accounts
from app.modules.catalog import service as catalog
from app.modules.catalog.pricing import compute_fare, select_tariff
from app.modules.fleet.models import Telemetry, Vehicle
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.seed.sim_routes import length_m, sim_routes

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
DEFAULT_SEED = 20261215
DEFAULT_COUNT = 1000
DEFAULT_DAYS = 45

# Người thuê mẫu: 30 sinh viên, 10 giảng viên, nhân viên (loại suy ra từ đuôi email).
_FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Võ", "Đặng", "Bùi"]
_MIDDLE = ["Thị", "Văn", "Minh", "Ngọc", "Gia", "Thanh", "Quốc", "Bảo", "Hữu", "Khánh"]
_GIVEN = ["An", "Bình", "Chi", "Dũng", "Giang", "Hải", "Khoa", "Linh", "My", "Nam", "Phúc",
          "Quyên", "Sơn", "Tâm", "Uyên", "Vy", "Yến", "Trâm", "Nhi", "Đạt"]  # fmt: skip
STUDENTS = 30
STAFF = 10

# Số Chuyến theo giờ trong ngày (6 giờ tới 21 giờ): dày lúc vào học, trưa và tan học.
_HOUR_WEIGHT = {6: 4, 7: 12, 8: 6, 9: 4, 10: 4, 11: 8, 12: 9, 13: 5, 14: 4, 15: 5,
                16: 9, 17: 11, 18: 6, 19: 4, 20: 3, 21: 2}  # fmt: skip
# Tốc độ trung bình (km/h) theo Loại xe.
_SPEED = {VehicleType.E_SCOOTER: (9.0, 16.0), VehicleType.E_BIKE: (12.0, 20.0),
          VehicleType.BIKE: (8.0, 14.0)}  # fmt: skip
_TOPUPS = (50_000, 100_000, 200_000)
_COMMENTS = (
    "Xe chạy êm, phanh ăn.",
    "Pin còn nhiều, đi thoải mái.",
    "Yên hơi lỏng, nhờ kiểm tra giúp.",
    "Khóa xe hơi lâu mới nhận.",
    "Bãi đông, khó tìm chỗ đỗ.",
)
# Khoảng cách giữa hai bản tin mẫu dọc tuyến (mét), và số bản tin tối đa của một Chuyến.
_FIX_EVERY_M = 25.0
_MAX_FIXES = 60

Coord = tuple[float, float]


class CatalogMissing(RuntimeError):
    pass


@dataclass(frozen=True, slots=True)
class _Vehicle:
    id: uuid.UUID
    code: str
    vehicle_type: VehicleType
    campus: str


@dataclass(frozen=True, slots=True)
class _Route:
    start: str
    end: str
    types: frozenset[str]
    campus: str
    points: list[Coord]
    length_m: float


def _uuid(rng: random.Random) -> uuid.UUID:
    return uuid.UUID(int=rng.getrandbits(128), version=4)


def _routes() -> list[_Route]:
    out = []
    for r in sim_routes()["routes"]:
        # Vòng 12 m quanh bãi của Cơ sở A, B quá ngắn để làm Chuyến mẫu.
        if r["from"] == r["to"]:
            continue
        pts = [(float(x), float(y)) for x, y in r["points"]]
        out.append(
            _Route(r["from"], r["to"], frozenset(r["types"]), r["campus"], pts, length_m(pts))
        )
    return out


def _resample(points: list[Coord], total: float) -> list[Coord]:
    """Điểm cách đều dọc tuyến (gồm hai đầu), tối đa `_MAX_FIXES` điểm."""
    n = max(2, min(_MAX_FIXES, int(total // _FIX_EVERY_M) + 1))
    targets = [total * i / (n - 1) for i in range(n)]
    out: list[Coord] = []
    walked = 0.0
    seg = 0
    seg_len = [length_m([points[i], points[i + 1]]) for i in range(len(points) - 1)]
    for t in targets:
        while seg < len(seg_len) - 1 and walked + seg_len[seg] < t:
            walked += seg_len[seg]
            seg += 1
        a, b = points[seg], points[seg + 1]
        f = 0.0 if seg_len[seg] == 0 else min(1.0, max(0.0, (t - walked) / seg_len[seg]))
        out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return out


async def _renters(session: AsyncSession) -> list[tuple[uuid.UUID, RenterKind]]:
    """Người thuê mẫu (tạo nếu thiếu, không mật khẩu nên không đăng nhập được)."""
    out = []
    rng = random.Random(DEFAULT_SEED)
    plan = [(f"sv.mau{i:02d}@st.ueh.edu.vn", RenterKind.STUDENT) for i in range(1, STUDENTS + 1)]
    plan += [(f"gv.mau{i:02d}@ueh.edu.vn", RenterKind.STAFF) for i in range(1, STAFF + 1)]
    for email, kind in plan:
        name = f"{rng.choice(_FAMILY)} {rng.choice(_MIDDLE)} {rng.choice(_GIVEN)}"
        user = await accounts_repo.get_by_email(session, email)
        if user is None:
            user = await accounts.create_account(
                session, email=email, password=None, role=UserRole.RENTER, full_name=name
            )
        out.append((user.id, kind))
    return out


async def _vehicles(session: AsyncSession) -> list[_Vehicle]:
    campuses = await catalog.campus_codes(session)
    rows = await session.execute(
        select(Vehicle.id, Vehicle.code, Vehicle.vehicle_type, Vehicle.campus_id).order_by(
            Vehicle.code
        )
    )
    return [_Vehicle(i, c, VehicleType(t), campuses[cid]) for i, c, t, cid in rows.all()]


def _start_time(rng: random.Random, start: datetime, days: int) -> datetime:
    """Giờ bắt đầu theo trọng số giờ; ngày thường gấp đôi cuối tuần."""
    while True:
        day = start + timedelta(days=rng.randrange(days))
        if day.weekday() >= 5 and rng.random() < 0.5:
            continue
        hour = rng.choices(list(_HOUR_WEIGHT), weights=list(_HOUR_WEIGHT.values()))[0]
        return day.replace(hour=hour, minute=rng.randrange(60), second=rng.randrange(60))


async def seed_trips(
    session: AsyncSession,
    *,
    count: int = DEFAULT_COUNT,
    seed: int = DEFAULT_SEED,
    end: date | None = None,
    days: int = DEFAULT_DAYS,
) -> dict[str, int]:
    """Sinh Chuyến mẫu trong giao dịch của người gọi. Trả số Chuyến thêm mới, bỏ qua, bản tin."""
    vehicles = await _vehicles(session)
    station_rows = await catalog.stations(session)
    stations = {s.name: s.id for s in station_rows}
    station_campus = {s.name: s.campus_code for s in station_rows}
    if not vehicles or not stations:
        raise CatalogMissing("chưa có Xe, Bãi xe; chạy seed-catalog trước")
    routes = _routes()
    renters = await _renters(session)
    by_vehicle: dict[uuid.UUID, list[_Route]] = {}
    for v in vehicles:
        # Tuyến cho Loại xe này, xuất phát từ một Bãi cùng Cơ sở với Xe.
        ok = [
            r
            for r in routes
            if v.vehicle_type.value in r.types and station_campus.get(r.start) == v.campus
        ]
        if ok:
            by_vehicle[v.id] = ok
    usable = [v for v in vehicles if v.id in by_vehicle]

    rng = random.Random(seed)
    end_day = datetime.combine(end or clock.now().astimezone(TZ).date(), datetime.min.time(), TZ)
    start_day = end_day - timedelta(days=days)

    # Rút mọi lựa chọn trước, theo thứ tự cố định, rồi xếp theo giờ: cùng seed ra cùng dữ liệu.
    plan: list[dict[str, Any]] = []
    for _ in range(count):
        trip_id = _uuid(rng)
        v = rng.choice(usable)
        route = rng.choice(by_vehicle[v.id])
        renter_id, kind = rng.choice(renters)
        started = _start_time(rng, start_day, days)
        lo, hi = _SPEED[v.vehicle_type]
        speed = rng.uniform(lo, hi)
        # Thêm thời gian dừng đèn, dắt xe: 30 giây tới 4 phút.
        seconds = int(route.length_m / (speed / 3.6)) + rng.randint(30, 240)
        rated = rng.random() < 0.55
        rating = rng.choices([5, 4, 3, 2], weights=[50, 30, 14, 6])[0] if rated else None
        comment = rng.choice(_COMMENTS) if rated and rng.random() < 0.35 else None
        roll = rng.random()
        violation = (
            ViolationStatus.PENDING
            if roll < 0.02
            else ViolationStatus.CONFIRMED
            if roll < 0.03
            else ViolationStatus.DISMISSED
            if roll < 0.04
            else ViolationStatus.NONE
        )
        # Cờ chờ xét có hạn 24 giờ (K3): cờ cũ hơn ngày cuối của kỳ coi như đã có người xét, để hàng
        # việc chỉ còn vài cờ gần đây thay vì hàng chục cờ quá hạn cả tháng.
        if violation is ViolationStatus.PENDING and started < end_day - timedelta(days=1):
            violation = ViolationStatus.CONFIRMED if roll < 0.01 else ViolationStatus.DISMISSED
        topup = rng.choice(_TOPUPS)
        plan.append(
            {
                "id": trip_id,
                "vehicle": v,
                "route": route,
                "renter_id": renter_id,
                "kind": kind,
                "started": started.astimezone(UTC),
                "seconds": seconds,
                "rating": rating,
                "comment": comment,
                "violation": violation,
                "topup": topup,
            }
        )
    plan.sort(key=lambda p: (p["started"], p["id"]))

    ids = [p["id"] for p in plan]
    existing = set((await session.execute(select(Trip.id).where(Trip.id.in_(ids)))).scalars().all())
    added = fixes = 0
    try:
        for p in plan:
            if p["id"] in existing:
                continue
            v: _Vehicle = p["vehicle"]
            route: _Route = p["route"]
            started: datetime = p["started"]
            ended = started + timedelta(seconds=p["seconds"])
            tariff = await select_tariff(session, p["kind"], v.vehicle_type, started)
            billed_m = round(route.length_m)
            fare = compute_fare(tariff, p["seconds"], billed_m)
            session.add(
                Trip(
                    id=p["id"],
                    renter_id=p["renter_id"],
                    vehicle_id=v.id,
                    tariff_id=tariff.id,
                    started_at=started,
                    ended_at=ended,
                    destination_station_id=stations.get(route.end),
                    end_station_id=stations.get(route.end),
                    actual_m=billed_m,
                    billed_m=billed_m,
                    billed_minutes=fare.minutes,
                    fare=fare.total,
                    rating=p["rating"],
                    comment=p["comment"],
                    violation_status=p["violation"].value,
                    is_seed=True,
                )
            )
            await session.flush()
            fixes += await _telemetry(session, v, route, started, p["seconds"])
            clock.set_clock(clock.FakeClock(ended))
            balance = await wallet.balance_of(session, p["renter_id"])
            if balance.balance < fare.total:
                await wallet.apply_txn(
                    session,
                    p["renter_id"],
                    WalletTxnKind.TOPUP,
                    p["topup"] + fare.total,
                    f"seed:topup:{p['id']}",
                    reason="Nạp mẫu",
                )
            if fare.total > 0:
                await wallet.apply_txn(
                    session,
                    p["renter_id"],
                    WalletTxnKind.TRIP_CHARGE,
                    fare.total,
                    f"trip:{p['id']}",
                    trip_id=p["id"],
                )
            added += 1
    finally:
        # Lệnh chạy ngoài tiến trình api: trả về đồng hồ hệ thống.
        clock.reset_clock()
    return {"trips": added, "skipped": len(existing), "telemetry": fixes}


async def _telemetry(
    session: AsyncSession, v: _Vehicle, route: _Route, started: datetime, seconds: int
) -> int:
    pts = _resample(route.points, route.length_m)
    electric = v.vehicle_type is not VehicleType.BIKE
    step = seconds / (len(pts) - 1)
    speed = route.length_m / max(seconds, 1) * 3.6
    rows = []
    for i, (lon, lat) in enumerate(pts):
        at = started + timedelta(seconds=step * i)
        moving = 0 < i < len(pts) - 1
        rows.append(
            {
                "vehicle_id": v.id,
                "device_ts": at,
                # Nhận ngay lúc gửi: lộ trình lọc theo giờ nhận trong khoảng của Chuyến.
                "received_at": at,
                "location": WKTElement(f"POINT({lon} {lat})", srid=4326),
                "speed_kmh": round(speed, 1) if moving else 0.0,
                "lock_state": LockState.UNLOCKED.value,
                "accel_x": 0.0,
                "accel_y": 0.0,
                "accel_z": 9.81,
                "tilt_deg": round(2 + 3 * math.sin(i), 1),
                # Pin mẫu giảm dần theo quãng đường, xe đạp không có pin.
                "battery_pct": max(20, 90 - int(route.length_m * i / len(pts) / 400))
                if electric
                else None,
                "events": [],
            }
        )
    await session.execute(insert(Telemetry), rows)
    return len(rows)


async def count_seed_trips(session: AsyncSession) -> int:
    return (
        await session.execute(select(func.count()).select_from(Trip).where(Trip.is_seed))
    ).scalar_one()
