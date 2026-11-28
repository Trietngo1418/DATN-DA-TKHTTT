"""Truy vấn bảng của fleet. Repo không commit (spine); chỉ chạm bảng của fleet (AD-2)."""

import uuid
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import VehicleStatus
from app.modules.fleet.models import Vehicle


@dataclass(frozen=True, slots=True)
class VehicleRow:
    code: str
    vehicle_type: str
    status: str
    battery_pct: int
    lon: float | None
    lat: float | None
    station_id: uuid.UUID | None


def _select():
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    return select(
        Vehicle.code,
        Vehicle.vehicle_type,
        Vehicle.status,
        Vehicle.battery_pct,
        func.ST_X(geom),
        func.ST_Y(geom),
        Vehicle.station_id,
    )


async def list_vehicles(
    session: AsyncSession, *, status: VehicleStatus | None = None, located: bool = False
) -> list[VehicleRow]:
    stmt = _select().order_by(Vehicle.code)
    if status is not None:
        stmt = stmt.where(Vehicle.status == status.value)
    if located:
        stmt = stmt.where(Vehicle.last_location.is_not(None))
    return [VehicleRow(*r) for r in (await session.execute(stmt)).all()]


async def get_vehicle(session: AsyncSession, code: str) -> VehicleRow | None:
    row = (await session.execute(_select().where(Vehicle.code == code))).first()
    return VehicleRow(*row) if row else None


async def count_available_by_station(session: AsyncSession) -> dict[str, int]:
    rows = await session.execute(
        select(Vehicle.station_id, func.count())
        .where(Vehicle.status == VehicleStatus.AVAILABLE.value, Vehicle.station_id.is_not(None))
        .group_by(Vehicle.station_id)
    )
    return {str(sid): n for sid, n in rows.all()}


async def exists(session: AsyncSession, code: str) -> bool:
    return (
        await session.execute(select(Vehicle.id).where(Vehicle.code == code))
    ).scalar_one_or_none() is not None
