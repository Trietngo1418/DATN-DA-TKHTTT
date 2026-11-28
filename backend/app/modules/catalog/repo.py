"""Truy vấn bảng của catalog. Repo không commit (spine)."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.catalog.models import SystemSetting


async def get_setting_row(
    session: AsyncSession, key: str, *, for_update: bool = False
) -> SystemSetting | None:
    stmt = select(SystemSetting).where(SystemSetting.key == key)
    if for_update:
        stmt = stmt.with_for_update()
    return (await session.execute(stmt)).scalar_one_or_none()


async def put_setting_row(
    session: AsyncSession,
    row: SystemSetting | None,
    key: str,
    value: Any,
    updated_by: uuid.UUID | None,
    at: datetime,
) -> SystemSetting:
    if row is None:
        row = SystemSetting(key=key, value=value, updated_by=updated_by, updated_at=at)
        session.add(row)
    else:
        row.value = value
        row.updated_by = updated_by
        row.updated_at = at
    await session.flush()
    return row
