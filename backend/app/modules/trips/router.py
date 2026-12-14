"""Endpoint của trips: Đặt giữ `/me/reservations`, kiểm điều kiện mở khóa `/me/unlock-checks`,
mở khóa `/me/unlocks`, Chuyến `/me/trips`."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog.pricing import Fare
from app.modules.trips import rides, service
from app.modules.trips.schemas import (
    CommandStateOut,
    CurrentTripOut,
    DestinationIn,
    FareOut,
    RatingIn,
    ReservationIn,
    ReservationOut,
    RouteEstimateIn,
    RouteEstimateOut,
    RouteOut,
    TripOut,
    TripPage,
    UnlockCheckIn,
    UnlockCheckOut,
    UnlockIn,
)

me = APIRouter(prefix="/me", tags=["trips"])
Renter = Annotated[CurrentUser, Depends(require(Perm.RENT))]


def _out(v: service.ReservationView) -> ReservationOut:
    return ReservationOut(
        id=str(v.id),
        vehicle_code=v.vehicle_code,
        expires_at=v.expires_at,
        seconds_left=v.seconds_left,
    )


@me.post(
    "/reservations",
    response_model=ReservationOut,
    status_code=status.HTTP_201_CREATED,
    summary="Giữ Xe trong thời gian cấu hình (mặc định 10 phút)",
)
async def create_reservation(
    session: SessionDep, user: Renter, body: ReservationIn
) -> ReservationOut:
    return _out(await service.create_reservation(session, user, body.vehicle_code))


@me.get("/reservations/current", response_model=ReservationOut, summary="Xe tôi đang giữ")
async def current_reservation(session: SessionDep, user: Renter) -> ReservationOut:
    return _out(await service.current_reservation(session, user))


@me.delete(
    "/reservations/current", response_model=ReservationOut, summary="Hủy giữ xe, Xe hiện lại ngay"
)
async def cancel_reservation(session: SessionDep, user: Renter) -> ReservationOut:
    return _out(await service.cancel_reservation(session, user))


@me.post(
    "/unlock-checks",
    response_model=UnlockCheckOut,
    summary="Kiểm điều kiện mở khóa (FR-10); trượt thì 409 UNLOCK_REFUSED kèm lý do",
)
async def unlock_check(session: SessionDep, user: Renter, body: UnlockCheckIn) -> UnlockCheckOut:
    r = await service.unlock_check(session, user, code=body.vehicle_code, qr_token=body.qr_token)
    return UnlockCheckOut(
        vehicle_code=r.vehicle_code, vehicle_type=r.vehicle_type, helmet_required=r.helmet_required
    )


# --- Chuyến (story 4.8–4.16) -----------------------------------------------------------------

Rider = Annotated[CurrentUser, Depends(require(Perm.TRIPS_OWN))]


def _cmd(v: rides.CommandView) -> CommandStateOut:
    return CommandStateOut(
        command_id=v.command_id,
        vehicle_code=v.vehicle_code,
        status=v.status,
        deadline_at=v.deadline_at,
        trip_id=v.trip_id,
    )


def _fare(f: Fare) -> FareOut:
    return FareOut(
        unlock_fee=f.unlock_fee,
        minutes=f.minutes,
        minute_fee=f.minute_fee,
        billed_m=f.billed_m,
        distance_fee=f.distance_fee,
        total=f.total,
    )


def _trip(d: rides.TripDetail) -> TripOut:
    t = d.trip
    return TripOut(
        id=t.id,
        vehicle_code=d.vehicle_code,
        vehicle_type=d.vehicle_type,
        started_at=t.started_at,
        ended_at=t.ended_at,
        actual_m=t.actual_m,
        fare=_fare(d.fare) if d.fare else None,
        end_station_name=d.end_station_name,
        billed_by_route=t.billed_by_route,
        off_route=t.off_route,
        rating=t.rating,
        comment=t.comment,
    )


@me.post(
    "/unlocks",
    response_model=CommandStateOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Mở khóa: kiểm lại FR-10, gửi lệnh mở; Chuyến bắt đầu khi xe xác nhận",
)
async def unlock(session: SessionDep, user: Renter, body: UnlockIn) -> CommandStateOut:
    return _cmd(
        await rides.unlock(
            session,
            user,
            code=body.vehicle_code,
            qr_token=body.qr_token,
            destination_station_id=body.destination_station_id,
        )
    )


def _plan(p: rides.plan.Plan) -> RouteEstimateOut:
    return RouteEstimateOut(
        station_id=p.station_id,
        station_name=p.station_name,
        route=RouteOut(line=p.route.line, length_m=p.route.length_m, duration_s=p.route.duration_s)
        if p.route
        else None,
        fare=_fare(p.fare) if p.fare else None,
    )


@me.post(
    "/route-estimates",
    response_model=RouteEstimateOut,
    summary="Tuyến gợi ý và Cước ước tính từ Xe tới Bãi điểm đến (FR-11)",
)
async def route_estimate(
    session: SessionDep, user: Renter, body: RouteEstimateIn
) -> RouteEstimateOut:
    return _plan(
        await rides.route_estimate(session, user, body.vehicle_code, body.destination_station_id)
    )


@me.put(
    "/trips/current/destination",
    response_model=RouteEstimateOut,
    summary="Chọn hoặc đổi điểm đến giữa Chuyến; km khi đó tính theo thực tế (FR-14)",
)
async def change_destination(
    session: SessionDep, user: Renter, body: DestinationIn
) -> RouteEstimateOut:
    return _plan(await rides.change_destination(session, user, body.station_id))


@me.get(
    "/unlocks/{command_id}",
    response_model=CommandStateOut,
    summary="Trạng thái lệnh mở khóa của tôi (hỏi lại mỗi giây khi mất SSE)",
)
async def unlock_status(
    command_id: uuid.UUID, session: SessionDep, user: Renter
) -> CommandStateOut:
    return _cmd(await rides.unlock_status(session, user, command_id))


@me.get("/trips/current", response_model=CurrentTripOut, summary="Chuyến đang chạy của tôi")
async def current_trip(session: SessionDep, user: Renter) -> CurrentTripOut:
    c = await rides.current(session, user)
    t = c.trip
    return CurrentTripOut(
        id=t.id,
        vehicle_code=c.vehicle_code,
        vehicle_type=c.vehicle_type,
        started_at=t.started_at,
        seconds=c.seconds,
        actual_m=t.actual_m,
        fare=_fare(c.fare),
        balance=c.balance,
        fare_warned=t.fare_warned_at is not None,
        return_requested=t.return_requested_at is not None,
        battery_pct=c.battery_pct,
        lon=c.lon,
        lat=c.lat,
        end_command_id=c.end_command_id,
        destination_station_id=t.destination_station_id,
        destination_name=c.destination_name,
        route=c.route,
        off_route=t.off_route,
        destination_changed=t.destination_changed,
    )


@me.post(
    "/trips/current/end",
    response_model=CommandStateOut,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Kết thúc Chuyến: kiểm Xe trong Bãi xe rồi gửi lệnh khóa; tiền trừ khi xe đã khóa",
)
async def end_trip(session: SessionDep, user: Renter) -> CommandStateOut:
    return _cmd(await rides.end(session, user))


@me.get(
    "/trip-ends/{command_id}",
    response_model=CommandStateOut,
    summary="Trạng thái lệnh khóa kết thúc Chuyến của tôi",
)
async def end_status(command_id: uuid.UUID, session: SessionDep, user: Renter) -> CommandStateOut:
    return _cmd(await rides.end_status(session, user, command_id))


@me.get("/trips", response_model=TripPage, summary="Lịch sử Chuyến của tôi, mới nhất trước")
async def my_trips(
    session: SessionDep,
    user: Rider,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=rides.PAGE_MAX)] = 20,
) -> TripPage:
    items, total = await rides.my_trips(session, user, page=page, page_size=page_size)
    return TripPage(items=[_trip(d) for d in items], total=total, page=page, page_size=page_size)


@me.get("/trips/{trip_id}", response_model=TripOut, summary="Một Chuyến của tôi")
async def my_trip(trip_id: uuid.UUID, session: SessionDep, user: Rider) -> TripOut:
    return _trip(await rides.my_trip(session, user, trip_id))


@me.post("/trips/{trip_id}/rating", response_model=TripOut, summary="Đánh giá Chuyến đã đi")
async def rate_trip(
    trip_id: uuid.UUID, body: RatingIn, session: SessionDep, user: Rider
) -> TripOut:
    return _trip(await rides.rate(session, user, trip_id, body.rating, body.comment))
