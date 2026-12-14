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


async def get_vehicle_by_qr(session: AsyncSession, qr_token: str) -> VehicleRow | None:
    row = (await session.execute(_select().where(Vehicle.qr_token == qr_token))).first()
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


async def vehicle_by_device(
    session: AsyncSession, device_code: str, *, for_update: bool = False
) -> Vehicle | None:
    stmt = select(Vehicle).where(Vehicle.device_code == device_code)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def device_secret_hash(session: AsyncSession, device_code: str) -> str | None:
    return (
        await session.execute(
            select(Vehicle.device_secret_hash).where(Vehicle.device_code == device_code)
        )
    ).scalar_one_or_none()


@dataclass(frozen=True, slots=True)
class SimVehicleRow:
    code: str
    device_code: str
    vehicle_type: str
    battery_pct: int
    lon: float | None
    lat: float | None
    lock_state: str | None


async def simulated_fleet(session: AsyncSession) -> list[SimVehicleRow]:
    """Xe ảo (cờ `is_simulated`) cho danh sách gửi Trình giả lập, theo mã."""
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    rows = await session.execute(
        select(
            Vehicle.code,
            Vehicle.device_code,
            Vehicle.vehicle_type,
            Vehicle.battery_pct,
            func.ST_X(geom),
            func.ST_Y(geom),
            Vehicle.lock_state,
        )
        .where(Vehicle.is_simulated.is_(True))
        .order_by(Vehicle.code)
    )
    return [SimVehicleRow(*r) for r in rows.all()]


@dataclass(frozen=True, slots=True)
class RentVehicle:
    id: uuid.UUID
    code: str
    vehicle_type: str
    status: str
    battery_pct: int


async def rent_vehicle(
    session: AsyncSession, *, code: str | None = None, qr_token: str | None = None
) -> RentVehicle | None:
    stmt = select(
        Vehicle.id, Vehicle.code, Vehicle.vehicle_type, Vehicle.status, Vehicle.battery_pct
    )
    if code is not None:
        stmt = stmt.where(Vehicle.code == code)
    elif qr_token is not None:
        stmt = stmt.where(Vehicle.qr_token == qr_token)
    else:
        return None
    row = (await session.execute(stmt)).first()
    return RentVehicle(*row) if row else None
