"""Điều phối nạp danh mục (story 3.1, 4.1). Mỗi mô-đun tự ghi bảng của mình (AD-2);
tệp này dựng dữ liệu rồi truyền cho `catalog.service` và `fleet.service`.

`seed_all` chạy trong một giao dịch: hỏng ở bước nào thì không để lại dữ liệu dở dang.
Mã Dock và mã Xe sinh theo thứ tự `STATIONS`. Story 3.7 đổi thứ tự (thêm Bãi ký túc xá ở đầu):
CSDL nạp trước đó chạy `seed_all(..., sync=True)` (lệnh `seed-catalog --sync`) để ranh, bãi, Dock,
vùng và xe theo mã khớp lần nạp mới.
Chạy lại không tạo dữ liệu trùng (mọi bảng kiểm theo khóa tự nhiên).
"""

import logging
import math
import random
import string
from collections.abc import Callable

from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.enums import CampusCode, VehicleStatus, VehicleType
from app.modules.catalog import service as catalog
from app.modules.catalog.models import Campus
from app.modules.fleet import service as fleet
from app.seed import catalog_data as data
from app.seed.osm_data import CAMPUS_BOUNDARY, ROUTE_LINES

_ALPHABET = string.ascii_lowercase + string.digits
_log = logging.getLogger(__name__)
STALE_HINT = (
    "CSDL nạp theo dữ liệu cũ (%d Bãi xe khác dữ liệu nạp hiện tại): chạy `seed-catalog --sync`"
)


class StaleSeedError(ValueError):
    """CSDL đã nạp theo dữ liệu cũ mà lệnh nạp thường được gọi (cần `--sync`)."""


# Khóa advisory của PostgreSQL cho việc nạp: hai lần khởi động api cùng lúc không nạp chồng nhau.
_SEED_LOCK = 20261128


def inside(campus: CampusCode, p: tuple[float, float]) -> bool:
    """Điểm có nằm trong ranh giới Cơ sở không (thuật toán tia trên dữ liệu OSM)."""
    poly = CAMPUS_BOUNDARY[campus.value]
    x, y = p
    hit = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1], strict=True):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def place_inside(
    campus: CampusCode, center_xz: tuple[float, float], dx: float, dz: float
) -> tuple[float, float]:
    """Điểm cách tâm bãi (dx, dz) mét; ra ngoài ranh giới thì kéo dần về tâm bãi."""
    c = data.CAMPUS_CENTERS[campus]
    for k in (1.0, 0.75, 0.5, 0.25, 0.0):
        p = data.offset(c, center_xz[0] + dx * k, center_xz[1] + dz * k)
        if inside(campus, p):
            return p
    raise ValueError(f"Tâm bãi {center_xz} nằm ngoài ranh giới Cơ sở {campus}")


def catalog_seed() -> catalog.CatalogSeed:
    stations = []
    for spec in data.STATIONS:
        center = data.CAMPUS_CENTERS[spec.campus]
        # Dock ở vị trí ghi trong dữ liệu; không ghi thì xếp ở mép bắc bãi, cách nhau 6 m.
        offsets = spec.dock_offsets or tuple(
            (-3 * (spec.docks - 1) + 6 * i, -spec.radius_m + 4) for i in range(spec.docks)
        )
        docks = [place_inside(spec.campus, (spec.x, spec.z), dx, dz) for dx, dz in offsets]
        stations.append(
            catalog.StationSeed(
                campus=spec.campus,
                name=spec.name,
                center=data.offset(center, spec.x, spec.z),
                radius_m=spec.radius_m,
                capacity=spec.capacity,
                docks=docks,
            )
        )
    return catalog.CatalogSeed(
        campus_names=data.CAMPUS_NAMES,
        campus_centers=data.CAMPUS_CENTERS,
        campus_boundaries={c: CAMPUS_BOUNDARY[c.value] for c in CampusCode},
        route_lines=list(ROUTE_LINES.values()),
        route_corridor_m=data.ROUTE_CORRIDOR_M,
        stations=stations,
        tariffs=data.TARIFFS,
        tariff_effective_from=data.TARIFF_EFFECTIVE_FROM,
    )


def vehicle_codes() -> list[tuple[data.StationSpec, list[tuple[str, VehicleType]]]]:
    """Mã và Loại xe của từng bãi theo thứ tự nạp.

    Mã đánh số tiếp trong mỗi Cơ sở (N-01, N-02...), lần lượt theo thứ tự bãi trong `data.STATIONS`
    và Loại xe trong `spec.fleet`. Không cần CSDL: dùng chung cho `vehicle_plan` và tệp xuất cho mô
    hình 3D (nhãn mã trên xe theo đúng dữ liệu nạp).
    """
    out: list[tuple[data.StationSpec, list[tuple[str, VehicleType]]]] = []
    per_campus: dict[CampusCode, int] = {}
    for spec in data.STATIONS:
        rows: list[tuple[str, VehicleType]] = []
        for vt, n in spec.fleet.items():
            for _ in range(n):
                per_campus[spec.campus] = per_campus.get(spec.campus, 0) + 1
                rows.append((f"{spec.campus.value}-{per_campus[spec.campus]:02d}", vt))
        out.append((spec, rows))
    return out


async def vehicle_plan(session: AsyncSession) -> list[fleet.VehicleSeed]:
    """50 Xe sinh tất định (mã thiết bị, mã QR, pin không đổi giữa các lần nạp)."""
    rng = random.Random(data.SEED)
    plan: list[fleet.VehicleSeed] = []
    for spec, rows in vehicle_codes():
        campus_id, station_id = await catalog.station_ref(session, spec.campus, spec.name)
        types = [vt for _, vt in rows]
        for i, (code, vt) in enumerate(rows):
            device_code = "dev-" + "".join(rng.choice(_ALPHABET) for _ in range(12))
            qr_token = "".join(rng.choice(_ALPHABET) for _ in range(20))
            battery = 100 if vt is VehicleType.BIKE else rng.randint(45, 100)
            status = VehicleStatus.AVAILABLE
            if code in data.STATUS_OVERRIDES:
                status, battery = data.STATUS_OVERRIDES[code]
                if status is VehicleStatus.LOW_BATTERY and vt is VehicleType.BIKE:
                    raise ValueError(f"{code} là xe đạp, không thể đặt trạng thái pin yếu")
            if spec.row_axis:
                # Bãi dạng dải: một hàng dọc trục bãi, cách đều.
                t = (i + 0.5) / len(types) - 0.5
                dx, dz = (spec.row_axis[0] * t * spec.row_len, spec.row_axis[1] * t * spec.row_len)
            else:
                # Xe đỗ thành vòng trong bán kính bãi.
                angle = 2 * math.pi * i / len(types)
                r = spec.radius_m * 0.6
                dx, dz = r * math.cos(angle), r * math.sin(angle)
            pos = place_inside(spec.campus, (spec.x, spec.z), dx, dz)
            plan.append(
                fleet.VehicleSeed(
                    code=code,
                    vehicle_type=vt,
                    campus_id=campus_id,
                    station_id=station_id,
                    device_code=device_code,
                    qr_token=qr_token,
                    status=status,
                    battery_pct=battery,
                    position=pos,
                )
            )
    return plan


async def is_empty(session: AsyncSession) -> bool:
    return (await session.execute(select(func.count()).select_from(Campus))).scalar_one() == 0


async def seed_all(
    sessionmaker: async_sessionmaker[AsyncSession],
    provision_key: str | Callable[[], str],
    *,
    if_empty: bool = False,
    sync: bool = False,
) -> dict[str, int] | None:
    """Nạp toàn bộ. `if_empty` thì bỏ qua nếu đã có Cơ sở (dùng lúc api khởi động).

    `sync` (story 3.7): bản ghi đã có thì ghi đè cho khớp dữ liệu nạp (ranh, Bãi xe, Dock theo mã,
    vùng, Xe theo mã); kết quả có thêm khóa `<bảng>_doi`. Không xóa dòng nào.
    `provision_key` có thể là hàm: chỉ gọi khi thật sự nạp, để api khởi động trên CSDL đã có
    dữ liệu không bị chặn vì thiếu khóa.
    """
    if if_empty and sync:
        raise ValueError("if_empty và sync không dùng cùng nhau")
    async with sessionmaker() as session, session.begin():
        await session.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _SEED_LOCK})
        seed = catalog_seed()
        if if_empty and not await is_empty(session):
            if stale := await catalog.count_stale_stations(session, seed):
                _log.warning(STALE_HINT, stale)
            return None
        if not sync and (stale := await catalog.count_stale_stations(session, seed)):
            # Nạp thường chỉ thêm dòng thiếu: trên CSDL cũ sẽ ra nửa cũ nửa mới (Bãi mới không có
            # Dock, không có xe).
            raise StaleSeedError(STALE_HINT % stale)
        key = provision_key() if callable(provision_key) else provision_key
        added = await catalog.seed_catalog(session, seed, sync=sync)
        plan = await vehicle_plan(session)
        if sync:
            added["vehicle_doi"] = await fleet.sync_vehicles(session, plan)
        added["vehicle"] = await fleet.seed_vehicles(session, key, plan)
        return added
