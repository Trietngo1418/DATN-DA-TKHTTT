"""Tiện ích cho test có đăng nhập: tạo tài khoản, client gọi app trên CSDL tạm, lấy token.

Client dùng base_url https để cookie phiên (cờ Secure) được gửi lại như trên trình duyệt.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import security
from app.core.deps import get_session
from app.core.enums import AccountStatus, UserRole
from app.main import create_app
from app.modules.accounts import service
from app.modules.accounts.models import UserAccount

PASSWORD = "mat-khau-thu-1"


async def make_user(
    sm: async_sessionmaker[AsyncSession],
    email: str,
    role: UserRole = UserRole.RENTER,
    *,
    password: str = PASSWORD,
    status: AccountStatus = AccountStatus.ACTIVE,
) -> UserAccount:
    async with sm() as s, s.begin():
        return await service.create_account(
            s, email=email, password=password, role=role, status=status
        )


def bearer(user: UserAccount) -> dict[str, str]:
    token = security.create_token(user.id, user.role, user.token_version).token
    return {"Authorization": f"Bearer {token}"}


@asynccontextmanager
async def client_for(
    sm: async_sessionmaker[AsyncSession], app: FastAPI | None = None
) -> AsyncIterator[httpx.AsyncClient]:
    app = app or create_app()

    async def session_override() -> AsyncIterator[AsyncSession]:
        async with sm() as s:
            yield s

    app.dependency_overrides[get_session] = session_override
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="https://test") as client:
        yield client
