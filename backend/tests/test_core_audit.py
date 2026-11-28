"""Nhật ký thao tác chỉ thêm trên CSDL thật (AD-17, NFR-10 phần lưu trữ)."""

import uuid

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError

from app.core import audit
from app.core.audit import AuditLog

ACTOR = uuid.UUID("00000000-0000-0000-0000-0000000000aa")


async def _count(sm) -> int:
    async with sm() as s:
        return (await s.execute(select(func.count()).select_from(AuditLog))).scalar_one()


def test_commit_thi_co_dung_mot_dong(run_db, fake_clock) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await audit.record(
                s, ACTOR, "tariff.updated", "tariff", uuid.uuid4(), {"a": 1}, {"a": 2}
            )
        async with sm() as s:
            return (await s.execute(select(AuditLog))).scalars().all()

    rows = run_db(body)
    assert len(rows) == 1
    row = rows[0]
    assert (row.actor_id, row.action, row.entity) == (ACTOR, "tariff.updated", "tariff")
    assert (row.old_value, row.new_value) == ({"a": 1}, {"a": 2})
    assert row.at == fake_clock()
    assert isinstance(row.id, uuid.UUID)


def test_rollback_thi_khong_co_dong_nao(run_db) -> None:
    async def body(sm):
        with pytest.raises(RuntimeError):
            async with sm() as s, s.begin():
                await audit.record(s, None, "x.y", "x", "1")
                raise RuntimeError("thao tác hỏng giữa chừng")
        return await _count(sm)

    assert run_db(body) == 0


def test_old_new_none_luu_null_actor_none_la_he_thong(run_db) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await audit.record(s, None, "x.y", "x", "1")
        async with sm() as s:
            return (
                await s.execute(text("SELECT actor_id, old_value, new_value FROM audit_log"))
            ).one()

    assert tuple(run_db(body)) == (None, None, None)


@pytest.mark.parametrize(
    "sql",
    [
        "UPDATE audit_log SET action = 'sua'",
        "DELETE FROM audit_log",
        "TRUNCATE audit_log",
    ],
)
def test_trigger_tu_choi_sua_xoa(run_db, sql: str) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await audit.record(s, ACTOR, "x.y", "x", "1")
        with pytest.raises(DBAPIError) as info:
            async with sm() as s, s.begin():
                await s.execute(text(sql))
        assert "audit_log is append-only" in str(info.value)
        return await _count(sm)

    assert run_db(body) == 1


def test_gia_tri_uuid_datetime_decimal_duoc_doi_sang_json(run_db, fake_clock) -> None:
    from decimal import Decimal

    ref = uuid.uuid4()

    async def body(sm):
        async with sm() as s, s.begin():
            await audit.record(
                s, ACTOR, "x.y", "x", ref, {"id": ref, "at": fake_clock()}, {"n": Decimal("1.5")}
            )
        async with sm() as s:
            return (await s.execute(select(AuditLog))).scalar_one()

    row = run_db(body)
    assert row.old_value == {"id": str(ref), "at": fake_clock().isoformat()}
    assert row.new_value == {"n": 1.5}
    assert row.entity_id == str(ref)
