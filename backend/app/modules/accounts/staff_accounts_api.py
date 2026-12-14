"""API Tài khoản nhân viên (story 6.4, màn QT-27): chỉ Quản trị viên (`staff.manage`).

- `GET /staff/staff-accounts`: mọi tài khoản Nhân viên vận hành, Quản trị viên.
- `POST /staff/staff-accounts`: tạo tài khoản chờ đặt mật khẩu, gửi thư mời có link một lần.
- `PATCH /staff/staff-accounts/{id}`: đổi họ tên, vai trò, vô hiệu hóa hoặc bật lại.
- `POST /staff/staff-accounts/{id}/invite`: gửi lại thư mời khi tài khoản còn chờ.
"""

import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from app.core.deps import SessionDep
from app.core.enums import AccountStatus, UserRole
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts import staff_accounts

staff = APIRouter(prefix="/staff", tags=["staff-accounts"])
Manager = Annotated[CurrentUser, Depends(require(Perm.STAFF_MANAGE))]

StaffRole = Literal["operator", "admin"]


class StaffAccountOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str | None
    role: StaffRole
    status: AccountStatus = Field(
        description="`pending`: chưa đặt mật khẩu; `active`; `disabled`: bị vô hiệu"
    )
    created_at: datetime
    activated_at: datetime | None
    invite_expires_at: datetime | None = Field(
        description="Hạn link đặt mật khẩu còn dùng được; null khi không chờ hoặc link đã hết hạn"
    )


class StaffInvitedOut(StaffAccountOut):
    email_sent: bool = Field(description="Thư mời đã giao cho máy chủ thư hay chưa")


class StaffAccountIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=3, max_length=254)
    full_name: str | None = Field(default=None, max_length=200)
    role: StaffRole = "operator"


class StaffAccountPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, max_length=200)
    role: StaffRole | None = None
    status: Literal["active", "disabled"] | None = None


def _out(a: staff_accounts.StaffAccount) -> StaffAccountOut:
    u = a.user
    return StaffAccountOut(
        id=u.id,
        email=u.email,
        full_name=u.full_name,
        role=u.role,  # type: ignore[arg-type]
        status=AccountStatus(u.status),
        created_at=u.created_at,
        activated_at=u.activated_at,
        invite_expires_at=a.invite_expires_at,
    )


def _invited(r: staff_accounts.Invited) -> StaffInvitedOut:
    return StaffInvitedOut(**_out(r.account).model_dump(), email_sent=r.email_sent)


@staff.get(
    "/staff-accounts",
    response_model=list[StaffAccountOut],
    summary="Mọi tài khoản nhân viên: hoạt động, chờ đặt mật khẩu, vô hiệu",
)
async def list_staff(session: SessionDep, _: Manager) -> list[StaffAccountOut]:
    async with session.begin():
        rows = await staff_accounts.list_staff(session)
    return [_out(a) for a in rows]


@staff.post(
    "/staff-accounts",
    response_model=StaffInvitedOut,
    status_code=201,
    summary="Tạo tài khoản nhân viên và gửi thư mời đặt mật khẩu",
    description="Email đã có: 409 `EMAIL_TAKEN` tại ô `email`. Link đặt mật khẩu dùng một lần, "
    "hết hạn sau 72 giờ, mở màn Đặt mật khẩu mới.",
)
async def create_staff(body: StaffAccountIn, session: SessionDep, user: Manager) -> StaffInvitedOut:
    r = await staff_accounts.create_staff(
        session,
        actor=user.id,
        email=body.email,
        full_name=body.full_name,
        role=UserRole(body.role),
    )
    return _invited(r)


@staff.patch(
    "/staff-accounts/{account_id}",
    response_model=StaffAccountOut,
    summary="Đổi họ tên, vai trò, vô hiệu hóa hoặc bật lại tài khoản nhân viên",
    description="Đổi vai trò hay vô hiệu hóa thì phiên đang mở của người đó bị đăng xuất. "
    "Tự đổi vai trò, tự vô hiệu chính mình: 409 `STAFF_SELF_CHANGE`.",
)
async def update_staff(
    account_id: uuid.UUID, body: StaffAccountPatch, session: SessionDep, user: Manager
) -> StaffAccountOut:
    changes = body.model_dump(exclude_unset=True)
    a = await staff_accounts.update_staff(
        session, actor=user.id, user_id=account_id, changes=changes
    )
    return _out(a)


@staff.post(
    "/staff-accounts/{account_id}/invite",
    response_model=StaffInvitedOut,
    summary="Gửi lại thư mời đặt mật khẩu (tài khoản còn chờ)",
)
async def resend_invite(
    account_id: uuid.UUID, session: SessionDep, user: Manager
) -> StaffInvitedOut:
    return _invited(await staff_accounts.resend_invite(session, actor=user.id, user_id=account_id))
