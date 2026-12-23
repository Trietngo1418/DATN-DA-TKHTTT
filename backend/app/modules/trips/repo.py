"""Truy vấn bảng của trips. Repo không commit (spine)."""

import uuid
from dataclasses import dataclass, replace
from datetime import date, datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import ColumnElement, cast, exists, func, literal_column, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import PhotoKind, PhotoVerdict, ReservationStatus
from app.modules.fleet.models import Vehicle
from app.modules.trips.models import Reservation, Trip, TripPhoto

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
        stmt = stmt.with_for_update(key_share=True)
    return (await session.execute(stmt)).scalar_one_or_none()


async def near_suggested_route(
    session: AsyncSession, vehicle_id: uuid.UUID, lon: float, lat: float, metres: float
) -> bool:
    """Chuyến đang mở của Xe có Tuyến gợi ý đi qua trong `metres` quanh điểm này."""
    here = cast(func.ST_SetSRID(func.ST_MakePoint(lon, lat), 4326), Geography)
    stmt = select(
        exists().where(
            Trip.vehicle_id == vehicle_id,
            Trip.ended_at.is_(None),
            func.ST_DWithin(Trip.suggested_route, here, metres),
        )
    )
    return bool((await session.execute(stmt)).scalar())


async def open_trip_for_renter(
    session: AsyncSession, renter_id: uuid.UUID, *, for_update: bool = False
) -> Trip | None:
    stmt = select(Trip).where(Trip.renter_id == renter_id, Trip.ended_at.is_(None))
    if for_update:
        stmt = stmt.with_for_update(key_share=True)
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
    # Tìm theo họ tên, email Người thuê hoặc mã xe (không phân biệt hoa thường).
    q: str | None = None


@dataclass(frozen=True, slots=True)
class StaffTripRow:
    trip: Trip
    renter_email: str
    renter_name: str | None
    renter_kind: str | None
    vehicle_code: str
    vehicle_type: str
    # Số Ảnh trả xe AI chấm chưa đạt; chỉ có nghĩa với Chuyến có Cờ vi phạm.
    failed_photos: int


def _staff_where(f: StaffTripFilter) -> list[ColumnElement[bool]]:
    from app.modules.accounts.models import UserAccount

    where: list[ColumnElement[bool]] = []
    if f.q:
        q = f.q.strip()
        where.append(
            or_(
                UserAccount.email.icontains(q, autoescape=True),
                UserAccount.full_name.icontains(q, autoescape=True),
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
    failed = (
        select(func.count())
        .where(
            TripPhoto.trip_id == Trip.id,
            TripPhoto.kind == PhotoKind.RETURN.value,
            TripPhoto.verdict == PhotoVerdict.FAIL.value,
        )
        .correlate(Trip)
        .scalar_subquery()
    )
    rows = await session.execute(
        select(
            Trip,
            UserAccount.email,
            UserAccount.full_name,
            UserAccount.renter_kind,
            Vehicle.code,
            Vehicle.vehicle_type,
            failed,
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(UserAccount, UserAccount.id == Trip.renter_id)
        .where(*where)
        .order_by(Trip.started_at.desc(), Trip.id)
        .offset(offset)
        .limit(limit)
    )
    return [StaffTripRow(*r) for r in rows.all()], int(total)


@dataclass(frozen=True, slots=True)
class StaffTripCounts:
    """Số Chuyến khớp bộ lọc: theo Cờ vi phạm (bỏ qua bộ lọc cờ) và theo ngày giờ Việt Nam."""

    by_status: dict[str, int]
    by_day: dict[date, int]


async def staff_trip_counts(session: AsyncSession, f: StaffTripFilter) -> StaffTripCounts:
    from app.modules.accounts.models import UserAccount

    async def grouped(key: ColumnElement[Any], f: StaffTripFilter) -> dict[Any, int]:
        rows = await session.execute(
            select(key, func.count())
            .select_from(Trip)
            .join(Vehicle, Vehicle.id == Trip.vehicle_id)
            .join(UserAccount, UserAccount.id == Trip.renter_id)
            .where(*_staff_where(f))
            .group_by(key)
        )
        return {k: int(n) for k, n in rows.all()}

    # Múi giờ viết thẳng: thành tham số thì SELECT và GROUP BY là hai biểu thức khác nhau.
    day = func.date(func.timezone(literal_column("'Asia/Ho_Chi_Minh'"), Trip.started_at))
    return StaffTripCounts(
        by_status=await grouped(Trip.violation_status, replace(f, violation_status=None)),
        by_day=await grouped(day, f),
    )
