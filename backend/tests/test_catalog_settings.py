"""catalog.settings trên CSDL thật: mặc định, hồ sơ demo, ghi có nhật ký, cache, rollback."""

import asyncio
import uuid

import pytest
from sqlalchemy import select

from app.core import db
from app.core.audit import AuditLog
from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.catalog import settings
from app.modules.catalog.models import SystemSetting

ADMIN = uuid.UUID("00000000-0000-0000-0000-0000000000ad")


@pytest.fixture
def profile(monkeypatch):
    def use(name: str) -> None:
        monkeypatch.setenv("APP_PROFILE", name)
        get_settings.cache_clear()
        settings.clear_cache()

    yield use
    monkeypatch.delenv("APP_PROFILE", raising=False)
    get_settings.cache_clear()


async def _audit_rows(sm) -> list[AuditLog]:
    async with sm() as s:
        return list((await s.execute(select(AuditLog))).scalars())


def test_bang_trong_tra_mac_dinh_dung_kieu(run_db, profile) -> None:
    profile("dev")

    async def body(sm):
        async with sm() as s:
            return await settings.get(s, "reservation_hold_minutes"), await settings.get_all(s)

    value, everything = run_db(body)
    assert value == 10 and type(value) is int
    assert len(everything) == 12


def test_ho_so_demo_rut_ngan_moc_thoi_gian(run_db, profile) -> None:
    profile("demo")

    async def body(sm):
        async with sm() as s:
            return [
                await settings.get(s, k)
                for k in (
                    "login_lock_minutes",
                    "offline_parked_minutes",
                    "reservation_hold_minutes",
                )
            ]

    assert run_db(body) == [2, 2, 10]


def test_gia_tri_trong_bang_thang_mac_dinh_demo(run_db, profile) -> None:
    profile("demo")

    async def body(sm):
        async with sm() as s, s.begin():
            await settings.set(s, "login_lock_minutes", 30, actor=ADMIN)
        settings.clear_cache()
        async with sm() as s:
            return await settings.get(s, "login_lock_minutes")

    assert run_db(body) == 30


def test_ghi_hop_le_xoa_cache_va_ghi_nhat_ky_cu_moi(run_db, fake_clock) -> None:
    async def body(sm):
        async with sm() as s:
            before = await settings.get(s, "score_weight_hard_brake")  # nạp cache
        async with sm() as s, s.begin():
            await settings.set(s, "score_weight_hard_brake", 10, actor=ADMIN)
        async with sm() as s:
            after = await settings.get(s, "score_weight_hard_brake")
            row = await s.get(SystemSetting, "score_weight_hard_brake")
        return before, after, row, await _audit_rows(sm)

    before, after, row, logs = run_db(body)
    assert (before, after) == (8, 10)
    assert (row.value, row.updated_by, row.updated_at) == (10, ADMIN, fake_clock())
    assert len(logs) == 1
    log = logs[0]
    assert (log.action, log.entity, log.entity_id) == (
        "setting.updated",
        "system_setting",
        "score_weight_hard_brake",
    )
    assert (log.old_value, log.new_value, log.actor_id) == (8, 10, ADMIN)


def test_ghi_lan_hai_ghi_nhat_ky_tu_gia_tri_trong_bang(run_db) -> None:
    async def body(sm):
        for v in (10, 12):
            async with sm() as s, s.begin():
                await settings.set(s, "score_weight_fall", v, actor=ADMIN)
        return [(r.old_value, r.new_value) for r in await _audit_rows(sm)]

    assert sorted(run_db(body)) == [(10, 12), (20, 10)]


@pytest.mark.parametrize(
    ("key", "value", "code"),
    [
        ("score_weight_hard_brake", -1, "SETTING_OUT_OF_RANGE"),
        ("reservation_hold_minutes", "10", "SETTING_INVALID_TYPE"),
        ("reservation_hold_minutes", True, "SETTING_INVALID_TYPE"),
        ("abc", 1, "SETTING_UNKNOWN"),
    ],
)
def test_ghi_sai_tra_422_va_khong_ghi_gi(run_db, key, value, code) -> None:
    async def body(sm):
        with pytest.raises(AppError) as info:
            async with sm() as s, s.begin():
                await settings.set(s, key, value, actor=ADMIN)
        async with sm() as s:
            stored = (await s.execute(select(SystemSetting))).scalars().all()
        return info.value, stored, await _audit_rows(sm)

    err, stored, logs = run_db(body)
    assert (err.status_code, err.code) == (422, code)
    assert stored == [] and logs == []


def test_rollback_giu_gia_tri_cu_va_cache_khong_giu_gia_tri_chua_commit(run_db) -> None:
    async def body(sm):
        with pytest.raises(RuntimeError):
            async with sm() as s, s.begin():
                await settings.set(s, "reservation_hold_minutes", 2, actor=ADMIN)
                # Đọc trong chính giao dịch thấy giá trị mới và nạp nó vào cache...
                assert await settings.get(s, "reservation_hold_minutes") == 2
                raise RuntimeError("hỏng sau khi ghi")
        # ...nhưng rollback xóa cache, nên đọc lại ra giá trị đã commit.
        async with sm() as s:
            value = await settings.get(s, "reservation_hold_minutes")
        return value, await _audit_rows(sm)

    value, logs = run_db(body)
    assert value == 10
    assert logs == []


def test_doc_khoa_la_nem_keyerror(run_db) -> None:
    async def body(sm):
        async with sm() as s:
            with pytest.raises(KeyError):
                await settings.get(s, "abc")

    run_db(body)


def test_engine_cache_qua_nhieu_event_loop_can_dispose(migrated_db, monkeypatch) -> None:
    """Mục deferred E15: engine cache của core.db dùng qua hai lần asyncio.run."""
    monkeypatch.setenv("DATABASE_URL", migrated_db.render_as_string(hide_password=False))
    get_settings.cache_clear()
    db.get_engine.cache_clear()
    db.get_sessionmaker.cache_clear()

    async def one_query() -> int:
        async with db.get_sessionmaker()() as s:
            return await settings.get(s, "otp_ttl_minutes")

    async def query_then_dispose() -> int:
        try:
            return await one_query()
        finally:
            await db.dispose_engine()

    try:
        settings.clear_cache()
        assert asyncio.run(query_then_dispose()) == 10
        settings.clear_cache()
        assert asyncio.run(query_then_dispose()) == 10
    finally:
        settings.clear_cache()
        db.get_engine.cache_clear()
        db.get_sessionmaker.cache_clear()
        monkeypatch.delenv("DATABASE_URL")
        get_settings.cache_clear()


def test_doc_dong_thoi_truoc_commit_khong_giu_gia_tri_cu(run_db) -> None:
    """Phiên B nạp giá trị cũ vào cache khi A chưa commit; A commit thì cache phải xóa."""

    async def body(sm):
        async with sm() as a:
            async with a.begin():
                await settings.set(a, "score_weight_hard_brake", 10, actor=ADMIN)
                # A đang ghi dở: đọc thẳng CSDL, thấy giá trị mới, không nạp cache chung.
                assert await settings.get(a, "score_weight_hard_brake") == 10
                async with sm() as b:
                    assert await settings.get(b, "score_weight_hard_brake") == 8  # B nạp cache
            async with sm() as c:
                return await settings.get(c, "score_weight_hard_brake")

    assert run_db(body) == 10


def test_nguoi_doc_dang_cho_khong_ghi_de_gia_tri_cu_vao_cache(run_db, monkeypatch) -> None:
    """Cache bị xóa trong lúc người đọc đang chờ CSDL thì kết quả của họ không vào cache."""
    real = settings.repo.get_setting_row

    async def slow_read(session, key, **kw):
        row = await real(session, key, **kw)
        settings.clear_cache()  # giả lập một lần ghi commit xen giữa
        return row

    async def body(sm):
        monkeypatch.setattr(settings.repo, "get_setting_row", slow_read)
        async with sm() as s:
            await settings.get(s, "otp_ttl_minutes")
        monkeypatch.setattr(settings.repo, "get_setting_row", real)
        return dict(settings._cache)

    assert run_db(body) == {}


def test_hai_lan_ghi_dau_cung_luc_duoc_xep_hang(run_db) -> None:
    """Chưa có dòng nào để FOR UPDATE; khóa advisory xếp hai lần ghi đầu nối tiếp nhau."""

    async def body(sm):
        a_locked = asyncio.Event()
        release_a = asyncio.Event()

        async def writer_a():
            async with sm() as s, s.begin():
                await settings.set(s, "score_weight_fall", 10, actor=ADMIN)
                a_locked.set()
                await release_a.wait()

        async def writer_b():
            await a_locked.wait()
            async with sm() as s, s.begin():
                await settings.set(s, "score_weight_fall", 12, actor=ADMIN)

        task_a = asyncio.create_task(writer_a())
        task_b = asyncio.create_task(writer_b())
        await a_locked.wait()
        await asyncio.sleep(0.3)  # B đã chạy tới khóa và đang chờ
        assert not task_b.done()
        release_a.set()
        await asyncio.gather(task_a, task_b)
        async with sm() as s:
            value = (await s.get(SystemSetting, "score_weight_fall")).value
        return value, sorted((r.old_value, r.new_value) for r in await _audit_rows(sm))

    value, logs = run_db(body)
    assert value == 12
    assert logs == [(10, 12), (20, 10)]


def test_rollback_savepoint_xoa_cache(run_db) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            with pytest.raises(RuntimeError):
                async with s.begin_nested():
                    await settings.set(s, "otp_ttl_minutes", 5, actor=ADMIN)
                    raise RuntimeError("hỏng trong savepoint")
            inside = await settings.get(s, "otp_ttl_minutes")
        async with sm() as s:
            return inside, await settings.get(s, "otp_ttl_minutes"), await _audit_rows(sm)

    inside, after, logs = run_db(body)
    assert (inside, after, logs) == (10, 10, [])


def test_luu_lai_dung_gia_tri_cu_khong_ghi_nhat_ky(run_db) -> None:
    async def body(sm):
        for _ in range(2):
            async with sm() as s, s.begin():
                await settings.set(s, "otp_ttl_minutes", 5, actor=ADMIN)
        return await _audit_rows(sm)

    assert len(run_db(body)) == 1
