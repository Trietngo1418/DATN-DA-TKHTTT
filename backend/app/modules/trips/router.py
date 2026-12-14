"""Endpoint của trips: Đặt giữ `/me/reservations`, kiểm điều kiện mở khóa `/me/unlock-checks`."""

from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.trips import service
from app.modules.trips.schemas import (
    ReservationIn,
    ReservationOut,
    UnlockCheckIn,
    UnlockCheckOut,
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
