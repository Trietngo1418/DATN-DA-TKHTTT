"""Alembic trên CSDL trống thật: bật postgis + pgcrypto, tạo bảng nhật ký và cấu hình.

Fixture `empty_db` (conftest) tạo CSDL tạm tên ngẫu nhiên rồi xóa. Không có CSDL thì bỏ qua;
REQUIRE_DB=1 biến việc bỏ qua thành lỗi.
"""

import asyncio

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from dbutil import BACKEND, alembic_config, fetch
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.db import Base

_TRIGGERS_SQL = (
    "SELECT tgname FROM pg_trigger WHERE tgrelid = 'audit_log'::regclass "
    "AND NOT tgisinternal ORDER BY tgname"
)
_TABLES_SQL = (
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' "
    "AND tablename IN ('audit_log', 'system_setting') ORDER BY tablename"
)


def test_upgrade_head_bat_postgis_pgcrypto_va_chay_lai_duoc(empty_db: URL) -> None:
    cfg = alembic_config(empty_db)
    head = ScriptDirectory.from_config(cfg).get_current_head()

    command.upgrade(cfg, "head")
    extensions = asyncio.run(fetch(empty_db, "SELECT extname FROM pg_extension"))
    assert {"postgis", "pgcrypto"} <= set(extensions)
    assert asyncio.run(fetch(empty_db, "SELECT version_num FROM alembic_version")) == [head]
    # Hàm của pgcrypto dùng được (gen_random_uuid() thì có sẵn trong lõi PostgreSQL).
    assert asyncio.run(fetch(empty_db, "SELECT encode(digest('x', 'sha256'), 'hex')"))

    command.upgrade(cfg, "head")
    assert asyncio.run(fetch(empty_db, "SELECT version_num FROM alembic_version")) == [head]


def test_0002_tao_bang_va_trigger_ha_roi_nang_lai_duoc(empty_db: URL) -> None:
    cfg = alembic_config(empty_db)
    command.upgrade(cfg, "head")
    assert asyncio.run(fetch(empty_db, _TABLES_SQL)) == ["audit_log", "system_setting"]
    triggers = asyncio.run(fetch(empty_db, _TRIGGERS_SQL))
    assert triggers == ["audit_log_no_truncate", "audit_log_no_update_delete"]

    command.downgrade(cfg, "0001")
    assert asyncio.run(fetch(empty_db, _TABLES_SQL)) == []
    functions = "SELECT proname FROM pg_proc WHERE proname = 'audit_log_reject'"
    assert asyncio.run(fetch(empty_db, functions)) == []

    command.upgrade(cfg, "head")
    assert asyncio.run(fetch(empty_db, _TABLES_SQL)) == ["audit_log", "system_setting"]
    assert asyncio.run(fetch(empty_db, _TRIGGERS_SQL)) == triggers


def test_chi_co_mot_head() -> None:
    cfg = Config(str(BACKEND / "alembic.ini"))
    assert len(ScriptDirectory.from_config(cfg).get_heads()) == 1


def test_head_khop_metadata_cua_model(migrated_db: URL) -> None:
    """Model (Base.metadata) và migration viết tay không lệch nhau: autogenerate ra rỗng."""
    import app.core.audit  # noqa: F401
    import app.ml.history_models  # noqa: F401
    import app.ml.results  # noqa: F401
    import app.ml.runs  # noqa: F401
    import app.modules.accounts.models  # noqa: F401
    import app.modules.catalog.models  # noqa: F401
    import app.modules.fleet.models  # noqa: F401
    import app.modules.maintenance.models  # noqa: F401
    import app.modules.support.models  # noqa: F401
    import app.modules.trips.models  # noqa: F401
    import app.modules.wallet.models  # noqa: F401

    ours = set(Base.metadata.tables)

    def include(obj, name, type_, reflected, compare_to) -> bool:
        table = obj if type_ == "table" else getattr(obj, "table", None)
        return table is None or table.name in ours

    async def diff() -> list:
        engine = create_async_engine(migrated_db.render_as_string(hide_password=False))
        try:
            async with engine.connect() as conn:
                return await conn.run_sync(
                    lambda c: compare_metadata(
                        MigrationContext.configure(c, opts={"include_object": include}),
                        Base.metadata,
                    )
                )
        finally:
            await engine.dispose()

    assert ours == {
        "audit_log",
        "system_setting",
        "campus",
        "station",
        "charging_dock",
        "zone",
        "tariff",
        "vehicle",
        "route_cache",
        "user_account",
        "model_run",
        "wallet",
        "wallet_txn",
        "reservation",
        "payment_order",
        "otp_code",
        "telemetry",
        "vehicle_status_history",
        "maintenance_period",
        "auth_token",
        "notification",
        "trip",
        "complaint",
        "unlock_plan",
        "trip_photo",
        "helmet_check",
        "hist_renter",
        "hist_vehicle",
        "hist_trip",
        "hist_driving_event",
        "hist_damage_report",
        "hist_maintenance",
        "vehicle_command",
        "failure_risk",
        "demand_forecast",
        "behavior_cluster",
        "cluster_member",
        "alert",
        "damage_report",
        "damage_report_change",
        "driving_event",
    }
    assert asyncio.run(diff()) == []
