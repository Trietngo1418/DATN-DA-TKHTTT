"""Môi trường Alembic chạy async qua asyncpg, URL lấy từ `app.core.config`."""

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import create_async_engine

from app.core import audit  # noqa: F401  (đăng ký model vào Base.metadata)
from app.core.config import get_settings
from app.core.db import Base
from app.ml import history_models as ml_history  # noqa: F401
from app.ml import results as ml_results  # noqa: F401
from app.ml import runs as ml_runs  # noqa: F401
from app.modules.accounts import models as accounts_models  # noqa: F401
from app.modules.catalog import models as catalog_models  # noqa: F401
from app.modules.discovery import models as discovery_models  # noqa: F401
from app.modules.fleet import models as fleet_models  # noqa: F401
from app.modules.maintenance import models as maintenance_models  # noqa: F401
from app.modules.support import models as support_models  # noqa: F401
from app.modules.trips import models as trips_models  # noqa: F401
from app.modules.wallet import models as wallet_models  # noqa: F401

config = context.config
if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name)

# Model mới phải được import ở trên để --autogenerate thấy bảng.
target_metadata = Base.metadata


def _url() -> str:
    # Cho phép test truyền URL riêng qua config; mặc định đọc DATABASE_URL.
    return config.attributes.get("database_url") or get_settings().require_database_url()


def run_migrations_offline() -> None:
    context.configure(url=_url(), target_metadata=target_metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()


def _run_sync(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online() -> None:
    engine = create_async_engine(_url())
    try:
        async with engine.connect() as connection:
            await connection.run_sync(_run_sync)
    finally:
        await engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online())
