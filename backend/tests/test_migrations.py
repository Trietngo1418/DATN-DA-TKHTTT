"""Alembic trên CSDL trống thật: migration gốc bật postgis + pgcrypto, chạy lại không lỗi.

Tạo một CSDL tạm tên ngẫu nhiên rồi xóa, nên không đụng CSDL dev. Không có CSDL thì
bỏ qua; REQUIRE_DB=1 biến việc bỏ qua thành lỗi.
"""

import asyncio
import os
import socket
import uuid
from collections.abc import Iterator
from pathlib import Path

import asyncpg
import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy.engine import URL, make_url

from app.core.config import get_settings

BACKEND = Path(__file__).resolve().parents[1]


def _base_url() -> URL | None:
    raw = get_settings().database_url
    return make_url(raw) if raw else None


def _reachable(url: URL) -> bool:
    try:
        with socket.create_connection((url.host or "localhost", url.port or 5432), timeout=1):
            return True
    except OSError:
        return False


def _dsn(url: URL) -> str:
    return url.set(drivername="postgresql").render_as_string(hide_password=False)


@pytest.fixture
def empty_db() -> Iterator[URL]:
    url = _base_url()
    if url is None or not _reachable(url):
        if os.environ.get("REQUIRE_DB") == "1":
            pytest.fail("REQUIRE_DB=1 nhưng không nối được CSDL")
        pytest.skip("cần container db: docker compose up -d db")
    name = f"mig_test_{uuid.uuid4().hex[:8]}"
    admin = _dsn(url.set(database="postgres"))

    async def run(sql: str) -> None:
        conn = await asyncpg.connect(admin)
        try:
            await conn.execute(sql)
        finally:
            await conn.close()

    asyncio.run(run(f'CREATE DATABASE "{name}"'))
    try:
        yield url.set(database=name)
    finally:
        asyncio.run(run(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))


def _config(url: URL) -> Config:
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.attributes["database_url"] = url.render_as_string(hide_password=False)
    cfg.attributes["configure_logger"] = False
    return cfg


async def _fetch(url: URL, sql: str) -> list[str]:
    conn = await asyncpg.connect(_dsn(url))
    try:
        return [row[0] for row in await conn.fetch(sql)]
    finally:
        await conn.close()


def test_upgrade_head_bat_postgis_pgcrypto_va_chay_lai_duoc(empty_db: URL) -> None:
    cfg = _config(empty_db)
    head = ScriptDirectory.from_config(cfg).get_current_head()

    command.upgrade(cfg, "head")
    extensions = asyncio.run(_fetch(empty_db, "SELECT extname FROM pg_extension"))
    assert {"postgis", "pgcrypto"} <= set(extensions)
    assert asyncio.run(_fetch(empty_db, "SELECT version_num FROM alembic_version")) == [head]
    # Hàm của pgcrypto dùng được (gen_random_uuid() thì có sẵn trong lõi PostgreSQL).
    assert asyncio.run(_fetch(empty_db, "SELECT encode(digest('x', 'sha256'), 'hex')"))

    command.upgrade(cfg, "head")
    assert asyncio.run(_fetch(empty_db, "SELECT version_num FROM alembic_version")) == [head]


def test_chi_co_mot_head() -> None:
    cfg = Config(str(BACKEND / "alembic.ini"))
    assert len(ScriptDirectory.from_config(cfg).get_heads()) == 1
