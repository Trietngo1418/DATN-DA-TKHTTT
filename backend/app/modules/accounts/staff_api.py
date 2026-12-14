"""Nhân viên tra cứu Người thuê và Khóa tài khoản (story 5.11; FR-31, FR-10, NFR-10, AD-15, AD-17).

- `GET /staff/renters`: tìm theo tên hoặc email (không phân biệt hoa thường), phân trang.
- `GET /staff/renters/{id}`: hồ sơ một Người thuê. Lịch sử Chuyến ở `GET /staff/trips?renter_id=`,
  Giao dịch ở `GET /staff/renters/{id}/transactions` (wallet, chỉ Quản trị viên).
- `POST /staff/renters/{id}/lock`, `/unlock`: chỉ Quản trị viên. Khóa không thu hồi token: người bị
  khóa vẫn đăng nhập, xem Ví và kết thúc Chuyến đang chạy, nhưng không giữ xe, không mở khóa được
  (`ACCOUNT_LOCKED`). Mỗi lần đổi ghi nhật ký thao tác trong cùng giao dịch.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit
from app.core.deps import SessionDep
from app.core.enums import UserRole
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts.models import UserAccount
from app.modules.accounts.schemas import RenterDetailOut, RenterPage, RenterRowOut

staff = APIRouter(prefix="/staff", tags=["renters"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.RENTERS_VIEW))]
Locker = Annotated[CurrentUser, Depends(require(Perm.RENTERS_LOCK))]

PAGE_SIZE = 20
PAGE_MAX = 50


def _row(u: UserAccount) -> RenterRowOut:
    return RenterRowOut(
        id=u.id,
        email=u.email,
        full_name=u.full_name,
        phone=u.phone,
        renter_kind=u.renter_kind,
        status=u.status,
        account_locked=u.account_locked,
        created_at=u.created_at,
    )


async def _detail(session: AsyncSession, u: UserAccount) -> RenterDetailOut:
    from app.modules.trips import photos

    return RenterDetailOut(
        **_row(u).model_dump(),
        activated_at=u.activated_at,
        consented_at=u.consented_at,
        confirmed_violations=await photos.confirmed_violations(session, u.id),
    )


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
    summary="Tìm Người thuê theo tên hoặc email, mới đăng ký trước",
)
async def list_renters(
    session: SessionDep,
    _: Viewer,
    q: Annotated[
        str | None, Query(max_length=200, description="Một phần họ tên hoặc email")
    ] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=PAGE_MAX)] = PAGE_SIZE,
) -> RenterPage:
    where = [UserAccount.role == UserRole.RENTER.value]
    term = (q or "").strip()
    if term:
        where.append(
            or_(
                UserAccount.email.icontains(term, autoescape=True),
                UserAccount.full_name.icontains(term, autoescape=True),
            )
        )
    async with session.begin():
        total = (
            await session.execute(select(func.count()).select_from(UserAccount).where(*where))
        ).scalar_one()
        rows = await session.execute(
            select(UserAccount)
            .where(*where)
            .order_by(UserAccount.created_at.desc(), UserAccount.email)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = [_row(u) for u in rows.scalars()]
    return RenterPage(items=items, total=int(total), page=page, page_size=page_size)


@staff.get("/renters/{renter_id}", response_model=RenterDetailOut, summary="Hồ sơ một Người thuê")
async def get_renter(renter_id: uuid.UUID, session: SessionDep, _: Viewer) -> RenterDetailOut:
    async with session.begin():
        return await _detail(session, await _renter(session, renter_id))


async def _set_locked(
    session: AsyncSession, actor: CurrentUser, renter_id: uuid.UUID, locked: bool
) -> RenterDetailOut:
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
        return await _detail(session, u)


@staff.post(
    "/renters/{renter_id}/lock",
    response_model=RenterDetailOut,
    summary="Khóa tài khoản: không giữ xe, không mở khóa được; vẫn đăng nhập, trả xe đang đi",
)
async def lock_renter(renter_id: uuid.UUID, session: SessionDep, user: Locker) -> RenterDetailOut:
    return await _set_locked(session, user, renter_id, True)


@staff.post(
    "/renters/{renter_id}/unlock",
    response_model=RenterDetailOut,
    summary="Mở khóa tài khoản: thuê lại được",
)
async def unlock_renter(renter_id: uuid.UUID, session: SessionDep, user: Locker) -> RenterDetailOut:
    return await _set_locked(session, user, renter_id, False)
