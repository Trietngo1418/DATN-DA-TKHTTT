"""Điểm lái của Chuyến (story 10.4 gộp 10.5, 10.6; FR-52, FR-55, AD-18).

Khi Chuyến đóng (callback xác nhận khóa, cùng giao dịch, AD-3): gắn Sự kiện lái trong cửa sổ
Chuyến, tính Điểm lái bằng trọng số hiện hành rồi chép trọng số lên `trip.score_weights`. Đổi
trọng số sau đó không đổi điểm Chuyến cũ. Điểm lái không ảnh hưởng Cước.

Xem: Người thuê chỉ xem Chuyến của mình (Chuyến của người khác 403); nhân viên có quyền
`driving_score.view` xem mọi Chuyến và điểm trung bình 10 Chuyến gần nhất của một Người thuê.
Hệ thống không tự Khóa tài khoản theo Điểm lái.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import UserRole
from app.core.errors import AppError
from app.modules.accounts import repo as accounts_repo
from app.modules.fleet import driving
from app.modules.trips import rides
from app.modules.trips.models import Trip

AVERAGE_OF = 10


async def on_trip_end(session: AsyncSession, trip: Trip) -> None:
    """Hook đóng Chuyến của `rides`: gắn Sự kiện lái, đặt Điểm lái và trọng số đã dùng."""
    assert trip.ended_at is not None
    await driving.attach_trip(session, trip.vehicle_id, trip.id, trip.started_at, trip.ended_at)
    score, weights = await driving.score_window(
        session, trip.vehicle_id, trip.started_at, trip.ended_at
    )
    trip.driving_score = score
    trip.score_weights = weights


rides.register_end_hook(on_trip_end)


@dataclass(frozen=True, slots=True)
class TripDriving:
    trip: Trip
    counts: dict[str, int]
    events: list[driving.EventRow]


async def _view(session: AsyncSession, trip: Trip) -> TripDriving:
    return TripDriving(
        trip,
        await driving.counts(session, trip.vehicle_id, trip.started_at, trip.ended_at),
        await driving.events_in_window(session, trip.vehicle_id, trip.started_at, trip.ended_at),
    )


async def _trip(session: AsyncSession, trip_id: uuid.UUID) -> Trip:
    trip = await session.get(Trip, trip_id)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
    return trip


async def my_trip_driving(
    session: AsyncSession, renter_id: uuid.UUID, trip_id: uuid.UUID
) -> TripDriving:
    async with session.begin():
        trip = await _trip(session, trip_id)
        if trip.renter_id != renter_id:
            raise AppError("FORBIDDEN", "not your trip", status_code=403)
        return await _view(session, trip)


async def trip_driving(session: AsyncSession, trip_id: uuid.UUID) -> TripDriving:
    async with session.begin():
        return await _view(session, await _trip(session, trip_id))


@dataclass(frozen=True, slots=True)
class ScoredTrip:
    trip_id: uuid.UUID
    ended_at: datetime
    driving_score: int


async def renter_average(
    session: AsyncSession, renter_id: uuid.UUID
) -> tuple[float | None, list[ScoredTrip]]:
    """Điểm trung bình (một chữ số thập phân) của 10 Chuyến có điểm gần nhất, kèm từng Chuyến."""
    async with session.begin():
        renter = await accounts_repo.get(session, renter_id)
        if renter is None or renter.role != UserRole.RENTER.value:
            raise AppError("RENTER_NOT_FOUND", "renter not found", status_code=404)
        rows = await session.execute(
            select(Trip.id, Trip.ended_at, Trip.driving_score)
            .where(
                Trip.renter_id == renter_id,
                Trip.ended_at.is_not(None),
                Trip.driving_score.is_not(None),
            )
            .order_by(Trip.ended_at.desc(), Trip.id)
            .limit(AVERAGE_OF)
        )
        trips = [ScoredTrip(*r) for r in rows.all()]
    if not trips:
        return None, []
    return round(sum(t.driving_score for t in trips) / len(trips), 1), trips
