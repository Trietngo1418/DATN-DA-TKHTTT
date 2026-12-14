"""Bus sự kiện chỉ phát sau commit (AD-3), trên CSDL thật."""

import asyncio
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.core import audit, events
from app.core.audit import AuditLog
from app.core.events import Event
from app.core.sse_events import SsePayload, StreamConnected

AT = datetime(2026, 1, 1, tzinfo=UTC)


class Ping(SsePayload):
    pass


def _ev(name: str = "test.pinged", **kw) -> Event:
    return Event(name, Ping(id=uuid.uuid4(), at=AT), **kw)


@pytest.fixture
def got() -> Iterator[list[str]]:
    seen: list[str] = []
    off = events.subscribe("*", lambda e: seen.append(e.name))
    yield seen
    off()


def test_commit_phat_dung_mot_lan_sau_commit(run_db, got) -> None:
    visible: list[int] = []

    async def body(sm):
        async def count_rows(_: Event) -> None:
            # Handler async đọc bằng phiên khác: dòng đã commit thì phải thấy.
            async with sm() as other:
                n = await other.execute(select(func.count()).select_from(AuditLog))
                visible.append(n.scalar_one())

        off = events.subscribe("test.pinged", count_rows)
        try:
            async with sm() as s:
                async with s.begin():
                    await audit.record(s, None, "x.done", "x", uuid.uuid4())
                    events.emit(s, _ev())
                    assert got == []
                assert got == ["test.pinged"]
                # Giao dịch sau trên cùng phiên không phát lại.
                async with s.begin():
                    await audit.record(s, None, "x.done", "x", uuid.uuid4())
            await asyncio.sleep(0.05)
        finally:
            off()

    run_db(body)
    assert got == ["test.pinged"]
    assert visible == [1]


def test_rollback_khong_phat(run_db, got) -> None:
    async def body(sm):
        async with sm() as s:
            with pytest.raises(RuntimeError):
                async with s.begin():
                    await audit.record(s, None, "x.done", "x", uuid.uuid4())
                    events.emit(s, _ev())
                    raise RuntimeError("hủy")
            # Giao dịch sau commit được, sự kiện cũ đã bị bỏ.
            async with s.begin():
                events.emit(s, _ev("test.other_done"))

    run_db(body)
    assert got == ["test.other_done"]


def test_dong_phien_khong_commit_thi_bo_su_kien(run_db, got) -> None:
    async def body(sm):
        async with sm() as s:
            await s.begin()
            events.emit(s, _ev())
        # Đóng phiên khi giao dịch còn mở là rollback.

    run_db(body)
    assert got == []


def test_emit_ngoai_giao_dich_la_loi(run_db) -> None:
    async def body(sm):
        async with sm() as s:
            with pytest.raises(RuntimeError, match="giao dịch"):
                events.emit(s, _ev())

    run_db(body)


def test_handler_loi_khong_chan_handler_khac(got, caplog) -> None:
    def boom(_: Event) -> None:
        raise ValueError("hỏng")

    off = events.subscribe("*", boom)
    try:
        events.publish(_ev())
    finally:
        off()
    assert got == ["test.pinged"]
    assert "event handler failed" in caplog.text


def test_mau_ten_va_huy_dang_ky() -> None:
    seen: list[tuple[str, str]] = []
    offs = [
        events.subscribe(p, lambda e, p=p: seen.append((p, e.name)))
        for p in ("fleet.command_failed", "fleet.*", "*")
    ]
    events.publish(_ev("fleet.command_failed"))
    events.publish(_ev("trips.trip_ended"))
    offs[2]()
    events.publish(_ev("fleet.vehicle_moved"))
    for off in offs:
        off()
    events.publish(_ev("fleet.command_failed"))
    assert seen == [
        ("fleet.command_failed", "fleet.command_failed"),
        ("fleet.*", "fleet.command_failed"),
        ("*", "fleet.command_failed"),
        ("*", "trips.trip_ended"),
        ("fleet.*", "fleet.vehicle_moved"),
    ]


def test_handler_async_khong_co_loop_thi_bo_qua(caplog) -> None:
    calls: list[int] = []

    async def handler(_: Event) -> None:
        calls.append(1)

    off = events.subscribe("*", handler)
    try:
        events.publish(_ev())
    finally:
        off()
    assert calls == []
    assert "no running loop" in caplog.text


def test_handler_async_loi_chi_ghi_log(caplog) -> None:
    async def boom(_: Event) -> None:
        raise ValueError("hỏng")

    async def main() -> None:
        off = events.subscribe("*", boom)
        try:
            events.publish(_ev())
            await asyncio.sleep(0.01)
        finally:
            off()

    asyncio.run(main())
    assert "event handler failed" in caplog.text


def test_ten_va_payload_duoc_kiem() -> None:
    with pytest.raises(ValueError, match="mô-đun"):
        _ev("TripEnded")
    with pytest.raises(TypeError):
        Event("test.pinged", {"id": 1})  # type: ignore[arg-type]
    # Sự kiện đi tới SSE phải khai ở core/sse_events.py, đúng schema.
    with pytest.raises(ValueError, match="chưa khai"):
        _ev(staff=True)
    with pytest.raises(TypeError, match="StreamConnected"):
        Event("stream.connected", Ping(id=uuid.uuid4(), at=AT), staff=True)
    ok = Event("stream.connected", StreamConnected(id=uuid.uuid4(), at=AT), staff=True)
    assert ok.to_sse
    assert not _ev().to_sse
