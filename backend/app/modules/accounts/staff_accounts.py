"""Tài khoản nhân viên (story 6.4; FR-32, NFR-10, AD-15, AD-17).

Quản trị viên tạo tài khoản Nhân viên vận hành hoặc Quản trị viên bằng email: tài khoản ở trạng
thái chờ, chưa có mật khẩu; thư mời mang link đặt mật khẩu một lần, hạn `INVITE_TTL`, mở màn Đặt
mật khẩu mới (MĐ-06) sẵn có, đặt xong thì tài khoản hoạt động (`service.reset_password`).

Gán vai trò, vô hiệu hóa đều tăng `token_version`, nên phiên đang mở của người đó bị từ chối ngay ở
lần gọi API kế tiếp; tài khoản bị vô hiệu thì đăng nhập lại trả `ACCOUNT_DISABLED`. Không ai tự đổi
vai trò hay tự vô hiệu chính mình (luôn còn ít nhất một Quản trị viên). Mọi thao tác ghi nhật ký
trong cùng giao dịch; thư gửi sau khi giao dịch đã commit, gửi hỏng không làm hỏng thao tác.
"""

import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit, clock
from app.core.enums import AccountStatus, UserRole
from app.core.errors import AppError
from app.integrations import email as mail
from app.integrations.email import templates
from app.modules.accounts import repo, service
from app.modules.accounts.models import AuthToken, UserAccount

INVITE_PURPOSE = "set_password"
INVITE_TTL = timedelta(hours=72)
STAFF_ROLES = (UserRole.OPERATOR.value, UserRole.ADMIN.value)
NAME_MAX = 100
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@dataclass(frozen=True, slots=True)
class StaffAccount:
    user: UserAccount
    # Hạn của thư mời còn dùng được (chỉ khi tài khoản còn chờ đặt mật khẩu).
    invite_expires_at: datetime | None


@dataclass(frozen=True, slots=True)
class Invited:
    account: StaffAccount
    email_sent: bool


def _field_error(field: str, kind: str, code: str, msg: str, status: int) -> AppError:
    return AppError(
        code, msg, status_code=status, details={"fields": [{"loc": ["body", field], "type": kind}]}
    )


def _clean_name(name: str | None) -> str | None:
    if name is None:
        return None
    name = " ".join(name.split())
    if len(name) > NAME_MAX:
        raise _field_error("full_name", "too_long", "VALIDATION_FAILED", "name too long", 422)
    return name or None


async def _invites(session: AsyncSession, ids: list[uuid.UUID]) -> dict[uuid.UUID, datetime]:
    """Hạn thư mời còn dùng được theo tài khoản (link đặt mật khẩu chưa dùng, chưa hết hạn)."""
    if not ids:
        return {}
    rows = await session.execute(
        select(AuthToken.user_id, AuthToken.expires_at).where(
            AuthToken.user_id.in_(ids),
            AuthToken.purpose == INVITE_PURPOSE,
            AuthToken.used_at.is_(None),
            AuthToken.expires_at > clock.now(),
        )
    )
    out: dict[uuid.UUID, datetime] = {}
    for user_id, expires_at in rows.all():
        if user_id not in out or expires_at > out[user_id]:
            out[user_id] = expires_at
    return out


async def list_staff(session: AsyncSession) -> list[StaffAccount]:
    """Mọi tài khoản nhân viên: hoạt động, chờ đặt mật khẩu, rồi vô hiệu; mới tạo trước."""
    users = (
        (
            await session.execute(
                select(UserAccount)
                .where(UserAccount.role.in_(STAFF_ROLES))
                .order_by(UserAccount.created_at.desc(), UserAccount.email)
            )
        )
        .scalars()
        .all()
    )
    invites = await _invites(session, [u.id for u in users])
    order = {AccountStatus.ACTIVE.value: 0, AccountStatus.PENDING.value: 1}
    users = sorted(users, key=lambda u: order.get(u.status, 2))
    return [
        StaffAccount(u, invites.get(u.id) if u.status == AccountStatus.PENDING.value else None)
        for u in users
    ]


async def _staff(session: AsyncSession, user_id: uuid.UUID, *, lock: bool = False) -> UserAccount:
    u = await session.get(UserAccount, user_id, with_for_update=lock)
    if u is None or u.role not in STAFF_ROLES:
        raise AppError("STAFF_NOT_FOUND", "staff account not found", status_code=404)
    return u


def _snapshot(u: UserAccount) -> dict[str, object]:
    return {"email": u.email, "full_name": u.full_name, "role": u.role, "status": u.status}


async def _send_invite(email: str, token: str) -> bool:
    hours = int(INVITE_TTL.total_seconds() // 3600)
    return await mail.deliver(templates.staff_invite(email, service.reset_link(token), hours))


async def create_staff(
    session: AsyncSession,
    *,
    actor: uuid.UUID,
    email: str,
    full_name: str | None,
    role: UserRole,
) -> Invited:
    email = service.normalize_email(email)
    if not _EMAIL_RE.fullmatch(email):
        raise _field_error("email", "email_invalid", "EMAIL_INVALID", "malformed email", 422)
    name = _clean_name(full_name)
    async with session.begin():
        if await repo.get_by_email(session, email) is not None:
            raise _field_error("email", "taken", "EMAIL_TAKEN", "email already registered", 409)
        user = await service.create_account(
            session,
            email=email,
            password=None,
            role=role,
            full_name=name,
            status=AccountStatus.PENDING,
        )
        token = await service.issue_password_token(session, user, INVITE_PURPOSE, INVITE_TTL)
        expires_at = clock.now() + INVITE_TTL
        await audit.record(
            session, actor, "staff.create", "user_account", user.id, new=_snapshot(user)
        )
    sent = await _send_invite(email, token)
    return Invited(StaffAccount(user, expires_at), sent)


async def resend_invite(session: AsyncSession, *, actor: uuid.UUID, user_id: uuid.UUID) -> Invited:
    """Gửi lại thư mời cho tài khoản còn chờ đặt mật khẩu: link cũ hết dùng được."""
    async with session.begin():
        user = await _staff(session, user_id, lock=True)
        if user.status != AccountStatus.PENDING.value:
            raise AppError("STAFF_NOT_PENDING", "account already has a password", status_code=409)
        token = await service.issue_password_token(session, user, INVITE_PURPOSE, INVITE_TTL)
        expires_at = clock.now() + INVITE_TTL
        await audit.record(
            session,
            actor,
            "staff.invite",
            "user_account",
            user.id,
            new={"invite_expires_at": expires_at.isoformat()},
        )
    sent = await _send_invite(user.email, token)
    return Invited(StaffAccount(user, expires_at), sent)


async def update_staff(
    session: AsyncSession,
    *,
    actor: uuid.UUID,
    user_id: uuid.UUID,
    changes: dict[str, object],
) -> StaffAccount:
    """Đổi họ tên, vai trò, trạng thái (`active` | `disabled`). Không đổi gì thì không ghi nhật ký.

    Bật lại tài khoản chưa có mật khẩu thì về trạng thái chờ đặt mật khẩu.
    """
    async with session.begin():
        user = await _staff(session, user_id, lock=True)
        old = _snapshot(user)
        if "full_name" in changes:
            user.full_name = _clean_name(changes["full_name"])  # type: ignore[arg-type]
        role = changes.get("role")
        status = changes.get("status")
        if user.id == actor and (
            (role is not None and role != user.role)
            or (status is not None and status != _visible_status(user))
        ):
            field = "role" if role is not None and role != user.role else "status"
            raise _field_error(field, "self", "STAFF_SELF_CHANGE", "cannot change own access", 409)
        revoke = False
        if role is not None and role != user.role:
            user.role = str(role)
            revoke = True
        if status is not None and status != _visible_status(user):
            if status == AccountStatus.DISABLED.value:
                user.status = AccountStatus.DISABLED.value
                revoke = True
            else:
                user.status = (
                    AccountStatus.ACTIVE.value
                    if user.password_hash
                    else AccountStatus.PENDING.value
                )
        if revoke:
            # Phiên đang mở của người này bị từ chối ngay ở lần gọi API kế tiếp (AD-15).
            user.token_version += 1
        new = _snapshot(user)
        if new != old:
            if old["status"] != new["status"]:
                action = (
                    "staff.disable"
                    if new["status"] == AccountStatus.DISABLED.value
                    else "staff.enable"
                )
            elif old["role"] != new["role"]:
                action = "staff.role_change"
            else:
                action = "staff.update"
            diff_old = {k: v for k, v in old.items() if new[k] != v}
            diff_new = {k: new[k] for k in diff_old}
            await audit.record(
                session, actor, action, "user_account", user.id, old=diff_old, new=diff_new
            )
        await session.flush()
        invites = await _invites(session, [user.id])
    return StaffAccount(
        user, invites.get(user.id) if user.status == AccountStatus.PENDING.value else None
    )


def _visible_status(u: UserAccount) -> str:
    """Trạng thái so với yêu cầu: chờ đặt mật khẩu tính như đang bật."""
    return AccountStatus.ACTIVE.value if u.status == AccountStatus.PENDING.value else u.status
