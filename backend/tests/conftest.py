import asyncio
import re
import uuid
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from contextlib import contextmanager
from datetime import UTC, datetime

import pytest
from alembic import command
from dbutil import alembic_config, base_url_or_skip, execute
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core import clock, security
from app.integrations import email as mail
from app.modules.catalog import settings as catalog_settings


@pytest.fixture(autouse=True)
def _fast_bcrypt(monkeypatch: pytest.MonkeyPatch) -> None:
    """bcrypt 4 vòng thay vì 12 để test tạo nhiều tài khoản vẫn nhanh."""
    monkeypatch.setattr(security, "BCRYPT_ROUNDS", 4)


@pytest.fixture
def outbox() -> Iterator[mail.FakeSender]:
    """Thay cổng thư bằng bản giả; `outbox.sent` là các thư đã gửi trong test."""
    fake = mail.FakeSender()
    mail.set_sender(fake)
    yield fake
    mail.set_sender(None)


@pytest.fixture
def fake_clock() -> Iterator[clock.FakeClock]:
    """Đồng hồ giả đứng ở 2026-01-01T00:00Z; tự trả về đồng hồ thật sau test."""
    fc = clock.FakeClock(datetime(2026, 1, 1, tzinfo=UTC))
    clock.set_clock(fc)
    yield fc
    clock.reset_clock()


@pytest.fixture
def empty_db() -> Iterator[URL]:
    """CSDL trống tên ngẫu nhiên, xóa sau test; không đụng CSDL dev."""
    with _temp_db() as url:
        yield url


@pytest.fixture(scope="session")
def _migrated_template() -> Iterator[URL]:
    """Migrate tới head đúng một lần mỗi phiên test; các test sao ra từ CSDL mẫu này."""
    with _temp_db() as url:
        command.upgrade(alembic_config(url), "head")
        yield url


@pytest.fixture
def migrated_db(_migrated_template: URL) -> Iterator[URL]:
    """CSDL đã migrate, riêng cho từng test (sao bằng CREATE DATABASE ... TEMPLATE)."""
    with _temp_db(template=_migrated_template.database) as url:
        yield url


@contextmanager
def _temp_db(template: str | None = None) -> Iterator[URL]:
    url = base_url_or_skip()
    name = f"test_{uuid.uuid4().hex[:8]}"
    admin = url.set(database="postgres")
    tpl = f' TEMPLATE "{template}"' if template else ""
    asyncio.run(execute(admin, f'CREATE DATABASE "{name}"{tpl}'))
    try:
        yield url.set(database=name)
    finally:
        asyncio.run(execute(admin, f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))


Session = async_sessionmaker[AsyncSession]


@pytest.fixture
def run_db(migrated_db: URL) -> Iterator[Callable[[Callable[[Session], Awaitable]], object]]:
    """Chạy một hàm async nhận sessionmaker trên CSDL đã migrate.

    Mỗi lần gọi là một `asyncio.run` với engine riêng (NullPool), nên không có kết nối nào
    bị mang sang event loop khác. Cache cấu hình được xóa trước và sau test.
    """

    def run(fn: Callable[[Session], Awaitable]) -> object:
        async def main() -> object:
            engine = create_async_engine(
                migrated_db.render_as_string(hide_password=False), poolclass=NullPool
            )
            try:
                return await fn(async_sessionmaker(engine, expire_on_commit=False))
            finally:
                await engine.dispose()

        return asyncio.run(main())

    catalog_settings.clear_cache()
    yield run
    catalog_settings.clear_cache()


# --- Khung kiểm thử theo cột Kiểm chứng (story 1.10, AD-32) ----------------------------------

REQ_RE = re.compile(r"^(FR-(0[1-9]|[1-4]\d|5[0-5])|NFR-(0[1-9]|1\d|2[0-4]))$")


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers",
        'req(*ids): mã yêu cầu mà kiểm thử kiểm chứng, ví dụ @pytest.mark.req("FR-13"). '
        "scripts/trace.py đọc marker này để lập bảng truy vết.",
    )


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Mã sai dạng (FR-7, FR-99, NFR-25) là lỗi ngay lúc thu thập, không đợi trace.py."""
    for item in items:
        for mark in item.iter_markers("req"):
            bad = [i for i in mark.args if not (isinstance(i, str) and REQ_RE.fullmatch(i))]
            if bad or not mark.args:
                raise pytest.UsageError(f"{item.nodeid}: mã yêu cầu sai {bad or '(trống)'}")


@pytest.fixture
def api(run_db, migrated_db: URL, fake_clock: clock.FakeClock, monkeypatch):
    """Kiểm thử acceptance: `api(fn)` chạy `await fn(client, sm)` rồi trả kết quả.

    `client` là `httpx.AsyncClient` gọi app thật (lifespan chạy đủ) trên CSDL tạm đã migrate,
    đồng hồ giả đứng ở 2026-01-01T00:00Z (`fake_clock`, tua bằng `fake_clock.advance`).
    `sm` là sessionmaker trên cùng CSDL để dựng dữ liệu hoặc soát kết quả.
    """
    import httpx

    from app.core import db
    from app.core.config import get_settings
    from app.core.deps import get_session
    from app.main import create_app

    monkeypatch.setenv("DATABASE_URL", migrated_db.render_as_string(hide_password=False))
    get_settings.cache_clear()
    db.get_engine.cache_clear()
    db.get_sessionmaker.cache_clear()

    def run(fn: Callable[[httpx.AsyncClient, Session], Awaitable]) -> object:
        async def body(sm: Session) -> object:
            app = create_app()

            async def session_override() -> AsyncIterator[AsyncSession]:
                async with sm() as s:
                    yield s

            app.dependency_overrides[get_session] = session_override
            async with app.router.lifespan_context(app):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
                    return await fn(c, sm)

        return run_db(body)

    yield run
    db.get_engine.cache_clear()
    db.get_sessionmaker.cache_clear()
    get_settings.cache_clear()
