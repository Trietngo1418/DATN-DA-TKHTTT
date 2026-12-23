"""Nghiệp vụ catalog. Đợt C: nạp danh mục và Bảng giá (chạy lại được), đọc Bãi xe, Bảng giá.

Dữ liệu nạp do `app/seed` truyền vào (phụ thuộc đi từ seed sang mô-đun, không ngược lại).
Người gọi mở giao dịch (`async with session.begin()`); hàm ở đây không commit.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import datetime

from geoalchemy2 import WKTElement
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import CampusCode, RenterKind, VehicleType, ZoneKind
from app.modules.catalog import pricing, repo
from app.modules.catalog.models import Campus, ChargingDock, Station, Tariff, Zone

Coord = tuple[float, float]

ZONE_NAMES: dict[VehicleType, str] = {
    VehicleType.E_SCOOTER: "Vùng hoạt động scooter điện",
    VehicleType.E_BIKE: "Vùng hoạt động xe đạp điện",
    VehicleType.BIKE: "Vùng hoạt động xe đạp",
}


@dataclass(frozen=True)
class StationSeed:
    campus: CampusCode
    name: str
    center: Coord
    radius_m: int
    capacity: int
    docks: list[Coord] = field(default_factory=list)


@dataclass(frozen=True)
class CatalogSeed:
    campus_names: dict[CampusCode, str]
    campus_centers: dict[CampusCode, Coord]
    campus_boundaries: dict[CampusCode, list[Coord]]
    route_lines: list[list[Coord]]
    route_corridor_m: int
    stations: list[StationSeed]
    tariffs: dict[RenterKind, dict[VehicleType, tuple[int, int, int]]]
    tariff_effective_from: datetime


def _point(c: Coord) -> WKTElement:
    return WKTElement(f"POINT({c[0]} {c[1]})", srid=4326)


def _ring(coords: Sequence[Coord]) -> str:
    return "(" + ", ".join(f"{x} {y}" for x, y in coords) + ")"


def _multipolygon_wkt(polys: Sequence[Sequence[Coord]]) -> str:
    return "MULTIPOLYGON(" + ", ".join(f"({_ring(p)})" for p in polys) + ")"


def _line_wkt(pts: Sequence[Coord]) -> str:
    return "LINESTRING(" + ", ".join(f"{x} {y}" for x, y in pts) + ")"


async def _with_corridors(
    session: AsyncSession, campuses: str, lines: list[str], width: int
) -> str:
    """Vùng cách các Cơ sở và các tuyến tới `width` mét (PostGIS tính buffer theo mét).

    Lỗ giữa hai tuyến gần nhau được lấp, đường biên giản lược khoảng 10 m: vùng gọn vài chục đỉnh,
    quản trị viên vẽ lại được trên bản đồ (giới hạn 500 đỉnh)."""
    parts = [
        f"ST_Buffer(ST_GeomFromText(:{k}, 4326)::geography, :w)::geometry"
        for k in ("campuses", *(f"l{i}" for i in range(len(lines))))
    ]
    union = f"ST_Union(ARRAY[{', '.join(parts)}])"
    sql = text(
        "SELECT ST_AsText(ST_Multi(ST_Union("
        "ST_SimplifyPreserveTopology(ST_MakePolygon(ST_ExteriorRing(d.geom)), 0.0001)))) "
        f"FROM ST_Dump({union}) d"
    )
    params: dict[str, object] = {"campuses": campuses, "w": width}
    params.update({f"l{i}": wkt for i, wkt in enumerate(lines)})
    return (await session.execute(sql, params)).scalar_one()


async def _overwrite(session: AsyncSession, sql: str, params: dict[str, object]) -> int:
    """Chạy một câu UPDATE có điều kiện "khác dữ liệu nạp"; trả số dòng thật sự đổi."""
    return int((await session.execute(text(sql), params)).rowcount or 0)


# Hình học so bằng ST_Equals trên geometry: cùng hình thì không ghi, nên chạy đồng bộ lần hai không
# đổi gì.
_SYNC_CAMPUS = (
    "UPDATE campus SET boundary = ST_GeogFromText(:w) "
    "WHERE id = :id AND NOT ST_Equals(boundary::geometry, ST_GeomFromText(:w, 4326))"
)
_SYNC_STATION = (
    "UPDATE station SET location = ST_GeogFromText(:w), radius_m = :r, capacity = :c "
    "WHERE id = :id AND (NOT ST_Equals(location::geometry, ST_GeomFromText(:w, 4326)) "
    "OR radius_m <> :r OR capacity <> :c)"
)
_SYNC_DOCK = (
    "UPDATE charging_dock SET station_id = :s, location = ST_GeogFromText(:w) "
    "WHERE id = :id AND (station_id <> :s "
    "OR NOT ST_Equals(location::geometry, ST_GeomFromText(:w, 4326)))"
)
_SYNC_ZONE = (
    "UPDATE zone SET area = ST_GeogFromText(:w) "
    "WHERE id = :id AND NOT ST_Equals(area::geometry, ST_GeomFromText(:w, 4326))"
)


_STALE_STATION = (
    "SELECT NOT ST_Equals(location::geometry, ST_GeomFromText(:w, 4326)) "
    "OR radius_m <> :r OR capacity <> :c FROM station WHERE id = :id"
)


async def count_stale_stations(session: AsyncSession, seed: CatalogSeed) -> int:
    """Số Bãi xe của dữ liệu nạp không khớp CSDL đã nạp.

    Bãi tính là lệch khi thiếu trong một Cơ sở đã có, hoặc khác vị trí, bán kính, sức chứa. Khác 0
    nghĩa là CSDL nạp theo seed cũ (ví dụ trước story 3.7), cần `--sync`.
    """
    stale = 0
    for spec in seed.stations:
        campus_id = (
            await session.execute(select(Campus.id).where(Campus.code == spec.campus.value))
        ).scalar_one_or_none()
        if campus_id is None:
            continue
        station_id = (
            await session.execute(
                select(Station.id).where(Station.campus_id == campus_id, Station.name == spec.name)
            )
        ).scalar_one_or_none()
        if station_id is None:
            stale += 1
            continue
        params = {
            "id": station_id,
            "w": f"POINT({spec.center[0]} {spec.center[1]})",
            "r": spec.radius_m,
            "c": spec.capacity,
        }
        if (await session.execute(text(_STALE_STATION), params)).scalar_one():
            stale += 1
    return stale


async def seed_catalog(
    session: AsyncSession, seed: CatalogSeed, *, sync: bool = False
) -> dict[str, int]:
    """Nạp Cơ sở, Bãi xe, Dock sạc, Vùng hoạt động, Bảng giá.

    Đã có thì bỏ qua (kiểm theo khóa tự nhiên), nên chạy lại không tạo dữ liệu trùng.
    `sync` (story 3.7): bản ghi đã có thì ghi đè ranh Cơ sở, vị trí, bán kính, sức chứa của Bãi
    xe, bãi và vị trí của Dock (theo mã), vùng hoạt động cho đúng dữ liệu nạp; không xóa dòng nào.
    Kết quả có thêm khóa `<bảng>_doi` là số dòng đã đổi.
    """
    added = {"campus": 0, "station": 0, "charging_dock": 0, "zone": 0, "tariff": 0}
    changed = {"campus_doi": 0, "station_doi": 0, "charging_dock_doi": 0, "zone_doi": 0}

    campuses: dict[CampusCode, Campus] = {}
    for code in CampusCode:
        row = (
            await session.execute(select(Campus).where(Campus.code == code.value))
        ).scalar_one_or_none()
        boundary = f"POLYGON({_ring(seed.campus_boundaries[code])})"
        if row is None:
            row = Campus(
                code=code.value,
                name=seed.campus_names[code],
                boundary=WKTElement(boundary, srid=4326),
                center=_point(seed.campus_centers[code]),
            )
            session.add(row)
            added["campus"] += 1
        elif sync:
            changed["campus_doi"] += await _overwrite(
                session, _SYNC_CAMPUS, {"id": row.id, "w": boundary}
            )
        campuses[code] = row
    await session.flush()

    dock_no: dict[CampusCode, int] = {}
    for spec in seed.stations:
        campus = campuses[spec.campus]
        st = (
            await session.execute(
                select(Station).where(Station.campus_id == campus.id, Station.name == spec.name)
            )
        ).scalar_one_or_none()
        if st is None:
            st = Station(
                campus_id=campus.id,
                name=spec.name,
                location=_point(spec.center),
                radius_m=spec.radius_m,
                capacity=spec.capacity,
            )
            session.add(st)
            added["station"] += 1
            await session.flush()
        elif sync:
            changed["station_doi"] += await _overwrite(
                session,
                _SYNC_STATION,
                {
                    "id": st.id,
                    "w": f"POINT({spec.center[0]} {spec.center[1]})",
                    "r": spec.radius_m,
                    "c": spec.capacity,
                },
            )
        for pos in spec.docks:
            # Mã Dock đánh số liên tiếp trong từng Cơ sở theo thứ tự bãi: D-N-01, D-N-02, …
            dock_no[spec.campus] = dock_no.get(spec.campus, 0) + 1
            code = f"D-{spec.campus.value}-{dock_no[spec.campus]:02d}"
            found = (
                await session.execute(select(ChargingDock.id).where(ChargingDock.code == code))
            ).scalar_one_or_none()
            if found is None:
                session.add(ChargingDock(station_id=st.id, code=code, location=_point(pos)))
                added["charging_dock"] += 1
            elif sync:
                changed["charging_dock_doi"] += await _overwrite(
                    session,
                    _SYNC_DOCK,
                    {"id": found, "s": st.id, "w": f"POINT({pos[0]} {pos[1]})"},
                )

    campus_multi = _multipolygon_wkt([seed.campus_boundaries[c] for c in CampusCode])
    with_routes: str | None = None
    for vt in VehicleType:
        found = (
            await session.execute(
                select(Zone.id).where(
                    Zone.kind == ZoneKind.OPERATING.value, Zone.vehicle_type == vt.value
                )
            )
        ).scalar_one_or_none()
        if found is not None and not sync:
            continue
        # Scooter điện chỉ trong khuôn viên; xe đạp điện và xe đạp đi cả tuyến giữa các Cơ sở.
        if vt is VehicleType.E_SCOOTER:
            area = campus_multi
        else:
            with_routes = with_routes or await _with_corridors(
                session,
                campus_multi,
                [_line_wkt(line) for line in seed.route_lines],
                seed.route_corridor_m,
            )
            area = with_routes
        if found is not None:
            changed["zone_doi"] += await _overwrite(session, _SYNC_ZONE, {"id": found, "w": area})
            continue
        session.add(
            Zone(
                name=ZONE_NAMES[vt],
                kind=ZoneKind.OPERATING.value,
                vehicle_type=vt.value,
                area=WKTElement(area, srid=4326),
            )
        )
        added["zone"] += 1

    for kind in RenterKind:
        for vt in VehicleType:
            found = (
                await session.execute(
                    select(Tariff.id).where(
                        Tariff.renter_kind == kind.value,
                        Tariff.vehicle_type == vt.value,
                        Tariff.effective_from == seed.tariff_effective_from,
                    )
                )
            ).scalar_one_or_none()
            if found is None:
                unlock, per_min, per_km = seed.tariffs[kind][vt]
                session.add(
                    Tariff(
                        renter_kind=kind.value,
                        vehicle_type=vt.value,
                        unlock_fee=unlock,
                        per_minute=per_min,
                        per_km=per_km,
                        effective_from=seed.tariff_effective_from,
                    )
                )
                added["tariff"] += 1
    await session.flush()
    return {**added, **changed} if sync else added


async def stations(session: AsyncSession) -> list[repo.StationRow]:
    return await repo.list_stations(session)


async def campus_codes(session: AsyncSession) -> dict[uuid.UUID, str]:
    return await repo.campus_codes(session)


async def nearest_campus(session: AsyncSession, lon: float, lat: float) -> uuid.UUID:
    return await repo.nearest_campus(session, lon, lat)


async def station_at(
    session: AsyncSession, lon: float, lat: float
) -> tuple[uuid.UUID, uuid.UUID] | None:
    """(station_id, campus_id) của Bãi xe chứa điểm; ngoài mọi Bãi thì None."""
    return await repo.station_at(session, lon, lat)


async def station_campus(session: AsyncSession, station_id: uuid.UUID) -> uuid.UUID | None:
    """Cơ sở của một Bãi xe; Bãi không còn thì None."""
    st = await session.get(Station, station_id)
    return st.campus_id if st else None


parked_in_station = repo.parked_in_station


async def station_names(session: AsyncSession) -> dict[str, str]:
    return {str(s.id): s.name for s in await repo.list_stations(session)}


async def station_ref(
    session: AsyncSession, campus: CampusCode, name: str
) -> tuple[uuid.UUID, uuid.UUID]:
    """(campus_id, station_id) của một Bãi xe, cho mô-đun khác gắn Xe vào bãi."""
    return await repo.station_ref(session, campus.value, name)


async def current_tariffs(session: AsyncSession, at: datetime) -> list[Tariff]:
    return await pricing.current_tariffs(session, at)


# --- Vùng cho mô-đun khác (story 6.2): trips kiểm lúc kết thúc, fleet kiểm khi nhận bản tin ---


async def in_no_parking_zone(session: AsyncSession, lon: float, lat: float) -> bool:
    """Điểm trong Vùng cấm đỗ: `trips` từ chối kết thúc Chuyến với `IN_NO_PARKING_ZONE` (FR-13)."""
    return await repo.in_no_parking(session, lon, lat)


async def in_operating_zone(
    session: AsyncSession, vehicle_type: VehicleType, lon: float, lat: float
) -> bool:
    """Điểm trong Vùng hoạt động của Loại xe; ra ngoài thì sinh Cảnh báo (FR-27)."""
    return await repo.in_operating(session, vehicle_type.value, lon, lat)


async def operating_rings(
    session: AsyncSession, vehicle_type: VehicleType
) -> list[list[tuple[float, float]]]:
    """Đường biên Vùng hoạt động của Loại xe, để màn lái báo ngay lúc xe ra khỏi vùng."""
    return await repo.operating_rings(session, vehicle_type.value)


async def near_operating_zone(
    session: AsyncSession, vehicle_type: VehicleType, lon: float, lat: float, within_m: float
) -> bool:
    """Điểm nằm trong hay sát (`within_m`) Vùng hoạt động của Loại xe; chưa có vùng thì có."""
    return await repo.near_operating_zone(session, vehicle_type.value, lon, lat, within_m)


async def station_point(session: AsyncSession, station_id: uuid.UUID) -> tuple[float, float] | None:
    return await repo.station_point(session, station_id)


async def nearest_parkable_station(
    session: AsyncSession, lon: float, lat: float
) -> repo.NearestStation | None:
    """Bãi gần nhất ngoài mọi Vùng cấm đỗ, để hộp thoại "Chưa trả xe ở đây được" chỉ tới."""
    return await repo.nearest_parkable_station(session, lon, lat)
