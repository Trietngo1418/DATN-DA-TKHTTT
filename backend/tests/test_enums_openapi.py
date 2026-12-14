"""Bộ mã dùng chung (AD-33) có trong OpenAPI và khớp CHECK của CSDL; schema SSE xuất OpenAPI."""

import asyncio
import re
from enum import StrEnum

from dbutil import dsn
from sqlalchemy import CheckConstraint, Text

import app.core.audit  # noqa: F401  (nạp model vào Base.metadata)
import app.modules.catalog.models  # noqa: F401
import app.modules.fleet.models  # noqa: F401
from app.core import enums
from app.core.db import Base
from app.core.sse_events import SSE_EVENTS
from app.main import create_app


def test_moi_bo_ma_co_trong_components_schemas() -> None:
    schemas = create_app().openapi()["components"]["schemas"]
    found = enums.shared_enums()
    assert {e.__name__ for e in found} >= {
        "VehicleType",
        "VehicleStatus",
        "DamageCategory",
        "DamageSeverity",
        "ComplaintCategory",
        "AlertKind",
        "UnlockRefusal",
        "NotificationKind",
    }
    for e in found:
        assert schemas[e.__name__]["enum"] == [m.value for m in e], e.__name__


def test_schema_su_kien_sse_trong_openapi() -> None:
    spec = create_app().openapi()
    schemas = spec["components"]["schemas"]
    assert schemas["SseEventName"]["enum"] == sorted(SSE_EVENTS)
    assert schemas["SseEventMap"]["properties"]["stream.connected"] == {
        "$ref": "#/components/schemas/StreamConnected"
    }
    assert set(schemas["StreamConnected"]["required"]) == {"id", "at"}
    op = spec["paths"]["/api/v1/stream"]["get"]
    assert op["tags"] == ["stream"]
    item = op["responses"]["200"]["content"]["text/event-stream"]["itemSchema"]
    assert {v["properties"]["event"]["const"] for v in item["oneOf"]} == set(SSE_EVENTS)


def _enum_checks() -> list[tuple[str, str, type[StrEnum]]]:
    """(bảng, tên CHECK, enum) cho mọi CHECK dựng bằng `check_sql`."""
    out = []
    for table in Base.metadata.tables.values():
        for c in table.constraints:
            if not isinstance(c, CheckConstraint):
                continue
            sql = str(c.sqltext)
            for col in table.columns:
                for e in enums.shared_enums():
                    variants = (
                        enums.check_sql(col.name, e),
                        enums.check_sql(col.name, e, nullable=True),
                    )
                    if sql in variants:
                        assert isinstance(col.type, Text), f"{table.name}.{col.name}"
                        out.append((table.name, str(c.name), e))
    return out


def test_cot_csdl_la_text_va_check_dung_gia_tri_enum(migrated_db) -> None:
    import asyncpg

    checks = _enum_checks()
    assert len(checks) >= 7

    async def defs() -> dict[str, str]:
        conn = await asyncpg.connect(dsn(migrated_db))
        try:
            rows = await conn.fetch(
                "SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE contype = 'c'"
            )
            return {r[0]: r[1] for r in rows}
        finally:
            await conn.close()

    in_db = asyncio.run(defs())
    for table, name, e in checks:
        assert name in in_db, f"{table}: thiếu {name} trong CSDL"
        assert set(re.findall(r"'([^']*)'::text", in_db[name])) == {m.value for m in e}, name
