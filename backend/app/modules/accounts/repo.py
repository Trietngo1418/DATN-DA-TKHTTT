"""Truy vấn bảng của accounts. Repo không commit (spine); chỉ chạm bảng D1 (AD-2)."""

import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.accounts.models import AuthToken, OtpCode, UserAccount


async def get_by_email(
    session: AsyncSession, email: str, *, for_update: bool = False
) -> UserAccount | None:
    stmt = select(UserAccount).where(UserAccount.email == email)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def get(
    session: AsyncSession, user_id: uuid.UUID, *, for_update: bool = False
) -> UserAccount | None:
    stmt = select(UserAccount).where(UserAccount.id == user_id)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def retire_otps(session: AsyncSession, user_id: uuid.UUID, at: datetime) -> None:
    """Đánh dấu mọi mã OTP còn dùng được của tài khoản là đã hết hiệu lực."""
    await session.execute(
        update(OtpCode)
        .where(OtpCode.user_id == user_id, OtpCode.used_at.is_(None))
        .values(used_at=at)
    )


async def latest_otp(
    session: AsyncSession, user_id: uuid.UUID, *, unused_only: bool, for_update: bool = False
) -> OtpCode | None:
    stmt = select(OtpCode).where(OtpCode.user_id == user_id)
    if unused_only:
        stmt = stmt.where(OtpCode.used_at.is_(None))
    stmt = stmt.order_by(OtpCode.created_at.desc(), OtpCode.id.desc()).limit(1)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def retire_tokens(session: AsyncSession, user_id: uuid.UUID, at: datetime) -> None:
    """Hủy mọi link một lần còn dùng được của tài khoản (link mới thay link cũ)."""
    await session.execute(
        update(AuthToken)
        .where(AuthToken.user_id == user_id, AuthToken.used_at.is_(None))
        .values(used_at=at)
    )


async def latest_token(session: AsyncSession, user_id: uuid.UUID) -> AuthToken | None:
    stmt = (
        select(AuthToken)
        .where(AuthToken.user_id == user_id)
        .order_by(AuthToken.created_at.desc(), AuthToken.id.desc())
        .limit(1)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def get_token(
    session: AsyncSession, token_hash: str, *, for_update: bool = False
) -> AuthToken | None:
    stmt = select(AuthToken).where(AuthToken.token_hash == token_hash)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def names_by_id(session: AsyncSession, ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
    """Tên hiển thị (họ tên, chưa có thì email) của nhiều tài khoản, cho danh sách bên quản trị."""
    if not ids:
        return {}
    rows = await session.execute(
        select(UserAccount.id, UserAccount.full_name, UserAccount.email).where(
            UserAccount.id.in_(ids)
        )
    )
    return {uid: name or email for uid, name, email in rows.all()}
