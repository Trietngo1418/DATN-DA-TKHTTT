"""Luồng SSE duy nhất `GET /api/v1/stream` (AD-19) và hub phân phát sự kiện của bus.

Module khác không gọi hub trực tiếp: phát `core.events.emit(session, Event(...))` trong giao
dịch, hub nhận sau commit, lọc theo vai trò rồi đẩy vào hàng đợi của từng kết nối.

Lọc (AD-16, AD-19):
- `renter` chỉ nhận sự kiện có `renter_id` bằng chính mình.
- `operator`, `admin` nhận sự kiện có `staff=True`.
- `Event.views[vai trò]` thay `data` cho vai trò đó (None là ẩn). Payload gửi `operator` mà
  có trường Cước, tiền hoàn hay doanh thu thì bị chặn và ghi log lỗi.

Xác thực là tham số của router, để story 2.1 gắn `current_user` mà không sửa file này:

    # main.py, khi đã có core/security (story 2.1):
    async def stream_principal(user: CurrentUser) -> StreamPrincipal:
        return StreamPrincipal(user_id=user.id, role=user.role)

    app.include_router(build_stream_router(principal=stream_principal), prefix="/api/v1")

Trước đó, mặc định là `dev_token_principal`: token thử `<role>.<uuid>.<hmac>` ký bằng
`STREAM_DEV_KEY` trong `.env`, gửi qua `Authorization: Bearer` hoặc `?access_token=` (EventSource
không đặt được header). Không đặt khóa thì mọi token thử bị từ chối. In token:
`uv run python -m app.cli stream-token --role admin`.
"""

import asyncio
import hashlib
import hmac
import logging
import uuid
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Annotated, Any, Literal, get_args

from fastapi import APIRouter, Depends, Request
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel

from app.core import clock, events
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.sse_events import StreamConnected

log = logging.getLogger("app.sse")

Role = Literal["renter", "operator", "admin"]
ROLES: tuple[str, ...] = get_args(Role)
QUEUE_SIZE = 256
# Trường mang tiền chỉ Quản trị viên được thấy (AD-16).
_MONEY_WORDS = ("fare", "refund", "revenue")
_MIN_DEV_KEY = 32


@dataclass(frozen=True, slots=True)
class StreamPrincipal:
    """Người đang mở luồng. `role` là giá trị chuỗi (StrEnum vai trò của story 2.1 dùng được)."""

    user_id: uuid.UUID
    role: str


def carries_money(payload: BaseModel) -> bool:
    return any(word in name for name in type(payload).model_fields for word in _MONEY_WORDS)


def payload_for(event: events.Event, who: StreamPrincipal) -> BaseModel | None:
    """Payload mà `who` được nhận, hoặc None nếu không gửi."""
    if who.role == "renter":
        if event.renter_id is None or event.renter_id != who.user_id:
            return None
    elif who.role in ("operator", "admin"):
        if not event.staff:
            return None
    else:
        return None
    data = event.views.get(who.role, event.data)
    if data is not None and who.role == "operator" and carries_money(data):
        log.error("sse payload with money blocked for operator", extra={"event": event.name})
        return None
    return data


@dataclass(eq=False, slots=True)
class Connection:
    principal: StreamPrincipal
    id: uuid.UUID = field(default_factory=uuid.uuid4)
    queue: asyncio.Queue[ServerSentEvent | None] = field(
        default_factory=lambda: asyncio.Queue(QUEUE_SIZE)
    )


class SseHub:
    """Giữ các kết nối đang mở; nhận mọi sự kiện của bus khi đã `start()`."""

    def __init__(self) -> None:
        self._conns: set[Connection] = set()
        self._unsubscribe: Callable[[], None] | None = None

    @property
    def connections(self) -> int:
        return len(self._conns)

    def start(self) -> None:
        if self._unsubscribe is None:
            self._unsubscribe = events.subscribe("*", self.deliver)

    def close(self) -> None:
        """Tắt hub: ngừng nhận sự kiện, kết thúc mọi luồng đang mở."""
        if self._unsubscribe is not None:
            self._unsubscribe()
            self._unsubscribe = None
        for conn in list(self._conns):
            self._end(conn)

    def connect(self, who: StreamPrincipal) -> Connection:
        conn = Connection(who)
        self._conns.add(conn)
        return conn

    def disconnect(self, conn: Connection) -> None:
        self._conns.discard(conn)

    def deliver(self, event: events.Event) -> None:
        if not event.to_sse:
            return
        for conn in list(self._conns):
            data = payload_for(event, conn.principal)
            if data is None:
                continue
            try:
                conn.queue.put_nowait(ServerSentEvent(event=event.name, data=data))
            except asyncio.QueueFull:
                # Client đọc quá chậm: đóng luồng, client nối lại và tải lại dữ liệu.
                log.warning("sse queue full, closing stream", extra={"event": event.name})
                self._end(conn)

    def _end(self, conn: Connection) -> None:
        self._conns.discard(conn)
        while not conn.queue.empty():
            conn.queue.get_nowait()
        conn.queue.put_nowait(None)


hub = SseHub()


# --- Token thử (tạm, tới khi story 2.1 gắn current_user) ------------------------------------


def _dev_key() -> bytes | None:
    key = get_settings().stream_dev_key or ""
    return key.encode() if len(key) >= _MIN_DEV_KEY else None


def _sign(key: bytes, body: str) -> str:
    return hmac.new(key, body.encode(), hashlib.sha256).hexdigest()


def sign_dev_token(user_id: uuid.UUID, role: str) -> str:
    key = _dev_key()
    if key is None:
        raise RuntimeError(f"STREAM_DEV_KEY phải dài ít nhất {_MIN_DEV_KEY} ký tự")
    if role not in ROLES:
        raise ValueError(f"Vai trò không hợp lệ: {role!r}")
    body = f"{role}.{user_id}"
    return f"{body}.{_sign(key, body)}"


def _unauthenticated() -> AppError:
    return AppError(
        "UNAUTHENTICATED",
        "missing or invalid token",
        status_code=401,
        headers={"WWW-Authenticate": "Bearer"},
    )


def _token_from(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    scheme, _, value = auth.partition(" ")
    if scheme.lower() == "bearer" and value.strip():
        return value.strip()
    return request.query_params.get("access_token") or None


async def dev_token_principal(request: Request) -> StreamPrincipal:
    token = _token_from(request)
    key = _dev_key()
    if token is None or key is None:
        raise _unauthenticated()
    role, _, rest = token.partition(".")
    user, _, sig = rest.rpartition(".")
    if role not in ROLES or not hmac.compare_digest(sig, _sign(key, f"{role}.{user}")):
        raise _unauthenticated()
    try:
        return StreamPrincipal(user_id=uuid.UUID(user), role=role)
    except ValueError as e:
        raise _unauthenticated() from e


# --- Router ----------------------------------------------------------------------------------


def build_stream_router(
    principal: Callable[..., Any] = dev_token_principal,
) -> APIRouter:
    """Router của `GET /stream`. `principal` là dependency trả `StreamPrincipal` hoặc ném 401."""
    router = APIRouter(tags=["stream"])

    @router.get(
        "/stream",
        response_class=EventSourceResponse,
        summary="Luồng sự kiện đẩy (SSE) của phiên đăng nhập",
        description=(
            "Mở đúng một luồng mỗi phiên. Mỗi sự kiện có `event` là tên trong `SseEventName`, "
            "`data` là JSON theo `SseEventMap`. Sự kiện đầu luôn là `stream.connected`."
        ),
    )
    async def stream(
        who: Annotated[StreamPrincipal, Depends(principal)],
    ) -> AsyncIterator[ServerSentEvent]:
        conn = hub.connect(who)
        try:
            yield ServerSentEvent(
                event="stream.connected", data=StreamConnected(id=conn.id, at=clock.now())
            )
            while (item := await conn.queue.get()) is not None:
                yield item
        finally:
            hub.disconnect(conn)

    return router
