"""Truy vấn bảng của trips. Repo không commit (spine)."""

import uuid
from datetime import datetime

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ReservationStatus
from app.modules.trips.models import Reservation, Trip

ACTIVE = ReservationStatus.ACTIVE.value


async def active_for_vehicle(session: AsyncSession, vehicle_id: uuid.UUID) -> Reservation | None:
    stmt = select(Reservation).where(
        Reservation.vehicle_id == vehicle_id, Reservation.status == ACTIVE
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def active_for_renter(
    session: AsyncSession, renter_id: uuid.UUID, *, for_update: bool = False
) -> Reservation | None:
    stmt = select(Reservation).where(
        Reservation.renter_id == renter_id, Reservation.status == ACTIVE
    )
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def close_due(
    session: AsyncSession,
    now: datetime,
    *,
    vehicle_id: uuid.UUID | None = None,
    renter_id: uuid.UUID | None = None,
) -> list[uuid.UUID]:
    """Chuyển các Đặt giữ quá hạn sang hết hạn; trả id Xe bị ảnh hưởng."""
    stmt = (
        update(Reservation)
        .where(Reservation.status == ACTIVE, Reservation.expires_at <= now)
        .values(status=ReservationStatus.EXPIRED.value, ended_at=now)
        .returning(Reservation.vehicle_id)
    )
    if vehicle_id is not None:
        stmt = stmt.where(Reservation.vehicle_id == vehicle_id)
    if renter_id is not None:
        stmt = stmt.where(Reservation.renter_id == renter_id)
    return list((await session.execute(stmt)).scalars())


# --- Chuyến ----------------------------------------------------------------------------------


async def open_trip_for_vehicle(
    session: AsyncSession, vehicle_id: uuid.UUID, *, for_update: bool = False
) -> Trip | None:
    stmt = select(Trip).where(Trip.vehicle_id == vehicle_id, Trip.ended_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def open_trip_for_renter(
    session: AsyncSession, renter_id: uuid.UUID, *, for_update: bool = False
) -> Trip | None:
    stmt = select(Trip).where(Trip.renter_id == renter_id, Trip.ended_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def trip_by_unlock_command(session: AsyncSession, command_id: uuid.UUID) -> Trip | None:
    stmt = select(Trip).where(Trip.unlock_command_id == command_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def trip_by_lock_command(session: AsyncSession, command_id: uuid.UUID) -> Trip | None:
    stmt = select(Trip).where(Trip.lock_command_id == command_id)
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_trips(
    session: AsyncSession, renter_id: uuid.UUID, *, offset: int, limit: int
) -> tuple[list[Trip], int]:
    """Chuyến đã kết thúc của một Người thuê, mới nhất trước."""
    where = (Trip.renter_id == renter_id, Trip.ended_at.is_not(None))
    total = (
        await session.execute(select(func.count()).select_from(Trip).where(*where))
    ).scalar_one()
    rows = await session.execute(
        select(Trip).where(*where).order_by(Trip.started_at.desc()).offset(offset).limit(limit)
    )
    return list(rows.scalars()), int(total)
