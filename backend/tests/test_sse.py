"""Luồng SSE `GET /api/v1/stream`: lọc theo vai trò, token thử, đẩy sự kiện tới client (AD-19)."""

import asyncio
import json
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core import events, sse, sse_events
from app.core.config import get_settings
from app.core.events import Event
from app.core.sse import Connection, SseHub, StreamPrincipal, payload_for, sign_dev_token
from app.core.sse_events import SsePayload
from app.main import create_app

AT = datetime(2026, 1, 1, tzinfo=UTC)
RENTER = StreamPrincipal(uuid.uuid4(), "renter")
OTHER = StreamPrincipal(uuid.uuid4(), "renter")
OPERATOR = StreamPrincipal(uuid.uuid4(), "operator")
ADMIN = StreamPrincipal(uuid.uuid4(), "admin")
KEY = "k" * 40


class TripEnded(SsePayload):
    vehicle_id: uuid.UUID


class TripEndedAdmin(TripEnded):
    fare: int


@pytest.fixture(autouse=True)
def _events(monkeypatch) -> None:
    monkeypatch.setitem(sse_events.SSE_EVENTS, "trips.trip_ended", TripEnded)


@pytest.fixture
def dev_key(monkeypatch) -> Iterator[str]:
    monkeypatch.setenv("STREAM_DEV_KEY", KEY)
    get_settings.cache_clear()
    yield KEY
    get_settings.cache_clear()


def _trip(**kw) -> Event:
    vid = uuid.uuid4()
    full = TripEndedAdmin(id=uuid.uuid4(), at=AT, vehicle_id=vid, fare=3500)
    return Event("trips.trip_ended", full, **kw)


# --- Lọc theo vai trò ------------------------------------------------------------------------


def test_nguoi_thue_chi_nhan_su_kien_cua_minh() -> None:
    ev = _trip(renter_id=RENTER.user_id)
    assert payload_for(ev, RENTER) is ev.data
    assert payload_for(ev, OTHER) is None
    # staff=False: nhân viên không nhận.
    assert payload_for(ev, ADMIN) is None
    assert payload_for(ev, StreamPrincipal(RENTER.user_id, "guest")) is None


def test_views_doi_schema_theo_vai_tro_va_chan_tien_cho_operator(caplog) -> None:
    staff_view = TripEnded(id=uuid.uuid4(), at=AT, vehicle_id=uuid.uuid4())
    ev = _trip(staff=True, views={"operator": staff_view})
    assert payload_for(ev, ADMIN) is ev.data
    assert payload_for(ev, OPERATOR) is staff_view
    assert payload_for(ev, RENTER) is None
    # Quên tách view: payload có Cước không bao giờ tới operator.
    assert payload_for(_trip(staff=True), OPERATOR) is None
    assert "money blocked" in caplog.text
    # None trong views là ẩn với vai trò đó.
    assert payload_for(_trip(staff=True, views={"admin": None}), ADMIN) is None


def test_carries_money() -> None:
    class Refund(BaseModel):
        refund_amount: int

    assert sse.carries_money(Refund(refund_amount=1))
    assert not sse.carries_money(TripEnded(id=uuid.uuid4(), at=AT, vehicle_id=uuid.uuid4()))


def test_hub_xep_hang_va_dong_luong_khi_day() -> None:
    async def main() -> None:
        hub = SseHub()
        conn = hub.connect(RENTER)
        hub.deliver(_trip(renter_id=RENTER.user_id))
        hub.deliver(_trip(renter_id=OTHER.user_id))
        item = conn.queue.get_nowait()
        assert item is not None and item.event == "trips.trip_ended"
        assert conn.queue.empty()
        for _ in range(sse.QUEUE_SIZE + 1):
            hub.deliver(_trip(renter_id=RENTER.user_id))
        assert hub.connections == 0
        assert conn.queue.get_nowait() is None

    asyncio.run(main())


def test_hub_start_close_nhan_su_kien_cua_bus() -> None:
    async def main() -> None:
        hub = SseHub()
        hub.start()
        hub.start()
        conn: Connection = hub.connect(ADMIN)
        events.publish(_trip(staff=True))
        assert conn.queue.qsize() == 1
        hub.close()
        events.publish(_trip(staff=True))
        assert conn.queue.get_nowait() is None
        assert hub.connections == 0

    asyncio.run(main())


# --- Token thử -------------------------------------------------------------------------------


def test_token_thu(dev_key) -> None:
    token = sign_dev_token(ADMIN.user_id, "admin")
    assert token.startswith(f"admin.{ADMIN.user_id}.")
    with pytest.raises(ValueError):
        sign_dev_token(ADMIN.user_id, "root")


def test_khong_dat_khoa_thi_khong_ky_duoc(monkeypatch) -> None:
    monkeypatch.setenv("STREAM_DEV_KEY", "ngan")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError, match="STREAM_DEV_KEY"):
            sign_dev_token(ADMIN.user_id, "admin")
    finally:
        get_settings.cache_clear()


@pytest.mark.parametrize(
    "headers",
    [
        {},
        {"Authorization": "Bearer khong-hop-le"},
        {"Authorization": "Basic abc"},
    ],
)
def test_khong_token_hoac_token_sai_thi_401(dev_key, headers) -> None:
    with TestClient(create_app()) as client:
        res = client.get("/api/v1/stream", headers=headers)
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHENTICATED"
    assert res.headers["www-authenticate"] == "Bearer"


def test_token_sai_chu_ky_hoac_doi_vai_tro_thi_401(dev_key) -> None:
    token = sign_dev_token(RENTER.user_id, "renter")
    forged = "admin" + token[len("renter") :]
    with TestClient(create_app()) as client:
        for bad in (forged, token[:-1] + "0", f"renter.khong-phai-uuid.{token[-64:]}"):
            assert client.get("/api/v1/stream", params={"access_token": bad}).status_code == 401


# --- Luồng thật qua ASGI ---------------------------------------------------------------------


class _Stream:
    """Gọi app ASGI trực tiếp để đọc luồng vô hạn (TestClient đợi phản hồi xong mới trả)."""

    def __init__(self, app, path: str, headers: dict[str, str]) -> None:
        self.app, self.path, self.headers = app, path, headers
        self.status: int | None = None
        self.response_headers: dict[str, str] = {}
        self._buf = ""
        self._chunks: asyncio.Queue[str] = asyncio.Queue()
        self._gone = asyncio.Event()
        self._sent = False

    async def __aenter__(self) -> "_Stream":
        path, _, query = self.path.partition("?")
        scope = {
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.3"},
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": path,
            "raw_path": path.encode(),
            "query_string": query.encode(),
            "root_path": "",
            "headers": [(k.lower().encode(), v.encode()) for k, v in self.headers.items()],
            "client": ("127.0.0.1", 50000),
            "server": ("test", 80),
            "state": {},
        }
        self._task = asyncio.create_task(self.app(scope, self._receive, self._send))
        return self

    async def __aexit__(self, *_: object) -> None:
        self._gone.set()
        await asyncio.wait_for(self._task, 5)

    async def _receive(self) -> dict:
        if not self._sent:
            self._sent = True
            return {"type": "http.request", "body": b"", "more_body": False}
        await self._gone.wait()
        return {"type": "http.disconnect"}

    async def _send(self, message: dict) -> None:
        if message["type"] == "http.response.start":
            self.status = message["status"]
            self.response_headers = {k.decode(): v.decode() for k, v in message["headers"]}
        elif message["type"] == "http.response.body":
            await self._chunks.put(message.get("body", b"").decode())

    async def next_event(self) -> tuple[str, dict]:
        while "\n\n" not in self._buf:
            self._buf += await asyncio.wait_for(self._chunks.get(), 5)
        block, self._buf = self._buf.split("\n\n", 1)
        fields = dict(line.split(": ", 1) for line in block.splitlines() if ": " in line)
        if "event" not in fields:  # dòng ping ": ping"
            return await self.next_event()
        return fields["event"], json.loads(fields["data"])


def test_client_nhan_su_kien_dung_schema_theo_vai_tro(dev_key) -> None:
    app = create_app()
    renter_token = sign_dev_token(RENTER.user_id, "renter")
    operator_token = sign_dev_token(OPERATOR.user_id, "operator")

    async def main() -> None:
        async with app.router.lifespan_context(app):
            async with (
                _Stream(app, "/api/v1/stream", {"Authorization": f"Bearer {renter_token}"}) as a,
                _Stream(app, f"/api/v1/stream?access_token={operator_token}", {}) as b,
            ):
                name, data = await a.next_event()
                assert name == "stream.connected"
                sse_events.StreamConnected.model_validate(data)
                assert (await b.next_event())[0] == "stream.connected"
                assert a.status == 200
                assert a.response_headers["content-type"].startswith("text/event-stream")
                assert a.response_headers["x-accel-buffering"] == "no"
                assert sse.hub.connections == 2

                staff_view = TripEnded(id=uuid.uuid4(), at=AT, vehicle_id=uuid.uuid4())
                ev = _trip(renter_id=RENTER.user_id, staff=True, views={"operator": staff_view})
                events.publish(ev)

                name, data = await a.next_event()
                assert name == "trips.trip_ended"
                assert TripEndedAdmin.model_validate(data) == ev.data
                name, data = await b.next_event()
                assert name == "trips.trip_ended"
                assert "fare" not in data
                assert TripEnded.model_validate(data) == staff_view
            await asyncio.sleep(0.05)
            assert sse.hub.connections == 0

    asyncio.run(main())
