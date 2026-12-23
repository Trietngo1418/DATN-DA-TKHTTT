"""Endpoint của trips: Đặt giữ `/me/reservations`, kiểm điều kiện mở khóa `/me/unlock-checks`,
mở khóa `/me/unlocks`, Chuyến `/me/trips`."""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from pydantic import AwareDatetime

from app.core.deps import SessionDep
from app.core.enums import VehicleType, ViolationStatus
from app.core.errors import AppError
from app.core.media_api import media_url
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog.pricing import Fare
from app.modules.fleet.schemas import range_m
from app.modules.trips import photos, repo, rides, service, staff_detail
from app.modules.trips.models import Trip
from app.modules.trips.schemas import (
    AdminTripDetail,
    AdminTripPage,
    AdminTripRow,
    CommandStateOut,
    CurrentTripOut,
    DestinationIn,
    FareOut,
    HelmetCheckOut,
    RatingIn,
    ReservationIn,
    ReservationOut,
    ReturnPhotoOut,
    RouteEstimateIn,
    RouteEstimateOut,
    RouteOut,
    StaffTripCountsOut,
    StaffTripDetail,
    StaffTripPage,
    StaffTripRow,
    StationSpotOut,
    TripFareOut,
    TripOut,
    TripPage,
    TripPhotoOut,
    TripTrackOut,
    UnlockCheckIn,
    UnlockCheckOut,
    UnlockIn,
    ViolationReviewIn,
    ViolationReviewOut,
    ViolationUndoIn,
)

me = APIRouter(prefix="/me", tags=["trips"])
staff = APIRouter(prefix="/staff", tags=["trips"])
Renter = Annotated[CurrentUser, Depends(require(Perm.RENT))]


def _out(v: service.ReservationView) -> ReservationOut:
    return ReservationOut(
        id=str(v.id),
        vehicle_code=v.vehicle_code,
        expires_at=v.expires_at,
        seconds_left=v.seconds_left,
        station_id=str(v.station_id) if v.station_id else None,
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
        estimated_fare=None if t.destination_changed else t.estimated_fare,
        billed_by_route=t.billed_by_route,
        off_route=t.off_route,
        rating=t.rating,
        comment=t.comment,
        driving_score=t.driving_score,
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
            helmet_check_id=body.helmet_check_id,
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


@me.post(
    "/trips/current/guide",
    response_model=RouteEstimateOut,
    summary="Đường từ Xe tới một Bãi để chỉ đường giữa Chuyến; không đổi điểm đến, km giữ nguyên",
)
async def guide(session: SessionDep, user: Renter, body: DestinationIn) -> RouteEstimateOut:
    return _plan(await rides.guide(session, user, body.station_id))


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
        range_m=None
        if c.battery_pct is None
        else range_m(c.vehicle_type, c.battery_pct, c.vehicle_code),
        lon=c.lon,
        lat=c.lat,
        end_command_id=c.end_command_id,
        destination_station_id=t.destination_station_id,
        destination_name=c.destination_name,
        route=c.route,
        off_route=t.off_route,
        destination_changed=t.destination_changed,
        out_of_zone=c.out_of_zone,
        estimated_fare=None if t.destination_changed else t.estimated_fare,
        station=StationSpotOut(
            station_id=c.spot.station_id,
            station_name=c.spot.station_name,
            distance_m=round(c.spot.distance_m),
            inside=c.spot.inside,
        )
        if c.spot
        else None,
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


@me.get(
    "/trips/{trip_id}/track",
    response_model=TripTrackOut,
    summary="Lộ trình một Chuyến của tôi, dựng từ bản tin của Xe",
)
async def my_trip_track(trip_id: uuid.UUID, session: SessionDep, user: Rider) -> TripTrackOut:
    return TripTrackOut(line=await rides.my_track(session, user, trip_id))


@me.post("/trips/{trip_id}/rating", response_model=TripOut, summary="Đánh giá Chuyến đã đi")
async def rate_trip(
    trip_id: uuid.UUID, body: RatingIn, session: SessionDep, user: Rider
) -> TripOut:
    return _trip(await rides.rate(session, user, trip_id, body.rating, body.comment))


# --- Ảnh đội mũ, Ảnh trả xe, Cờ vi phạm (FR-47, FR-48) --------------------------------------


@me.post(
    "/helmet-checks",
    response_model=HelmetCheckOut,
    status_code=status.HTTP_201_CREATED,
    summary="Chụp Ảnh đội mũ trước khi mở khóa xe đạp điện (AI chấm, hạn 5 phút)",
)
async def helmet_check(
    session: SessionDep,
    user: Renter,
    vehicle_code: Annotated[str, Form(min_length=1, max_length=20)],
    file: Annotated[UploadFile, File(description="Ảnh JPEG, PNG hoặc WebP")],
) -> HelmetCheckOut:
    r = await photos.helmet_check(session, user, vehicle_code, file)
    c = r.check
    return HelmetCheckOut(
        id=c.id,
        vehicle_code=r.vehicle_code,
        status=c.verdict,
        passed=c.verdict == "pass",
        expires_at=c.expires_at,
    )


@me.post(
    "/trips/current/return-photos",
    response_model=ReturnPhotoOut,
    status_code=status.HTTP_201_CREATED,
    summary="Chụp Ảnh trả xe (tối đa 3 lần); lần 3 không đạt vẫn khóa được, Chuyến mang cờ",
)
async def return_photo(
    session: SessionDep,
    user: Renter,
    file: Annotated[UploadFile, File(description="Ảnh JPEG, PNG hoặc WebP")],
    virtual: Annotated[
        bool, Form(description="Ảnh chụp trong cảnh 3D của màn lái xe (chỉ Xe ảo)")
    ] = False,
) -> ReturnPhotoOut:
    r = await photos.return_photo(session, user, file, virtual)
    return ReturnPhotoOut(
        attempt=r.attempt,
        max_attempts=photos.RETURN_MAX_ATTEMPTS,
        passed=r.passed,
        can_retry=r.can_retry,
        proceed=r.proceed,
        reason=r.reason,
    )


Reviewer = Annotated[CurrentUser, Depends(require(Perm.VIOLATION_REVIEW))]
TripViewer = Annotated[CurrentUser, Depends(require(Perm.TRIPS_VIEW))]


def _review_out(t: Trip) -> ViolationReviewOut:
    return ViolationReviewOut(
        trip_id=t.id,
        violation_status=t.violation_status,
        reviewed_by=t.reviewed_by,
        reviewed_at=t.reviewed_at,
    )


@staff.post(
    "/trips/{trip_id}/violation-review",
    response_model=ViolationReviewOut,
    summary="Xác nhận vi phạm hoặc bỏ Cờ vi phạm của Chuyến",
)
async def violation_review(
    trip_id: uuid.UUID, body: ViolationReviewIn, session: SessionDep, user: Reviewer
) -> ViolationReviewOut:
    async with session.begin():
        return _review_out(await photos.review_violation(session, trip_id, body.confirm, user.id))


@staff.post(
    "/trips/{trip_id}/violation-review/undo",
    response_model=ViolationReviewOut,
    summary="Hoàn tác lần xét vừa bấm (trong 2 phút); hết đường lùi thì 409 UNDO_EXPIRED",
)
async def undo_violation_review(
    trip_id: uuid.UUID, body: ViolationUndoIn, session: SessionDep, user: Reviewer
) -> ViolationReviewOut:
    async with session.begin():
        return _review_out(await photos.undo_review(session, trip_id, user.id, body.since))


@staff.get(
    "/trips/{trip_id}/photos",
    response_model=list[TripPhotoOut],
    summary="Ảnh đội mũ, Ảnh trả xe của Chuyến kèm kết quả AI (chỉ để tham khảo)",
)
async def trip_photos(trip_id: uuid.UUID, session: SessionDep, _: TripViewer) -> list[TripPhotoOut]:
    async with session.begin():
        rows = await photos.trip_photos(session, trip_id)
    return [
        TripPhotoOut(
            id=p.id,
            kind=p.kind,
            url=None if p.deleted_at else media_url(p.media_key),
            attempt=p.attempt,
            ai_verdict=p.verdict,
            ai_reason=p.reason,
            created_at=p.created_at,
        )
        for p in rows
    ]


# --- Danh sách Chuyến bên quản trị (story 5.9, 5.11; FR-53, AD-16) -------------------------
# Nhân viên vận hành không thấy Cước: trả `StaffTripPage` (không có trường `fare`, không null).

STAFF_PAGE_SIZE = 20
STAFF_PAGE_MAX = 50


def _staff_row(r: repo.StaffTripRow) -> StaffTripRow:
    t = r.trip
    return StaffTripRow(
        id=t.id,
        renter_id=t.renter_id,
        renter_email=r.renter_email,
        renter_name=r.renter_name,
        renter_kind=r.renter_kind,
        vehicle_code=r.vehicle_code,
        vehicle_type=r.vehicle_type,
        started_at=t.started_at,
        ended_at=t.ended_at,
        actual_m=t.actual_m,
        rating=t.rating,
        violation_status=t.violation_status,
        failed_photos=r.failed_photos,
        is_seed=t.is_seed,
    )


def _admin_row(r: repo.StaffTripRow) -> AdminTripRow:
    return AdminTripRow(**_staff_row(r).model_dump(), fare=r.trip.fare)


def _check_range(start: datetime | None, end: datetime | None) -> None:
    if start is not None and end is not None and end <= start:
        raise AppError(
            "VALIDATION_FAILED",
            "`to` must be after `from`",
            status_code=422,
            details={"fields": [{"loc": ["query", "to"], "type": "range_inverted"}]},
        )


def _staff_filter(
    renter_id: uuid.UUID | None = None,
    vehicle_id: uuid.UUID | None = None,
    vehicle_type: VehicleType | None = None,
    violation_status: ViolationStatus | None = None,
    start: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    end: Annotated[AwareDatetime | None, Query(alias="to")] = None,
    q: Annotated[
        str | None, Query(max_length=100, description="Họ tên, email Người thuê hoặc mã xe")
    ] = None,
) -> repo.StaffTripFilter:
    _check_range(start, end)
    return repo.StaffTripFilter(
        renter_id=renter_id,
        vehicle_id=vehicle_id,
        vehicle_type=vehicle_type.value if vehicle_type else None,
        violation_status=violation_status.value if violation_status else None,
        start=start,
        end=end,
        q=q or None,
    )


StaffFilter = Annotated[repo.StaffTripFilter, Depends(_staff_filter)]


@staff.get(
    "/trips",
    response_model=AdminTripPage | StaffTripPage,
    summary="Mọi Chuyến, mới bắt đầu trước; lọc thời gian, Xe, Loại xe, Người thuê, Cờ vi phạm",
    description="Quản trị viên nhận thêm `fare` ở từng dòng; Nhân viên vận hành không có.",
)
async def list_trips(
    session: SessionDep,
    user: TripViewer,
    f: StaffFilter,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=STAFF_PAGE_MAX)] = STAFF_PAGE_SIZE,
) -> AdminTripPage | StaffTripPage:
    async with session.begin():
        rows, total = await repo.staff_trips(
            session, f, offset=(page - 1) * page_size, limit=page_size
        )
    if user.has(Perm.TRIPS_FARE):
        return AdminTripPage(
            items=[_admin_row(r) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
        )
    return StaffTripPage(
        items=[_staff_row(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@staff.get(
    "/trips/counts",
    response_model=StaffTripCountsOut,
    summary="Số Chuyến khớp bộ lọc theo Cờ vi phạm và theo ngày",
)
async def count_trips(session: SessionDep, _: TripViewer, f: StaffFilter) -> StaffTripCountsOut:
    async with session.begin():
        c = await repo.staff_trip_counts(session, f)
    return StaffTripCountsOut(
        total=sum(c.by_status.values()),
        pending=c.by_status.get(ViolationStatus.PENDING.value, 0),
        confirmed=c.by_status.get(ViolationStatus.CONFIRMED.value, 0),
        dismissed=c.by_status.get(ViolationStatus.DISMISSED.value, 0),
        days=c.by_day,
    )


@staff.get(
    "/trips/{trip_id}",
    response_model=AdminTripDetail | StaffTripDetail,
    summary="Chi tiết một Chuyến: lộ trình, thời gian, quãng đường, đánh giá, Cờ vi phạm",
    description="Quản trị viên nhận thêm Cước, cách tính, tổng trừ cước và tổng đã hoàn; "
    "Nhân viên vận hành không có các trường này (bỏ hẳn, không null).",
)
async def get_trip(
    trip_id: uuid.UUID, session: SessionDep, user: TripViewer
) -> AdminTripDetail | StaffTripDetail:
    async with session.begin():
        d = await staff_detail.trip_detail(session, trip_id)
    t = d.trip
    base = StaffTripDetail(
        id=t.id,
        is_seed=t.is_seed,
        renter_id=t.renter_id,
        renter_email=d.renter_email,
        renter_name=d.renter_name,
        renter_kind=d.renter_kind,
        renter_violations=d.renter_violations,
        vehicle_id=t.vehicle_id,
        vehicle_code=d.vehicle_code,
        vehicle_type=d.vehicle_type,
        started_at=t.started_at,
        ended_at=t.ended_at,
        actual_m=t.actual_m,
        billed_m=t.billed_m,
        billed_minutes=t.billed_minutes,
        billed_by_route=t.billed_by_route,
        off_route=t.off_route,
        destination_station=d.destination_station,
        end_station=d.end_station,
        rating=t.rating,
        comment=t.comment,
        violation_status=t.violation_status,
        reviewed_at=t.reviewed_at,
        driving_score=t.driving_score,
        track=[[lon, lat] for lon, lat in d.track],
    )
    if not user.has(Perm.TRIPS_FARE):
        return base
    f = d.fare
    return AdminTripDetail(
        **base.model_dump(),
        fare=t.fare,
        fare_breakdown=TripFareOut(
            unlock_fee=f.unlock_fee,
            minutes=f.minutes,
            minute_fee=f.minute_fee,
            billed_m=f.billed_m,
            distance_fee=f.distance_fee,
            total=f.total,
        )
        if f
        else None,
        charged=d.charged,
        refunded=d.refunded,
    )
