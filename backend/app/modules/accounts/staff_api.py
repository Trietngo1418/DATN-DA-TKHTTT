"""Nhân viên tra cứu Người thuê và Khóa tài khoản (story 5.11; FR-31, FR-10, NFR-10, AD-15, AD-17).

- `GET /staff/renters`: tìm theo tên hoặc email (không phân biệt hoa thường), lọc theo loại và nhóm
  (vi phạm nhiều lần, đã khóa, còn lại), phân trang. Người vi phạm nhiều lần đứng đầu.
- `GET /staff/renters/counts`: số người từng nhóm cho nút lọc.
- `GET /staff/renters/{id}`: hồ sơ một Người thuê kèm các vi phạm và vài Chuyến gần nhất (Cước chỉ
  Quản trị viên nhận). Lịch sử Chuyến ở `GET /staff/trips?renter_id=`, Giao dịch ở
  `GET /staff/renters/{id}/transactions` (wallet, chỉ Quản trị viên).
- `POST /staff/renters/{id}/lock`, `/unlock`: chỉ Quản trị viên. Khóa không thu hồi token: người bị
  khóa vẫn đăng nhập, xem Ví và kết thúc Chuyến đang chạy, nhưng không giữ xe, không mở khóa được
  (`ACCOUNT_LOCKED`). Mỗi lần đổi ghi nhật ký thao tác trong cùng giao dịch.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit
from app.core.deps import SessionDep
from app.core.enums import RenterKind, UserRole
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts import renters
from app.modules.accounts.models import UserAccount
from app.modules.accounts.schemas import (
    AdminRenterDetailOut,
    AdminRenterTripOut,
    RenterCountsOut,
    RenterDetailOut,
    RenterPage,
    RenterRowOut,
    RenterTripOut,
    RidingWorstOut,
)

staff = APIRouter(prefix="/staff", tags=["renters"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.RENTERS_VIEW))]
Locker = Annotated[CurrentUser, Depends(require(Perm.RENTERS_LOCK))]

PAGE_SIZE = 20
PAGE_MAX = 50


def _row(r: renters.RenterRow) -> RenterRowOut:
    u = r.account
    return RenterRowOut(
        id=u.id,
        email=u.email,
        full_name=u.full_name,
        phone=u.phone,
        renter_kind=u.renter_kind,
        status=u.status,
        account_locked=u.account_locked,
        created_at=u.created_at,
        trips_30d=r.trips_30d,
        trips_total=r.trips_total,
        last_trip_at=r.last_trip_at,
        violations_30d=r.violations_30d,
        last_violation_at=r.last_violation_at,
        last_violation_station=r.last_violation_station,
        riding=r.riding
        and RidingWorstOut(
            kind=r.riding.kind, count=r.riding.count, usual=round(r.riding.usual, 1)
        ),
    )


def _trip(t: renters.RenterTrip) -> RenterTripOut:
    return RenterTripOut(
        id=t.id,
        started_at=t.started_at,
        ended_at=t.ended_at,
        vehicle_code=t.vehicle_code,
        end_station=t.end_station,
        actual_m=t.actual_m,
    )


async def _detail(
    session: AsyncSession, viewer: CurrentUser, u: UserAccount
) -> AdminRenterDetailOut | RenterDetailOut:
    violations = await renters.trips(session, u.id, confirmed=True)
    recent = await renters.trips(session, u.id, limit=renters.RECENT_TRIPS)
    common = {
        **_row(await renters.one(session, u.id)).model_dump(),
        "activated_at": u.activated_at,
        "consented_at": u.consented_at,
        "confirmed_violations": len(violations),
        "violations": [_trip(t) for t in violations],
    }
    if viewer.has(Perm.TRIPS_FARE):
        return AdminRenterDetailOut(
            **common,
            recent_trips=[AdminRenterTripOut(**_trip(t).model_dump(), fare=t.fare) for t in recent],
        )
    return RenterDetailOut(**common, recent_trips=[_trip(t) for t in recent])


async def _renter(
    session: AsyncSession, renter_id: uuid.UUID, *, lock: bool = False
) -> UserAccount:
    u = await session.get(UserAccount, renter_id, with_for_update=lock)
    if u is None or u.role != UserRole.RENTER.value:
        raise AppError("RENTER_NOT_FOUND", "renter not found", status_code=404)
    return u


@staff.get(
    "/renters",
    response_model=RenterPage,
    summary="Người thuê: vi phạm nhiều lần trước, rồi người đi nhiều nhất trong 30 ngày",
)
async def list_renters(
    session: SessionDep,
    _: Viewer,
    q: Annotated[
        str | None, Query(max_length=200, description="Một phần họ tên hoặc email")
    ] = None,
    renter_kind: RenterKind | None = None,
    group: Annotated[
        renters.RenterGroup | None,
        Query(
            description="repeat: từ 2 vi phạm trong 30 ngày, chưa khóa; locked: đã khóa; "
            "rough: lái mạnh tay hơn hẳn mức thường, nặng nhất trước"
        ),
    ] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=PAGE_MAX)] = PAGE_SIZE,
) -> RenterPage:
    async with session.begin():
        rows, total = await renters.page(
            session,
            renters.RenterFilter(q=q, kind=renter_kind, group=group),
            offset=(page - 1) * page_size,
            limit=page_size,
        )
        items = [_row(r) for r in rows]
    return RenterPage(items=items, total=total, page=page, page_size=page_size)


# Đứng trước `/renters/{renter_id}` để "counts" không bị đọc thành id.
@staff.get(
    "/renters/counts",
    response_model=RenterCountsOut,
    summary="Số Người thuê theo nhóm, không kể bộ lọc",
)
async def count_renters(session: SessionDep, _: Viewer) -> RenterCountsOut:
    async with session.begin():
        c = await renters.counts(session)
    return RenterCountsOut(total=c.total, repeat=c.repeat, locked=c.locked, rough=c.rough)


@staff.get(
    "/renters/{renter_id}",
    response_model=AdminRenterDetailOut | RenterDetailOut,
    summary="Hồ sơ một Người thuê, các vi phạm và vài Chuyến gần nhất",
    description="Quản trị viên nhận thêm `fare` ở Chuyến gần nhất; Nhân viên vận hành không có.",
)
async def get_renter(
    renter_id: uuid.UUID, session: SessionDep, user: Viewer
) -> AdminRenterDetailOut | RenterDetailOut:
    async with session.begin():
        return await _detail(session, user, await _renter(session, renter_id))


async def _set_locked(
    session: AsyncSession, actor: CurrentUser, renter_id: uuid.UUID, locked: bool
) -> AdminRenterDetailOut | RenterDetailOut:
    async with session.begin():
        u = await _renter(session, renter_id, lock=True)
        if u.account_locked != locked:
            u.account_locked = locked
            await session.flush()
            await audit.record(
                session,
                actor.id,
                "renter.lock" if locked else "renter.unlock",
                "user_account",
                u.id,
                {"account_locked": not locked},
                {"account_locked": locked},
            )
        return await _detail(session, actor, u)


@staff.post(
    "/renters/{renter_id}/lock",
    response_model=AdminRenterDetailOut | RenterDetailOut,
    summary="Khóa tài khoản: không giữ xe, không mở khóa được; vẫn đăng nhập, trả xe đang đi",
)
async def lock_renter(
    renter_id: uuid.UUID, session: SessionDep, user: Locker
) -> AdminRenterDetailOut | RenterDetailOut:
    return await _set_locked(session, user, renter_id, True)


@staff.post(
    "/renters/{renter_id}/unlock",
    response_model=AdminRenterDetailOut | RenterDetailOut,
    summary="Mở khóa tài khoản: thuê lại được",
)
async def unlock_renter(
    renter_id: uuid.UUID, session: SessionDep, user: Locker
) -> AdminRenterDetailOut | RenterDetailOut:
    return await _set_locked(session, user, renter_id, False)
