"""Chi tiết một Chuyến bên quản trị (story 5.9 phần 5.10, FR-53, FR-15; AD-16).

Màn chỉ để xem: lộ trình (bản tin của Xe trong Chuyến), thời gian, quãng đường, đánh giá, Cờ vi
phạm. Quản trị viên có thêm Cước, cách tính (`compute_fare` với Bảng giá của Chuyến), tổng trừ cước
và tổng đã hoàn trong Ví để đối chiếu; router bỏ hẳn các trường này với Nhân viên vận hành.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import WalletTxnKind
from app.core.errors import AppError
from app.modules.catalog.models import Station, Tariff
from app.modules.catalog.pricing import Fare, compute_fare
from app.modules.fleet import positions
from app.modules.fleet.models import Vehicle
from app.modules.trips import photos
from app.modules.trips.models import Trip


@dataclass(frozen=True, slots=True)
class TripDetail:
    trip: Trip
    renter_email: str
    renter_name: str | None
    renter_kind: str | None
    renter_violations: int
    vehicle_code: str
    vehicle_type: str
    destination_station: str | None
    end_station: str | None
    track: list[tuple[float, float]]
    fare: Fare | None
    charged: int
    refunded: int


async def _station_name(session: AsyncSession, station_id: uuid.UUID | None) -> str | None:
    if station_id is None:
        return None
    return await session.scalar(select(Station.name).where(Station.id == station_id))


async def _money(session: AsyncSession, trip_id: uuid.UUID) -> tuple[int, int]:
    from app.modules.wallet.complaints import refunded_for_trip
    from app.modules.wallet.models import WalletTxn

    charged = await session.scalar(
        select(func.coalesce(func.sum(WalletTxn.amount), 0)).where(
            WalletTxn.trip_id == trip_id, WalletTxn.kind == WalletTxnKind.TRIP_CHARGE.value
        )
    )
    return int(charged or 0), await refunded_for_trip(session, trip_id)


async def trip_detail(session: AsyncSession, trip_id: uuid.UUID) -> TripDetail:
    from app.modules.accounts.models import UserAccount

    trip = await session.get(Trip, trip_id)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
    renter = (
        await session.execute(
            select(UserAccount.email, UserAccount.full_name, UserAccount.renter_kind).where(
                UserAccount.id == trip.renter_id
            )
        )
    ).one()
    vehicle = (
        await session.execute(
            select(Vehicle.code, Vehicle.vehicle_type).where(Vehicle.id == trip.vehicle_id)
        )
    ).one()
    fare = None
    if trip.ended_at is not None and trip.billed_m is not None:
        tariff = await session.get(Tariff, trip.tariff_id)
        assert tariff is not None
        seconds = max(0, int((trip.ended_at - trip.started_at).total_seconds()))
        fare = compute_fare(tariff, seconds, trip.billed_m)
    # Chuyến đang chạy: lộ trình tới bây giờ.
    until = trip.ended_at or clock.now()
    track = await positions.track(
        session, trip.vehicle_id, trip.started_at, until, seeded=trip.is_seed
    )
    charged, refunded = await _money(session, trip.id)
    return TripDetail(
        trip=trip,
        renter_email=renter.email,
        renter_name=renter.full_name,
        renter_kind=renter.renter_kind,
        renter_violations=await photos.confirmed_violations(
            session, trip.renter_id, besides=trip.id
        ),
        vehicle_code=vehicle.code,
        vehicle_type=vehicle.vehicle_type,
        destination_station=await _station_name(session, trip.destination_station_id),
        end_station=await _station_name(session, trip.end_station_id),
        track=track,
        fare=fare,
        charged=charged,
        refunded=refunded,
    )
