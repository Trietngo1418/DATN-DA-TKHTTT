"""Tiện ích cho test chạm CSDL thật: dò CSDL, dựng URL, cấu hình Alembic, truy vấn nhanh.

Không có CSDL thì test bỏ qua; REQUIRE_DB=1 biến việc bỏ qua thành lỗi.
"""

import os
import socket
from pathlib import Path

import asyncpg
import pytest
from alembic.config import Config
from sqlalchemy.engine import URL, make_url

from app.core.config import get_settings

BACKEND = Path(__file__).resolve().parents[1]


def base_url_or_skip() -> URL:
    raw = get_settings().database_url
    url = make_url(raw) if raw else None
    if url is not None and url.host == "localhost":
        # Trên Windows, "localhost" thử IPv6 trước rồi mới lùi về IPv4: ~2 giây mỗi kết nối.
        url = url.set(host="127.0.0.1")
    if url is None or not reachable(url):
        if os.environ.get("REQUIRE_DB") == "1":
            pytest.fail("REQUIRE_DB=1 nhưng không nối được CSDL")
        pytest.skip("cần container db: docker compose up -d db")
    return url


def reachable(url: URL) -> bool:
    try:
        with socket.create_connection((url.host or "localhost", url.port or 5432), timeout=1):
            return True
    except OSError:
        return False


def dsn(url: URL) -> str:
    """URL cho asyncpg (bỏ hậu tố driver của SQLAlchemy)."""
    return url.set(drivername="postgresql").render_as_string(hide_password=False)


def alembic_config(url: URL) -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["database_url"] = url.render_as_string(hide_password=False)
    cfg.attributes["configure_logger"] = False
    return cfg


async def execute(url: URL, sql: str) -> None:
    conn = await asyncpg.connect(dsn(url))
    try:
        await conn.execute(sql)
    finally:
        await conn.close()


async def fetch(url: URL, sql: str) -> list:
    conn = await asyncpg.connect(dsn(url))
    try:
        return [row[0] for row in await conn.fetch(sql)]
    finally:
        await conn.close()
