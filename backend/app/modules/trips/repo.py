"""Truy vấn bảng của trips. Repo không commit (spine)."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import ColumnElement, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ReservationStatus
from app.modules.fleet.models import Vehicle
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


# --- Danh sách Chuyến bên quản trị (story 5.9, 5.11) ------------------------------------------


@dataclass(frozen=True, slots=True)
class StaffTripFilter:
    renter_id: uuid.UUID | None = None
    vehicle_id: uuid.UUID | None = None
    vehicle_type: str | None = None
    violation_status: str | None = None
    start: datetime | None = None
    end: datetime | None = None
    # Tìm theo email Người thuê hoặc mã xe (không phân biệt hoa thường).
    q: str | None = None


@dataclass(frozen=True, slots=True)
class StaffTripRow:
    trip: Trip
    renter_email: str
    renter_kind: str | None
    vehicle_code: str
    vehicle_type: str


def _staff_where(f: StaffTripFilter) -> list[ColumnElement[bool]]:
    from app.modules.accounts.models import UserAccount

    where: list[ColumnElement[bool]] = []
    if f.q:
        q = f.q.strip()
        where.append(
            or_(
                UserAccount.email.icontains(q, autoescape=True),
                Vehicle.code.icontains(q, autoescape=True),
            )
        )
    if f.renter_id is not None:
        where.append(Trip.renter_id == f.renter_id)
    if f.vehicle_id is not None:
        where.append(Trip.vehicle_id == f.vehicle_id)
    if f.vehicle_type is not None:
        where.append(Vehicle.vehicle_type == f.vehicle_type)
    if f.violation_status is not None:
        where.append(Trip.violation_status == f.violation_status)
    if f.start is not None:
        where.append(Trip.started_at >= f.start)
    if f.end is not None:
        where.append(Trip.started_at < f.end)
    return where


async def staff_trips(
    session: AsyncSession, f: StaffTripFilter, *, offset: int, limit: int
) -> tuple[list[StaffTripRow], int]:
    """Mọi Chuyến (cả đang chạy) theo bộ lọc, mới bắt đầu trước."""
    from app.modules.accounts.models import UserAccount

    where = _staff_where(f)
    counted = (
        select(Trip.id)
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(UserAccount, UserAccount.id == Trip.renter_id)
        .where(*where)
    )
    total = (
        await session.execute(select(func.count()).select_from(counted.subquery()))
    ).scalar_one()
    rows = await session.execute(
        select(Trip, UserAccount.email, UserAccount.renter_kind, Vehicle.code, Vehicle.vehicle_type)
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(UserAccount, UserAccount.id == Trip.renter_id)
        .where(*where)
        .order_by(Trip.started_at.desc(), Trip.id)
        .offset(offset)
        .limit(limit)
    )
    items = [StaffTripRow(t, email, kind, code, vt) for t, email, kind, code, vt in rows.all()]
    return items, int(total)
