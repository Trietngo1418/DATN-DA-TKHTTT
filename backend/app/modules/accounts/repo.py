"""Truy vấn bảng của accounts. Repo không commit (spine); chỉ chạm bảng D1 (AD-2)."""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.accounts.models import UserAccount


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
