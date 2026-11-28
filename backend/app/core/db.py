"""Engine và phiên SQLAlchemy async, tạo lười khi dùng lần đầu.

Quy ước (spine): thay đổi trạng thái chỉ trong `service.py`, mỗi lời gọi một giao dịch
`async with session.begin()`; router không mở giao dịch, repo không commit.
"""

from functools import lru_cache

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import get_settings


@lru_cache
def get_engine() -> AsyncEngine:
    return create_async_engine(get_settings().require_database_url(), pool_pre_ping=True)


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)
