"""Phụ thuộc dùng chung cho router: phiên CSDL theo request."""

from collections.abc import AsyncIterator
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_sessionmaker


async def get_session() -> AsyncIterator[AsyncSession]:
    """Một phiên cho mỗi request. Router chỉ đọc; ghi thì service tự mở giao dịch."""
    async with get_sessionmaker()() as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_session)]
