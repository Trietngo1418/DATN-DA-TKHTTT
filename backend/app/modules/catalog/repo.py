"""Truy vấn bảng của catalog. Repo không commit (spine). Phép không gian chỉ bằng PostGIS (AD-5)."""

import math
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError
from app.modules.catalog.models import Campus, Station, SystemSetting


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
