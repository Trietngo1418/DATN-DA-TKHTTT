"""Truy vấn bảng của trips. Repo không commit (spine)."""

import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ReservationStatus
from app.modules.trips.models import Reservation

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
