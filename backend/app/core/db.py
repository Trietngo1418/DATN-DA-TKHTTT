"""Engine và phiên SQLAlchemy async, tạo lười khi dùng lần đầu.

Quy ước (spine): thay đổi trạng thái chỉ trong `service.py`, mỗi lời gọi một giao dịch
`async with session.begin()`; router không mở giao dịch, repo không commit.

Engine gắn với event loop tạo ra kết nối đầu tiên. App chạy một loop nên cache là đủ;
chỗ nào chạy nhiều loop (test, script `asyncio.run` nhiều lần) thì gọi `dispose_engine()`
trước khi loop cũ đóng.
"""

from functools import lru_cache

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Gốc của mọi model; Alembic đọc `Base.metadata`."""


@lru_cache
def get_engine() -> AsyncEngine:
    # Import muộn để model import được mà không cần cấu hình.
    from app.core.config import get_settings

    return create_async_engine(get_settings().require_database_url(), pool_pre_ping=True)


@lru_cache
def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def dispose_engine() -> None:
    """Đóng pool và xóa cache để lần gọi sau tạo engine mới trên loop hiện tại."""
    try:
        if get_engine.cache_info().currsize:
            await get_engine().dispose()
    finally:
        get_sessionmaker.cache_clear()
        get_engine.cache_clear()
