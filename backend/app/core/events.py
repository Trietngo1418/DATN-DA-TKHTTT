"""Bus sự kiện trong bộ nhớ, chỉ phát sau commit (AD-3). Dùng cho việc phụ: SSE, thông báo,
tính lại số liệu. Việc dính tiền và trạng thái Xe gọi đồng bộ trong giao dịch, không qua bus.

Phát trong service, cùng giao dịch với thay đổi:

    async with session.begin():
        ...
        events.emit(session, Event(
            "trips.trip_ended",
            TripEndedAdmin(id=trip.id, at=clock.now(), fare=fare),
            renter_id=trip.renter_id,      # Người thuê này nhận qua SSE; None là không ai
            staff=True,                    # operator và admin nhận qua SSE
            views={"operator": TripEnded(id=trip.id, at=...)},   # bỏ Cước cho operator
        ))

Rollback thì sự kiện bị bỏ; commit thì mỗi handler nhận đúng một lần, ngay sau commit.
`publish(event)` phát ngay, cho chỗ không có giao dịch (bản tin MQTT chỉ cập nhật bộ nhớ).

Nhận sự kiện:

    unsubscribe = events.subscribe("trips.trip_ended", on_trip_ended)  # hoặc "trips.*", "*"

Handler sync chạy ngay; handler async chạy thành task trên event loop. Lỗi của handler chỉ ghi
log, không làm hỏng giao dịch đã commit. Mất sự kiện khi tiến trình chết là chấp nhận được:
giao diện tải lại khi nối lại SSE. Chỉ gọi từ thread của event loop (AD-1: một tiến trình).

Sự kiện có `renter_id` hoặc `staff` sẽ đi tới SSE: tên phải khai ở `core/sse_events.py` và
`data`, `views` phải là schema đã khai. Sự kiện chỉ cho handler nội bộ thì để cả hai trống.
Sự kiện phát trong savepoint (`begin_nested`) đã rollback vẫn phát nếu giao dịch ngoài commit.
"""

import asyncio
import inspect
import logging
import uuid
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel
from sqlalchemy import event as sa_event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, SessionTransaction

from app.core.sse_events import EVENT_NAME_RE, SSE_EVENTS

log = logging.getLogger("app.events")

Handler = Callable[["Event"], None | Awaitable[None]]

_PENDING_KEY = "app.events.pending"
_handlers: list[tuple[str, Handler]] = []
_tasks: set[asyncio.Task[None]] = set()


@dataclass(frozen=True, slots=True)
class Event:
    name: str
    data: BaseModel
    renter_id: uuid.UUID | None = None
    staff: bool = False
    # Vai trò → schema riêng cho vai trò đó; giá trị None là ẩn sự kiện với vai trò đó.
    views: Mapping[str, BaseModel | None] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if not EVENT_NAME_RE.fullmatch(self.name):
            raise ValueError(f"Tên sự kiện phải dạng <mô-đun>.<việc_đã_xảy_ra>: {self.name!r}")
        if not isinstance(self.data, BaseModel):
            raise TypeError("Event.data phải là model Pydantic")
        if self.renter_id is None and not self.staff:
            return
        schema = SSE_EVENTS.get(self.name)
        if schema is None:
            raise ValueError(f"Sự kiện SSE {self.name!r} chưa khai ở core/sse_events.py")
        for payload in (self.data, *self.views.values()):
            if payload is not None and not isinstance(payload, schema):
                raise TypeError(f"{self.name}: payload phải là {schema.__name__}")

    @property
    def to_sse(self) -> bool:
        return self.renter_id is not None or self.staff


def subscribe(pattern: str, handler: Handler) -> Callable[[], None]:
    """Nhận sự kiện theo tên đúng, tiền tố `mô-đun.*` hoặc `*`. Trả hàm hủy đăng ký."""
    entry = (pattern, handler)
    _handlers.append(entry)

    def unsubscribe() -> None:
        if entry in _handlers:
            _handlers.remove(entry)

    return unsubscribe


def _matches(pattern: str, name: str) -> bool:
    if pattern == "*":
        return True
    if pattern.endswith(".*"):
        return name.startswith(pattern[:-1])
    return pattern == name


def _log_task_error(task: asyncio.Task[None]) -> None:
    _tasks.discard(task)
    if not task.cancelled() and task.exception() is not None:
        log.error("event handler failed", exc_info=task.exception())


def publish(event: Event) -> None:
    """Phát ngay tới mọi handler khớp tên. Không ném lỗi của handler ra ngoài."""
    for pattern, handler in list(_handlers):
        if not _matches(pattern, event.name):
            continue
        try:
            result = handler(event)
            if inspect.isawaitable(result):
                try:
                    loop = asyncio.get_running_loop()
                except RuntimeError:
                    log.warning("async event handler skipped: no running loop")
                    _close(result)
                    continue
                task = loop.create_task(_await(result))
                _tasks.add(task)
                task.add_done_callback(_log_task_error)
        except Exception:
            log.exception("event handler failed", extra={"event": event.name})


async def _await(result: Awaitable[Any]) -> None:
    await result


def _close(result: Awaitable[Any]) -> None:
    close = getattr(result, "close", None)
    if close is not None:
        close()


def emit(session: AsyncSession | Session, event: Event) -> None:
    """Xếp sự kiện chờ giao dịch đang mở của `session` commit."""
    sync = session.sync_session if isinstance(session, AsyncSession) else session
    if not sync.in_transaction():
        raise RuntimeError("events.emit cần một giao dịch đang mở (async with session.begin())")
    sync.info.setdefault(_PENDING_KEY, []).append(event)


@sa_event.listens_for(Session, "after_commit")
def _after_commit(session: Session) -> None:
    # SQLAlchemy cũng gọi `after_commit` khi nhả một savepoint (`begin_nested`): chưa phát, chờ
    # giao dịch gốc commit.
    if session.in_nested_transaction():
        return
    pending: list[Event] = session.info.pop(_PENDING_KEY, [])
    for ev in pending:
        publish(ev)


@sa_event.listens_for(Session, "after_transaction_end")
def _after_transaction_end(session: Session, transaction: SessionTransaction) -> None:
    # Sau commit danh sách đã được lấy đi; còn lại nghĩa là giao dịch gốc đã rollback.
    if transaction.parent is None:
        session.info.pop(_PENDING_KEY, None)
