"""Truy vấn bảng của catalog. Repo không commit (spine). Phép không gian chỉ bằng PostGIS (AD-5)."""

import json
import math
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.modules.catalog.models import Campus, ChargingDock, Station, SystemSetting, Zone


async def get_setting_row(
    session: AsyncSession, key: str, *, for_update: bool = False
) -> SystemSetting | None:
    stmt = select(SystemSetting).where(SystemSetting.key == key)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def put_setting_row(
    session: AsyncSession,
    row: SystemSetting | None,
    key: str,
    value: Any,
    updated_by: uuid.UUID | None,
    at: datetime,
) -> SystemSetting:
    if row is None:
        row = SystemSetting(key=key, value=value, updated_by=updated_by, updated_at=at)
        session.add(row)
    else:
        row.value = value
        row.updated_by = updated_by
        row.updated_at = at
    await session.flush()
    return row


@dataclass(frozen=True, slots=True)
class StationRow:
    id: uuid.UUID
    campus_code: str
    name: str
    lon: float
    lat: float
    radius_m: int
    capacity: int


def _check_coord(lon: float, lat: float) -> None:
    ok = math.isfinite(lon) and math.isfinite(lat) and -180 <= lon <= 180 and -90 <= lat <= 90
    if not ok:
        raise AppError(
            "BAD_COORDINATES",
            "invalid coordinates",
            status_code=422,
            details={"lon": lon, "lat": lat},
        )


def _point_from(lon: float, lat: float) -> Any:
    _check_coord(lon, lat)
    return func.ST_SetSRID(func.ST_MakePoint(lon, lat), 4326).cast(Station.location.type)


async def list_stations(session: AsyncSession) -> list[StationRow]:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Station.location))
    rows = await session.execute(
        select(
            Station.id,
            Campus.code,
            Station.name,
            func.ST_X(geom),
            func.ST_Y(geom),
            Station.radius_m,
            Station.capacity,
        )
        .join(Campus, Campus.id == Station.campus_id)
        .order_by(Campus.code, Station.name)
    )
    return [StationRow(*r) for r in rows.all()]


@dataclass(frozen=True, slots=True)
class NearestStation:
    id: uuid.UUID
    name: str
    distance_m: float


async def nearest_station(session: AsyncSession, lon: float, lat: float) -> NearestStation | None:
    """Bãi xe gần một điểm nhất, khoảng cách geodesic bằng ST_Distance trên geography."""
    point = _point_from(lon, lat)
    dist = func.ST_Distance(Station.location, point)
    # Toán tử KNN <-> dùng được chỉ mục GiST; ST_Distance chỉ để trả khoảng cách chính xác.
    row = (
        await session.execute(
            select(Station.id, Station.name, dist)
            .order_by(Station.location.op("<->")(point))
            .limit(1)
        )
    ).first()
    return NearestStation(row[0], row[1], float(row[2])) if row else None


async def station_at(
    session: AsyncSession, lon: float, lat: float
) -> tuple[uuid.UUID, uuid.UUID] | None:
    """(station_id, campus_id) của Bãi xe chứa điểm (trong bán kính), Bãi gần nhất nếu chồng nhau;
    ngoài mọi Bãi thì None."""
    point = _point_from(lon, lat)
    row = (
        await session.execute(
            select(Station.id, Station.campus_id)
            .where(func.ST_DWithin(Station.location, point, Station.radius_m))
            .order_by(Station.location.op("<->")(point))
            .limit(1)
        )
    ).first()
    return (row[0], row[1]) if row else None


async def nearest_campus(session: AsyncSession, lon: float, lat: float) -> uuid.UUID:
    """Cơ sở có tâm gần điểm nhất (Xe đứng ngoài mọi Bãi vẫn phải thuộc một Cơ sở)."""
    point = _point_from(lon, lat)
    stmt = select(Campus.id).order_by(Campus.center.op("<->")(point)).limit(1)
    return (await session.execute(stmt)).scalar_one()


def parked_in_station(vehicle_location: Any) -> Any:
    """Điều kiện SQL: vị trí Xe nằm trong bán kính Bãi (`Station` trong câu select). Đếm Xe đỗ ở bãi
    theo vị trí thật, không theo bãi đăng ký `vehicle.station_id`."""
    return func.ST_DWithin(Station.location, vehicle_location, Station.radius_m)


async def within_station(
    session: AsyncSession, station_id: uuid.UUID, lon: float, lat: float
) -> bool:
    """Điểm có nằm trong bán kính của Bãi xe không (ST_DWithin trên geography, đơn vị mét)."""
    point = _point_from(lon, lat)
    row = (
        await session.execute(
            select(func.ST_DWithin(Station.location, point, Station.radius_m)).where(
                Station.id == station_id
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    return bool(row)


async def campus_codes(session: AsyncSession) -> dict[uuid.UUID, str]:
    """Mã Cơ sở theo id (cho mô-đun khác gắn Cơ sở vào Xe mà không đọc bảng campus)."""
    rows = await session.execute(select(Campus.id, Campus.code))
    return {cid: code for cid, code in rows.all()}


async def station_ref(
    session: AsyncSession, campus_code: str, name: str
) -> tuple[uuid.UUID, uuid.UUID]:
    row = (
        await session.execute(
            select(Campus.id, Station.id)
            .join(Station, Station.campus_id == Campus.id)
            .where(Campus.code == campus_code, Station.name == name)
        )
    ).one()
    return row[0], row[1]


# --- Bãi xe và vùng bên quản trị (story 6.2, FR-29, FR-30) -----------------------------------


@dataclass(frozen=True, slots=True)
class StationAdminRow:
    id: uuid.UUID
    campus_code: str
    name: str
    lon: float
    lat: float
    radius_m: int
    capacity: int
    docks: int


def _station_select():  # noqa: ANN202 - câu select dùng chung
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Station.location))
    docks = (
        select(func.count())
        .select_from(ChargingDock)
        .where(ChargingDock.station_id == Station.id)
        .scalar_subquery()
    )
    return select(
        Station.id,
        Campus.code,
        Station.name,
        func.ST_X(geom),
        func.ST_Y(geom),
        Station.radius_m,
        Station.capacity,
        docks,
    ).join(Campus, Campus.id == Station.campus_id)


async def list_station_admin(session: AsyncSession) -> list[StationAdminRow]:
    rows = await session.execute(_station_select().order_by(Campus.code, Station.name))
    return [StationAdminRow(*r) for r in rows.all()]


async def station_admin(session: AsyncSession, station_id: uuid.UUID) -> StationAdminRow | None:
    row = (await session.execute(_station_select().where(Station.id == station_id))).first()
    return StationAdminRow(*row) if row else None


async def get_station(session: AsyncSession, station_id: uuid.UUID) -> Station | None:
    return await session.get(Station, station_id, with_for_update=True)


async def campus_id_of(session: AsyncSession, code: str) -> uuid.UUID:
    return (await session.execute(select(Campus.id).where(Campus.code == code))).scalar_one()


async def covers_point(session: AsyncSession, campus_id: uuid.UUID, lon: float, lat: float) -> bool:
    """Điểm có nằm trong ranh Cơ sở không (ST_Covers trên geography, tính cả biên)."""
    point = _point_from(lon, lat)
    return bool(
        (
            await session.execute(
                select(func.ST_Covers(Campus.boundary, point)).where(Campus.id == campus_id)
            )
        ).scalar_one()
    )


def point_value(lon: float, lat: float) -> Any:
    return _point_from(lon, lat)


async def delete_docks(session: AsyncSession, station_id: uuid.UUID) -> int:
    res = await session.execute(delete(ChargingDock).where(ChargingDock.station_id == station_id))
    return int(res.rowcount or 0)


async def polygon_problem(session: AsyncSession, wkt: str) -> str | None:
    """None nếu đa giác hợp lệ; còn không thì lý do của PostGIS (ST_IsValidReason)."""
    geom = func.ST_GeomFromText(wkt, 4326)
    ok, reason = (
        await session.execute(select(func.ST_IsValid(geom), func.ST_IsValidReason(geom)))
    ).one()
    return None if ok else str(reason)


@dataclass(frozen=True, slots=True)
class ZoneRow:
    id: uuid.UUID
    name: str
    kind: str
    vehicle_type: str | None
    geojson: str
    points: int


def _zone_select():  # noqa: ANN202 - câu select dùng chung
    return select(
        Zone.id,
        Zone.name,
        Zone.kind,
        Zone.vehicle_type,
        func.ST_AsGeoJSON(Zone.area, 6),
        func.ST_NPoints(func.ST_GeomFromWKB(func.ST_AsBinary(Zone.area))),
    )


async def list_zones(session: AsyncSession) -> list[ZoneRow]:
    rows = await session.execute(_zone_select().order_by(Zone.kind.desc(), Zone.name))
    return [ZoneRow(*r) for r in rows.all()]


async def zone_row(session: AsyncSession, zone_id: uuid.UUID) -> ZoneRow | None:
    row = (await session.execute(_zone_select().where(Zone.id == zone_id))).first()
    return ZoneRow(*row) if row else None


async def get_zone(session: AsyncSession, zone_id: uuid.UUID) -> Zone | None:
    return await session.get(Zone, zone_id, with_for_update=True)


async def operating_zone_id(session: AsyncSession, vehicle_type: str) -> uuid.UUID | None:
    return (
        await session.execute(
            select(Zone.id).where(Zone.kind == "operating", Zone.vehicle_type == vehicle_type)
        )
    ).scalar_one_or_none()


def _no_parking_covers(geog: Any) -> Any:
    return (
        select(Zone.id).where(Zone.kind == "no_parking", func.ST_Covers(Zone.area, geog)).exists()
    )


async def in_no_parking(session: AsyncSession, lon: float, lat: float) -> bool:
    """Điểm có nằm trong một Vùng cấm đỗ nào không (FR-13, FR-30)."""
    point = _point_from(lon, lat)
    return bool((await session.execute(select(_no_parking_covers(point)))).scalar_one())


async def in_operating(session: AsyncSession, vehicle_type: str, lon: float, lat: float) -> bool:
    """Điểm có trong Vùng hoạt động của Loại xe không (FR-27). Chưa có vùng thì coi là có."""
    point = _point_from(lon, lat)
    covered = (
        await session.execute(
            select(func.bool_or(func.ST_Covers(Zone.area, point))).where(
                Zone.kind == "operating", Zone.vehicle_type == vehicle_type
            )
        )
    ).scalar_one()
    return True if covered is None else bool(covered)


async def operating_rings(
    session: AsyncSession, vehicle_type: str
) -> list[list[tuple[float, float]]]:
    """Vòng ngoài từng mảnh của Vùng hoạt động, [lon, lat]; chưa có vùng thì rỗng."""
    raw = (
        await session.execute(
            select(func.ST_AsGeoJSON(Zone.area, 7)).where(
                Zone.kind == "operating", Zone.vehicle_type == vehicle_type
            )
        )
    ).scalar_one_or_none()
    if raw is None:
        return []
    return [[(p[0], p[1]) for p in poly[0]] for poly in json.loads(raw)["coordinates"]]


async def near_operating_zone(
    session: AsyncSession, vehicle_type: str, lon: float, lat: float, within_m: float
) -> bool:
    near = await session.scalar(
        select(func.ST_DWithin(Zone.area, _point_from(lon, lat), within_m)).where(
            Zone.kind == "operating", Zone.vehicle_type == vehicle_type
        )
    )
    return near is not False


async def station_point(session: AsyncSession, station_id: uuid.UUID) -> tuple[float, float] | None:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Station.location))
    row = (
        await session.execute(
            select(func.ST_X(geom), func.ST_Y(geom)).where(Station.id == station_id)
        )
    ).first()
    return (float(row[0]), float(row[1])) if row is not None else None


async def nearest_parkable_station(
    session: AsyncSession, lon: float, lat: float
) -> NearestStation | None:
    """Bãi gần nhất có tâm nằm ngoài mọi Vùng cấm đỗ (cho lời từ chối IN_NO_PARKING_ZONE)."""
    point = _point_from(lon, lat)
    dist = func.ST_Distance(Station.location, point)
    row = (
        await session.execute(
            select(Station.id, Station.name, dist)
            .where(~_no_parking_covers(Station.location))
            .order_by(Station.location.op("<->")(point))
            .limit(1)
        )
    ).first()
    return NearestStation(row[0], row[1], float(row[2])) if row else None
