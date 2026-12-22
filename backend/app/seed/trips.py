"""Chuyến mẫu và một tuần vận hành, lấy từ trình sinh lịch sử (story 5.9; B0, 14/12/2026).

`uv run python -m app.cli seed-trips [--demo] [--seed N] [--end YYYY-MM-DD] [--days 63] [--reset]`

Chuyến lấy từ `history.generate("ml", seed, end)`, đúng trình sinh của `hist_*` (`seed-history`),
nên bảng `trip`, báo cáo, mô hình dự báo kể cùng một câu chuyện: cùng nhịp giờ, cùng Người thuê,
cùng Xe. Chạy `seed-history` và `seed-trips` với cùng `--seed`, `--end`, `--demo`. Mỗi Chuyến:

- chọn Bảng giá có hiệu lực lúc bắt đầu, tính Cước bằng `compute_fare`, trừ Ví bằng
  `wallet.apply_txn` khóa `trip:<id>` lúc trả xe như luồng thật (ví thiếu thì nạp lúc mở khóa,
  khóa `seed:topup:<id>`); đồng hồ giả đặt đúng lúc của từng lời gọi;
- Sự kiện lái của trình sinh ghi vào `driving_event`, rồi tính Điểm lái bằng trọng số hiện hành
  và chép trọng số lên Chuyến, như hook đóng Chuyến (`trips.scoring.on_trip_end`);
- bản tin dọc tuyến của Xe ảo (`sim_routes`), pin giảm từ mức đầu tới mức cuối của Chuyến;
- cờ `is_seed`. Không gọi `support.notify`, không phát sự kiện: không sinh Cảnh báo, thông báo.

Phần vận hành quanh các Chuyến (lịch sử trạng thái, bảo trì, Báo hỏng, lệnh xe, Đặt giữ, tình
huống gài sẵn, khiếu nại) ở `ops_week`. Khiếu nại đã quyết hoàn tiền qua `wallet.apply_txn` khóa
`complaint:<id>` như `complaints.decide`, xếp theo thời gian cùng các lần trừ Cước. Mọi dòng mẫu
có khóa `5eed5eed…` (`marks`), riêng `trip` có thêm `is_seed`.

Chạy lại cùng seed, `end`, `demo` không đổi gì. Đã có dữ liệu mẫu của lần chạy khác thì báo lỗi;
`--reset` xóa toàn bộ dữ liệu mẫu (kể cả của lệnh cũ trước B0) rồi ghi lại. Không có SQL thô.
"""

import heapq
import random
import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from itertools import pairwise
from typing import Any
from zoneinfo import ZoneInfo

from geoalchemy2 import WKTElement
from sqlalchemy import and_, delete, exists, func, insert, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import (
    ComplaintStatus,
    DrivingEventKind,
    DrivingEventSource,
    LockState,
    RenterKind,
    UserRole,
    VehicleType,
    ViolationStatus,
    WalletTxnKind,
)
from app.modules.accounts import repo as accounts_repo
from app.modules.accounts import service as accounts
from app.modules.catalog.models import Station, Tariff
from app.modules.catalog.pricing import compute_fare
from app.modules.fleet import driving
from app.modules.fleet.models import (
    DrivingEvent,
    MaintenancePeriod,
    Telemetry,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.modules.trips.models import Reservation, Trip, TripPhoto
from app.modules.wallet import service as wallet
from app.modules.wallet.models import Complaint, Wallet, WalletTxn
from app.seed import history as hist
from app.seed import ops_week
from app.seed.accounts import SAMPLE_ACCOUNTS, SAMPLE_PASSWORD
from app.seed.history_db import CatalogMissing, _Tariffs
from app.seed.marks import is_seed_id, seed_uuid
from app.seed.sim_routes import length_m, sim_routes

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
PROFILE = "ml"
DEFAULT_SEED = hist.DEFAULT_SEED
DEFAULT_DAYS = hist.PROFILES[PROFILE].days
MIN_DAYS = 2
MAX_LAG = timedelta(days=3)  # `--end` cũ nhất so với lúc chạy

_FAMILY = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Võ", "Đặng", "Bùi"]
_MIDDLE = ["Thị", "Văn", "Minh", "Ngọc", "Gia", "Thanh", "Quốc", "Bảo", "Hữu", "Khánh"]
_GIVEN = ["An", "Bình", "Chi", "Dũng", "Giang", "Hải", "Khoa", "Linh", "My", "Nam", "Phúc",
          "Quyên", "Sơn", "Tâm", "Uyên", "Vy", "Yến", "Trâm", "Nhi", "Đạt"]  # fmt: skip
_TOPUPS = (50_000, 100_000, 200_000)
# Khoảng cách giữa hai bản tin mẫu dọc tuyến (mét), và số bản tin tối đa của một Chuyến.
_FIX_EVERY_M = 25.0
_MAX_FIXES = 60
# Quãng đường dư từ mức này (so với cả Chuyến) thì vẽ thêm vòng đi rồi quay lại.
_DETOUR = 0.3
_CHUNK = 2000

Coord = tuple[float, float]


class SeedConflict(RuntimeError):
    """CSDL đã có dữ liệu mẫu của lần chạy khác (seed, ngày kết thúc, kịch bản khác)."""


# ---------- Tuyến cho bản tin ----------


@dataclass(frozen=True, slots=True)
class _Edge:
    to: str
    types: frozenset[str]
    points: list[Coord]
    length: float


def _graph() -> dict[str, list[_Edge]]:
    g: dict[str, list[_Edge]] = {}
    for r in sim_routes()["routes"]:
        pts = [(float(x), float(y)) for x, y in r["points"]]
        g.setdefault(r["from"], []).append(
            _Edge(r["to"], frozenset(r["types"]), pts, length_m(pts))
        )
    return g


class _Paths:
    """Tuyến vẽ bản tin giữa hai bãi: nối các tuyến của Xe ảo, đường ngắn nhất theo Loại xe."""

    def __init__(self) -> None:
        self.g = _graph()
        self.at = {a: es[0].points[0] for a, es in self.g.items()}
        self.cache: dict[tuple[str, str, str], list[Coord]] = {}

    def _shortest(self, a: str, b: str, vt: str) -> list[Coord] | None:
        heap: list[tuple[float, int, str, list[Coord]]] = [(0.0, 0, a, [])]
        seen: set[str] = set()
        n = 0
        while heap:
            dist, _, node, pts = heapq.heappop(heap)
            if node == b and pts:
                return pts
            if node in seen:
                continue
            seen.add(node)
            for e in self.g.get(node, []):
                if vt in e.types and e.to != node:
                    n += 1
                    heapq.heappush(heap, (dist + e.length, n, e.to, pts + e.points))
        return None

    def path(self, a: str, b: str, vt: str) -> list[Coord]:
        k = (a, b, vt)
        if k not in self.cache:
            pts: list[Coord] | None
            if a != b:
                pts = self._shortest(a, b, vt)
            else:
                raise ValueError("đi rồi về bãi cũ thì dùng round_trip")
            self.cache[k] = pts or []
        return self.cache[k]

    def track(self, a: str, b: str, vt: str, metres: float, n: int) -> list[Coord]:
        """`n` bản tin dọc tuyến của một Chuyến. Quãng đường dài hơn hẳn đường nối hai bãi (hay về
        lại bãi cũ) thì phần dư là một vòng đi rồi quay lại trước khi tới bãi trả."""
        pts = self.path(a, b, vt) if a != b else []
        extra = metres - length_m(pts) if pts else metres
        if extra > _DETOUR * metres:
            tour = self.round_trip(a, vt, extra, int(n * extra / metres))
            pts = tour + pts[1:] if tour else pts
        return _resample(pts, n) if len(pts) >= 2 else []

    def round_trip(self, a: str, vt: str, metres: float, n: int) -> list[Coord]:
        """Chuyến trả ở chính bãi đã lấy: đi về phía một bãi khác, quay đầu ở nửa quãng đường.
        Tuyến không đủ dài (scooter chỉ chạy trong Cơ sở) thì đi lại nhiều lượt."""
        others = sorted({e.to for es in self.g.values() for e in es} - {a})
        outs = [p for o in others if (p := self.path(a, o, vt))]
        if outs:
            half = metres / 2
            outs.sort(key=length_m)
            out = next((p for p in outs if length_m(p) >= half), outs[-1])
            out = _cut(out, half)
            lap = out + out[-2::-1]
        else:  # bãi chỉ có vòng trong sân
            lap = next((e.points for e in self.g.get(a, []) if e.to == a and vt in e.types), [])
        if len(lap) < 2:
            return []
        # Mỗi lượt giữ ít nhất 8 bản tin, thưa hơn thì đường vẽ cắt ngang qua nhà.
        laps = max(1, min(round(metres / length_m(lap)), n // 8))
        return lap + lap[1:] * (laps - 1)


def _cut(points: list[Coord], metres: float) -> list[Coord]:
    """Đoạn đầu dài `metres` của tuyến; tuyến ngắn hơn thì giữ nguyên."""
    out = [points[0]]
    left = metres
    for a, b in pairwise(points):
        d = length_m([a, b])
        if d >= left:
            f = left / d if d else 0.0
            return [*out, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f)]
        out.append(b)
        left -= d
    return out


def _resample(points: list[Coord], n: int) -> list[Coord]:
    """`n` điểm cách đều dọc tuyến (gồm hai đầu)."""
    seg = [length_m([points[i], points[i + 1]]) for i in range(len(points) - 1)]
    total = sum(seg)
    out: list[Coord] = []
    walked, j = 0.0, 0
    for i in range(n):
        t = total * i / (n - 1)
        while j < len(seg) - 1 and walked + seg[j] < t:
            walked += seg[j]
            j += 1
        a, b = points[j], points[j + 1]
        f = 0.0 if seg[j] == 0 else min(1.0, max(0.0, (t - walked) / seg[j]))
        out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return out


def _point(lon: float, lat: float) -> WKTElement:
    return WKTElement(f"POINT({lon} {lat})", srid=4326)


# ---------- Người thuê ----------


def _email(code: str, kind: str) -> str:
    domain = "st.ueh.edu.vn" if kind == RenterKind.STUDENT.value else "ueh.edu.vn"
    return f"{code.lower().replace('-', '')}.mau@{domain}"


async def _users(session: AsyncSession, h: hist.History) -> dict[uuid.UUID, uuid.UUID]:
    """Một tài khoản mẫu (không mật khẩu, không đăng nhập được) cho mỗi Người thuê của lịch sử,
    đăng ký vài ngày trước Chuyến đầu tiên của người đó."""
    first: dict[uuid.UUID, Any] = {}
    for t in h.trips:
        first.setdefault(t["renter_id"], t["started_at"])
    out = {}
    for r in h.renters:
        email = _email(r["code"], r["renter_kind"])
        pick = random.Random(r["code"])
        name = f"{pick.choice(_FAMILY)} {pick.choice(_MIDDLE)} {pick.choice(_GIVEN)}"
        joined = first.get(r["id"], h.start) - timedelta(days=pick.uniform(1, 14))
        user = await accounts_repo.get_by_email(session, email)
        if user is None:
            user = await accounts.create_account(
                session, email=email, password=None, role=UserRole.RENTER, full_name=name
            )
        if user.created_at > joined:  # cả tài khoản mẫu của lần chạy trước
            user.created_at = user.activated_at = joined
        out[r["id"]] = user.id
    return out


async def _staff(session: AsyncSession, role: UserRole = UserRole.OPERATOR) -> uuid.UUID:
    """Nhân viên mẫu theo vai trò (tạo tài khoản mẫu nếu thiếu): nhân viên vận hành nhận việc, xét
    cờ; Quản trị viên quyết khiếu nại."""
    sample = next(a for a in SAMPLE_ACCOUNTS if a.role is role)
    user = await accounts_repo.get_by_email(session, sample.email)
    if user is None:
        user = await accounts.create_account(
            session,
            email=sample.email,
            password=SAMPLE_PASSWORD,
            role=sample.role,
            full_name=sample.full_name,
        )
    return user.id


# ---------- Xóa dữ liệu mẫu ----------


async def wipe(session: AsyncSession) -> int:
    """Xóa mọi dữ liệu mẫu: Chuyến `is_seed` và thứ gắn vào, các dòng có khóa `5eed5eed…`.

    Ví của người có giao dịch bị xóa tính lại từ các giao dịch còn lại."""
    seed_trips = select(Trip.id).where(Trip.is_seed)
    n = (await session.execute(select(func.count()).select_from(Trip).where(Trip.is_seed))).scalar()
    complaints = select(Complaint.id).where(Complaint.trip_id.in_(seed_trips))
    touched = set(
        (
            await session.execute(
                select(WalletTxn.user_id).where(
                    or_(
                        WalletTxn.trip_id.in_(seed_trips),
                        WalletTxn.complaint_id.in_(complaints),
                        WalletTxn.idempotency_key.like("seed:%"),
                    )
                )
            )
        ).scalars()
    )
    await session.execute(
        delete(WalletTxn).where(
            or_(
                WalletTxn.trip_id.in_(seed_trips),
                WalletTxn.complaint_id.in_(complaints),
                WalletTxn.idempotency_key.like("seed:%"),
            )
        )
    )
    await session.execute(delete(Complaint).where(Complaint.trip_id.in_(seed_trips)))
    await session.execute(delete(TripPhoto).where(TripPhoto.trip_id.in_(seed_trips)))
    await session.execute(
        delete(DrivingEvent).where(
            or_(DrivingEvent.trip_id.in_(seed_trips), is_seed_id(DrivingEvent.id))
        )
    )
    seed_reports = select(DamageReport.id).where(is_seed_id(DamageReport.id))
    await session.execute(
        delete(DamageReportChange).where(DamageReportChange.report_id.in_(seed_reports))
    )
    await session.execute(delete(DamageReport).where(is_seed_id(DamageReport.id)))
    await session.execute(
        update(DamageReport).where(DamageReport.trip_id.in_(seed_trips)).values(trip_id=None)
    )
    for model in (MaintenancePeriod, VehicleCommand, Reservation, VehicleStatusHistory):
        await session.execute(delete(model).where(is_seed_id(model.id)))
    # Bản tin mẫu: khóa mẫu; hoặc của lệnh cũ trước B0 (Chuyến mẫu khóa ngẫu nhiên): trong cửa sổ
    # Chuyến đó và đúng dấu của lệnh cũ (gia tốc 0, 0, 9,81; giờ thiết bị bằng giờ nhận), để không
    # xóa bản tin thật của Xe ảo hay thiết bị.
    await session.execute(
        delete(Telemetry).where(
            or_(
                is_seed_id(Telemetry.id),
                and_(
                    Telemetry.accel_x == 0.0,
                    Telemetry.accel_y == 0.0,
                    Telemetry.accel_z == 9.81,
                    Telemetry.device_ts == Telemetry.received_at,
                    exists().where(
                        and_(
                            Trip.is_seed,
                            ~is_seed_id(Trip.id),
                            Trip.vehicle_id == Telemetry.vehicle_id,
                            Telemetry.received_at >= Trip.started_at,
                            Telemetry.received_at <= Trip.ended_at,
                        )
                    ),
                ),
            )
        )
    )
    await session.execute(delete(Trip).where(Trip.is_seed))
    for user_id in touched:
        sums = (
            await session.execute(
                select(
                    func.coalesce(func.sum(WalletTxn.balance_delta), 0),
                    func.coalesce(func.sum(WalletTxn.debt_delta), 0),
                ).where(WalletTxn.user_id == user_id)
            )
        ).one()
        await session.execute(
            update(Wallet).where(Wallet.user_id == user_id).values(balance=sums[0], debt=sums[1])
        )
    return int(n or 0)


# ---------- Ghi Chuyến ----------


def run_key(seed: int, end: date, demo: bool) -> str:
    """Khóa của một lần chạy: cố định id mẫu và luồng số của `ops_week`."""
    return f"{seed}:{end.isoformat()}:{'demo' if demo else 'plain'}"


async def seed_trips(
    session: AsyncSession,
    *,
    seed: int = DEFAULT_SEED,
    end: date | None = None,
    days: int = DEFAULT_DAYS,
    demo: bool = False,
    reset: bool = False,
) -> dict[str, int]:
    """Sinh Chuyến mẫu và tuần vận hành trong giao dịch của người gọi. Trả số dòng đã ghi."""
    now = clock.now()
    end = end or now.astimezone(TZ).date()
    if days < MIN_DAYS:
        raise ValueError(f"--days phải từ {MIN_DAYS}")
    h = hist.generate(PROFILE, seed, end, demo=demo)
    if not h.end <= now <= h.end + MAX_LAG:
        raise ValueError(
            "ngày kết thúc phải là hôm nay hoặc vài ngày trước: tuần vận hành tính quanh lúc chạy"
        )
    key = run_key(seed, end, demo)
    window_start = max(h.start, h.end - timedelta(days=days))
    # Xe đang bảo trì thật (không phải dữ liệu mẫu) không được chọn cho tình huống gài sẵn.
    in_repair = frozenset(
        (
            await session.execute(
                select(Vehicle.code)
                .join(MaintenancePeriod, MaintenancePeriod.vehicle_id == Vehicle.id)
                .where(MaintenancePeriod.ended_at.is_(None), ~is_seed_id(MaintenancePeriod.id))
            )
        ).scalars()
    )
    plan = ops_week.plan(h, window_start, now, key, exclude=in_repair)
    trip_ids = {t["id"]: seed_uuid("trip", f"{key}:{t['id']}") for t in plan.trips}

    out: dict[str, int] = {"wiped": 0}
    if reset:
        out["wiped"] = await wipe(session)
    have = (
        await session.execute(select(func.count()).select_from(Trip).where(Trip.is_seed))
    ).scalar()
    if have:
        first = next(iter(trip_ids.values()), None)
        if first is not None and await session.get(Trip, first) is not None:
            return {**out, "trips": 0, "skipped": int(have)}
        raise SeedConflict("CSDL đã có Chuyến mẫu của lần chạy khác; chạy lại với --reset để thay")

    vehicles = {
        code: (vid, VehicleType(vt))
        for vid, code, vt in (
            await session.execute(select(Vehicle.id, Vehicle.code, Vehicle.vehicle_type))
        ).all()
    }
    stations = {n: sid for sid, n in (await session.execute(select(Station.id, Station.name)))}
    need = {t["vehicle_code"] for t in plan.trips} | set(ops_week.fleet_specs())
    if missing := sorted(need - set(vehicles)):
        raise CatalogMissing(f"Thiếu Xe {missing[0]}; chạy seed-catalog trước")
    tariffs = list((await session.execute(select(Tariff))).scalars())
    if not tariffs or not stations:
        raise CatalogMissing("chưa có Bãi xe, Bảng giá; chạy seed-catalog trước")
    by_tariff = {t.id: t for t in tariffs}
    pick_tariff = _Tariffs(tariffs)
    users = await _users(session, h)
    staff = await _staff(session)
    admin = await _staff(session, UserRole.ADMIN)
    weights = await driving.current_weights(session)
    limits = {vt.value: await driving.speed_limit(session, vt.value) for vt in VehicleType}
    kinds = {r["id"]: r["renter_kind"] for r in h.renters}
    events_of: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for e in h.events:
        if e["trip_id"] is not None:
            events_of.setdefault(e["trip_id"], []).append(e)
    for t in plan.trips:  # Chuyến hôm nay chép từ tuần trước: Sự kiện lái dời theo
        if "copy_of" in t:
            events_of[t["id"]] = [
                {**e, "ts": e["ts"] + ops_week.REPLAY_LAG} for e in events_of.get(t["copy_of"], [])
            ]

    rows, fixes, events = _build(
        plan.trips,
        trip_ids=trip_ids,
        key=key,
        vehicles=vehicles,
        stations=stations,
        by_tariff=by_tariff,
        pick_tariff=pick_tariff,
        users=users,
        kinds=kinds,
        events_of=events_of,
        weights=weights,
        limits=limits,
        violations=plan.violations,
        ratings=plan.ratings,
        staff=staff,
    )
    for i in range(0, len(rows), _CHUNK):
        await session.execute(insert(Trip), rows[i : i + _CHUNK])
    for i in range(0, len(events), _CHUNK):
        await session.execute(insert(DrivingEvent), events[i : i + _CHUNK])
    for i in range(0, len(fixes), _CHUNK):
        await session.execute(insert(Telemetry), fixes[i : i + _CHUNK])
    complaints, refunds = _complaints(plan, rows, trip_ids, users, admin, key)
    if complaints:
        await session.execute(insert(Complaint), complaints)
    await _charge(session, rows, refunds, seed)
    out.update(
        trips=len(rows),
        skipped=0,
        telemetry=len(fixes),
        driving_event=len(events),
        removed_for_scenarios=plan.removed,
        complaint=len(complaints),
    )
    vehicle_ids = {code: vid for code, (vid, _) in vehicles.items()}
    out.update(
        await ops_week.write(
            session,
            plan,
            key=key,
            vehicles=vehicle_ids,
            users=users,
            trip_ids=trip_ids,
            staff=staff,
        )
    )
    return out


def _build(
    trips: list[dict[str, Any]],
    *,
    trip_ids: dict[uuid.UUID, uuid.UUID],
    key: str,
    vehicles: dict[str, tuple[uuid.UUID, VehicleType]],
    stations: dict[str, uuid.UUID],
    by_tariff: dict[uuid.UUID, Tariff],
    pick_tariff: _Tariffs,
    users: dict[uuid.UUID, uuid.UUID],
    kinds: dict[uuid.UUID, str],
    events_of: dict[uuid.UUID, list[dict[str, Any]]],
    weights: dict[str, Any],
    limits: dict[str, float],
    violations: dict[uuid.UUID, tuple[ViolationStatus, datetime | None]],
    ratings: dict[uuid.UUID, tuple[int, str | None]],
    staff: uuid.UUID,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """Dòng `trip`, bản tin dọc tuyến và Sự kiện lái của các Chuyến từ trình sinh: Bảng giá có
    hiệu lực lúc bắt đầu, Cước bằng `compute_fare`, Điểm lái bằng trọng số hiện hành."""
    paths = _Paths()
    rows: list[dict[str, Any]] = []
    fixes: list[dict[str, Any]] = []
    events: list[dict[str, Any]] = []
    for t in trips:
        tid = trip_ids[t["id"]]
        vid, vt = vehicles[t["vehicle_code"]]
        started, ended = t["started_at"].astimezone(UTC), t["ended_at"].astimezone(UTC)
        seconds = int((ended - started).total_seconds())
        tariff = by_tariff[pick_tariff.at(kinds[t["renter_id"]], vt.value, started)]
        fare = compute_fare(tariff, seconds, t["distance_m"])
        n = max(2, min(_MAX_FIXES, int(t["distance_m"] // _FIX_EVERY_M) + 1))
        track = paths.track(t["start_station"], t["end_station"], vt.value, t["distance_m"], n)
        counts = {k.value: 0 for k in DrivingEventKind}
        for i, e in enumerate(sorted(events_of.get(t["id"], []), key=lambda e: e["ts"])):
            counts[e["kind"]] += 1
            at = e["ts"].astimezone(UTC)
            f = (at - started).total_seconds() / max(seconds, 1)
            lon, lat = track[min(len(track) - 1, int(f * len(track)))] if track else (0.0, 0.0)
            over = e["kind"] == DrivingEventKind.OVERSPEED.value
            events.append(
                {
                    "id": seed_uuid("event", f"{key}:{t['id']}:{i}"),
                    "vehicle_id": vid,
                    "trip_id": tid,
                    "kind": e["kind"],
                    "source": (
                        DrivingEventSource.SERVER if over else DrivingEventSource.DEVICE
                    ).value,
                    "ts": at,
                    "received_at": at + timedelta(seconds=1),
                    "location": _point(lon, lat),
                    "speed_kmh": limits[vt.value] + 4.0 if over else None,
                    "limit_kmh": limits[vt.value] if over else None,
                }
            )
        status, reviewed = violations.get(t["id"], (ViolationStatus.NONE, None))
        rating, comment = ratings.get(t["id"], (None, None))
        end_station = stations.get(t["end_station"])
        rows.append(
            {
                "id": tid,
                "renter_id": users[t["renter_id"]],
                "vehicle_id": vid,
                "tariff_id": tariff.id,
                "started_at": started,
                "ended_at": ended,
                "destination_station_id": end_station,
                "end_station_id": end_station,
                "actual_m": t["distance_m"],
                "billed_m": t["distance_m"],
                "billed_minutes": fare.minutes,
                "fare": fare.total,
                "driving_score": driving.compute_score(counts, weights),
                "score_weights": weights,
                "rating": rating,
                "comment": comment,
                "violation_status": status.value,
                "reviewed_by": staff if reviewed else None,
                "reviewed_at": reviewed,
                "is_seed": True,
            }
        )
        b0, b1 = t["battery_start"], t["battery_end"]
        for i, (lon, lat) in enumerate(track):
            at = started + timedelta(seconds=seconds * i / (len(track) - 1))
            moving = 0 < i < len(track) - 1
            fixes.append(
                {
                    "id": seed_uuid("telemetry", f"{key}:{t['id']}:{i}"),
                    "vehicle_id": vid,
                    "device_ts": at,
                    "received_at": at,
                    "location": _point(lon, lat),
                    "speed_kmh": round(t["distance_m"] / max(seconds, 1) * 3.6, 1)
                    if moving
                    else 0.0,
                    "lock_state": LockState.UNLOCKED.value,
                    "accel_x": 0.0,
                    "accel_y": 0.0,
                    "accel_z": 9.81,
                    "tilt_deg": 4.0,
                    "battery_pct": None
                    if b0 is None
                    else round(b0 + (b1 - b0) * i / (len(track) - 1)),
                    "events": [],
                }
            )
    return rows, fixes, events


async def redraw_tracks(session: AsyncSession) -> dict[str, int]:
    """Vẽ lại lộ trình các Chuyến mẫu có đường vẽ không khớp số km (dữ liệu nạp trước 22/12 vẽ
    Chuyến đi vòng thành đoạn chừng 100 m). Chỉ dời vị trí của bản tin và Sự kiện lái đã có,
    không thêm, không xóa dòng nào; chạy lại không đổi gì."""
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))
    rows = await session.execute(
        select(Trip, Vehicle.vehicle_type, Station.name)
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(Station, Station.id == Trip.end_station_id)
        .where(Trip.is_seed, Trip.ended_at.is_not(None))
        .order_by(Trip.started_at)
    )
    paths = _Paths()
    done = {"trips": 0, "telemetry": 0, "events": 0}
    for trip, vt, station in rows.all():
        fixes = (
            await session.execute(
                select(Telemetry.id, func.ST_X(geom), func.ST_Y(geom))
                .where(
                    Telemetry.vehicle_id == trip.vehicle_id,
                    Telemetry.received_at.between(trip.started_at, trip.ended_at),
                    is_seed_id(Telemetry.id),
                )
                .order_by(Telemetry.received_at)
            )
        ).all()
        if len(fixes) < 2:
            continue
        old = [(float(f[1]), float(f[2])) for f in fixes]
        start = min(paths.at, key=lambda s: length_m([paths.at[s], old[0]]))
        new = paths.track(start, station, vt, trip.actual_m, len(fixes))
        if not new or max(length_m([a, b]) for a, b in zip(old, new, strict=True)) < 1.0:
            continue
        for f, (lon, lat) in zip(fixes, new, strict=True):
            await session.execute(
                update(Telemetry).where(Telemetry.id == f[0]).values(location=_point(lon, lat))
            )
        seconds = max(1.0, (trip.ended_at - trip.started_at).total_seconds())
        events = (
            await session.execute(select(DrivingEvent).where(DrivingEvent.trip_id == trip.id))
        ).scalars()
        for e in events:
            i = int((e.ts - trip.started_at).total_seconds() / seconds * len(new))
            e.location = _point(*new[max(0, min(len(new) - 1, i))])
            done["events"] += 1
        done["trips"] += 1
        done["telemetry"] += len(fixes)
    return done


# ---------- Nối Chuyến mẫu tới hôm qua ----------


async def extend_trips(
    session: AsyncSession, *, seed: int = DEFAULT_SEED, demo: bool = True
) -> dict[str, int]:
    """Thêm Chuyến mẫu từ sau Chuyến mẫu cuối cùng tới 0 giờ hôm nay (giờ Việt Nam), trong giao
    dịch của người gọi. Chỉ thêm, không xóa, không sửa dòng nào đã có.

    Dữ liệu mẫu ghi một lần rồi đứng yên, nên vài ngày sau báo cáo thấy các ngày gần nhất trống
    ("giảm 89%", xe nằm yên). Hàm này lấy Chuyến của trình sinh lịch sử với ngày kết thúc hôm nay,
    giữ các Chuyến bắt đầu sau Chuyến mẫu cuối và kết thúc trước 0 giờ hôm nay, qua cùng đường ghi
    với `seed_trips`: Cước bằng `compute_fare`, trừ Ví bằng `wallet.apply_txn`, Điểm lái, bản tin
    dọc tuyến. Bỏ Chuyến chồng lên Chuyến đã có (cùng Xe, cùng Người thuê) hay rơi vào kỳ bảo trì,
    bỏ Chuyến của tình huống gài sẵn. Không tạo cờ vi phạm, khiếu nại, Cảnh báo, thông báo.

    Chưa có Chuyến mẫu nào (CSDL thật) thì không làm gì. Chạy lại trong ngày không thêm gì.
    """
    now = clock.now()
    today = now.astimezone(TZ).date()
    cutoff = datetime.combine(today, time.min, TZ)
    last = (
        await session.execute(select(func.max(Trip.ended_at)).where(Trip.is_seed))
    ).scalar_one_or_none()
    if last is None or last >= cutoff:
        return {"trips": 0}
    h = hist.generate(PROFILE, seed, today, demo=demo)
    key = f"extend:{run_key(seed, today, demo)}"
    fresh = [
        t
        for t in h.trips
        if t["scenario"] is None and t["started_at"] > last and t["ended_at"] <= cutoff
    ]
    vehicles = {
        code: (vid, VehicleType(vt))
        for vid, code, vt in (
            await session.execute(select(Vehicle.id, Vehicle.code, Vehicle.vehicle_type))
        ).all()
    }
    stations = {n: sid for sid, n in (await session.execute(select(Station.id, Station.name)))}
    tariffs = list((await session.execute(select(Tariff))).scalars())
    if not tariffs or not stations:
        raise CatalogMissing("chưa có Bãi xe, Bảng giá; chạy seed-catalog trước")
    fresh = [t for t in fresh if t["vehicle_code"] in vehicles]
    if not fresh:
        return {"trips": 0}
    users = await _users(session, h)
    # Khoảng bận đã có: Chuyến (mẫu hay thật, kể cả đang mở) và kỳ bảo trì quanh các ngày cần nối.
    lo = min(t["started_at"] for t in fresh)
    busy: dict[Any, list[tuple[datetime, datetime]]] = {}
    for vid, rid, a, b in (
        await session.execute(
            select(Trip.vehicle_id, Trip.renter_id, Trip.started_at, Trip.ended_at).where(
                or_(Trip.ended_at.is_(None), Trip.ended_at > lo)
            )
        )
    ).all():
        for k in (("vehicle", vid), ("renter", rid)):
            busy.setdefault(k, []).append((a, b or now))
    for vid, a, b in (
        await session.execute(
            select(
                MaintenancePeriod.vehicle_id,
                MaintenancePeriod.started_at,
                MaintenancePeriod.ended_at,
            ).where(or_(MaintenancePeriod.ended_at.is_(None), MaintenancePeriod.ended_at > lo))
        )
    ).all():
        busy.setdefault(("vehicle", vid), []).append((a, b or now))

    def free(t: dict[str, Any]) -> bool:
        keys = (("vehicle", vehicles[t["vehicle_code"]][0]), ("renter", users[t["renter_id"]]))
        return not any(
            a < t["ended_at"] and t["started_at"] < b for k in keys for a, b in busy.get(k, [])
        )

    kept = ops_week._no_overlap([t for t in fresh if free(t)])
    rng = random.Random(key)
    ratings: dict[uuid.UUID, tuple[int, str | None]] = {}
    for t in kept:  # cùng tỉ lệ đánh giá như tuần vận hành
        if rng.random() < 0.55:
            rating = rng.choices([5, 4, 3, 2], weights=[50, 30, 14, 6])[0]
            ratings[t["id"]] = (
                rating,
                rng.choice(ops_week._COMMENTS) if rng.random() < 0.35 else None,
            )
    trip_ids = {t["id"]: seed_uuid("trip", f"{key}:{t['id']}") for t in kept}
    events_of: dict[uuid.UUID, list[dict[str, Any]]] = {}
    for e in h.events:
        if e["trip_id"] in trip_ids:
            events_of.setdefault(e["trip_id"], []).append(e)
    rows, fixes, events = _build(
        kept,
        trip_ids=trip_ids,
        key=key,
        vehicles=vehicles,
        stations=stations,
        by_tariff={t.id: t for t in tariffs},
        pick_tariff=_Tariffs(tariffs),
        users=users,
        kinds={r["id"]: r["renter_kind"] for r in h.renters},
        events_of=events_of,
        weights=await driving.current_weights(session),
        limits={vt.value: await driving.speed_limit(session, vt.value) for vt in VehicleType},
        violations={},
        ratings=ratings,
        staff=await _staff(session),
    )
    for i in range(0, len(rows), _CHUNK):
        await session.execute(insert(Trip), rows[i : i + _CHUNK])
    for i in range(0, len(events), _CHUNK):
        await session.execute(insert(DrivingEvent), events[i : i + _CHUNK])
    for i in range(0, len(fixes), _CHUNK):
        await session.execute(insert(Telemetry), fixes[i : i + _CHUNK])
    await _charge(session, rows, [], seed)
    return {
        "trips": len(rows),
        "skipped": len(fresh) - len(rows),
        "telemetry": len(fixes),
        "driving_event": len(events),
    }


def _thousand(x: float) -> int:
    return max(1000, int(round(x / 1000)) * 1000)


def _complaints(
    plan: ops_week.OpsPlan,
    rows: list[dict[str, Any]],
    trip_ids: dict[uuid.UUID, uuid.UUID],
    users: dict[uuid.UUID, uuid.UUID],
    admin: uuid.UUID,
    key: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Dòng `complaint` và các lần hoàn tiền (chưa ghi sổ cái) từ kế hoạch khiếu nại."""
    fares = {r["id"]: r["fare"] for r in rows}
    out, refunds = [], []
    for c in plan.complaints:
        tid = trip_ids[c.trip]
        fare = fares[tid]
        if fare <= 0:
            continue
        requested = min(fare, _thousand(fare * c.requested_share))
        refund = None
        if c.refund_share is not None:
            refund = min(requested, _thousand(requested * c.refund_share)) if c.refund_share else 0
        cid = seed_uuid("complaint", f"{key}:{c.key}")
        decided = c.status is not ComplaintStatus.PENDING
        out.append(
            {
                "id": cid,
                "trip_id": tid,
                "renter_id": users[c.renter],
                "content": c.content,
                "requested_amount": requested,
                "ai_category": c.category.value,
                "ai_summary": c.summary,
                "category": c.category.value,
                "status": c.status.value,
                "refund_amount": refund,
                "decided_by": admin if decided else None,
                "decided_at": c.decided,
                "created_at": c.created,
            }
        )
        if refund:
            refunds.append(
                {
                    "at": c.decided,
                    "user": users[c.renter],
                    "amount": refund,
                    "complaint": cid,
                    "trip": tid,
                    "actor": admin,
                }
            )
    return out, refunds


async def _charge(
    session: AsyncSession,
    rows: list[dict[str, Any]],
    refunds: list[dict[str, Any]],
    seed: int,
) -> None:
    """Ghi sổ cái Ví như luồng thật, theo thứ tự thời gian, đồng hồ giả đặt đúng lúc từng lời gọi:
    lúc mở khóa, ví thiếu Cước thì Người thuê nạp trước; lúc trả xe trừ Cước; lúc Quản trị viên
    quyết khiếu nại thì hoàn tiền. Cùng thời điểm: trừ Cước của Chuyến trước rồi mới nạp."""
    rng = random.Random(f"topup:{seed}")
    steps = [(r["ended_at"], 0, str(r["id"]), r) for r in rows]
    steps += [(f["at"], 1, str(f["complaint"]), f) for f in refunds]
    steps += [(r["started_at"], 2, str(r["id"]), r) for r in rows if r["fare"] > 0]
    prev = clock._now
    try:
        for at, kind, _, r in sorted(steps, key=lambda s: s[:3]):
            clock.set_clock(clock.FakeClock(at))
            if kind == 0 and r["fare"] > 0:
                await wallet.apply_txn(
                    session,
                    r["renter_id"],
                    WalletTxnKind.TRIP_CHARGE,
                    r["fare"],
                    f"trip:{r['id']}",
                    trip_id=r["id"],
                )
            elif kind == 1:
                await wallet.apply_txn(
                    session,
                    r["user"],
                    WalletTxnKind.REFUND,
                    r["amount"],
                    f"complaint:{r['complaint']}",
                    reason="Hoàn tiền khiếu nại",
                    actor_id=r["actor"],
                    trip_id=r["trip"],
                    complaint_id=r["complaint"],
                )
            elif kind == 2:
                balance = await wallet.balance_of(session, r["renter_id"])
                if balance.balance < r["fare"]:
                    await wallet.apply_txn(
                        session,
                        r["renter_id"],
                        WalletTxnKind.TOPUP,
                        rng.choice(_TOPUPS) + r["fare"],
                        f"seed:topup:{r['id']}",
                        # Như lần nạp VNPay thật (`wallet.payments`): màn Ví, hồ sơ Người thuê
                        # không lộ chữ "mẫu".
                        reason="Nạp VNPay",
                    )
    finally:
        clock.set_clock(prev)


async def count_seed_trips(session: AsyncSession) -> int:
    return (
        await session.execute(select(func.count()).select_from(Trip).where(Trip.is_seed))
    ).scalar_one()


async def history_matches(session: AsyncSession, *, seed: int, end: date, demo: bool) -> bool:
    """`hist_trip` có phải từ cùng lần sinh không (so số Chuyến và id Chuyến đầu)."""
    from app.ml.history_models import HistTrip

    h = hist.generate(PROFILE, seed, end, demo=demo)
    n = (await session.execute(select(func.count()).select_from(HistTrip))).scalar()
    return (
        n == len(h.trips)
        and bool(h.trips)
        and (await session.get(HistTrip, h.trips[0]["id"])) is not None
    )
