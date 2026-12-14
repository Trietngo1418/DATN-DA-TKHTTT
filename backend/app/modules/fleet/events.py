"""Điểm phát sự kiện và việc làm sau commit của fleet, gom một chỗ (AD-3).

`emit` chỉ phát khi giao dịch của phiên commit; rollback thì bỏ. `after_commit` dùng cho việc
phải chờ dữ liệu đã lưu, ví dụ publish Lệnh xe sau khi dòng `vehicle_command` đã commit (AD-8).

TODO(gộp story 1.5): thay thân `emit` bằng bus `core.events` (phát sau commit, đẩy SSE) và khai
báo schema SSE trong `core/sse_events.py` cho các sự kiện dưới đây. Mọi nơi trong fleet chỉ gọi
`emit`, nên chỉ cần sửa tệp này. Bus mới cũng phải bỏ qua savepoint (`begin_nested`, Lệnh xe
dùng): `after_commit` và `after_rollback` của SQLAlchemy chạy cả khi nhả hay lùi savepoint.
Danh sách sự kiện fleet phát:
- `fleet.telemetry_received`: `{id (vehicle_id), code, at, lat, lon, speed_kmh, lock,
  battery_pct}`
- `fleet.vehicle_status_changed`: `{id (vehicle_id), code, status, prev_status, at}`
- `fleet.command_succeeded`, `fleet.command_failed`: `{id (command_id), vehicle_id, code, kind,
  purpose, status, at}`
- `fleet.catalog_changed`: `{at}` (danh sách Xe đổi; Trình giả lập nhận lại danh sách)
"""

import logging
from collections.abc import Callable
from typing import Any

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, SessionTransaction

log = logging.getLogger(__name__)

Listener = Callable[[str, dict[str, Any]], None]

_PENDING = "fleet_after_commit"
_listeners: list[Listener] = []


def subscribe(fn: Listener) -> None:
    """Đăng ký nhận mọi sự kiện fleet sau commit (tạm thời, tới khi có `core.events`)."""
    if fn not in _listeners:
        _listeners.append(fn)


def unsubscribe(fn: Listener) -> None:
    if fn in _listeners:
        _listeners.remove(fn)


def after_commit(session: AsyncSession, fn: Callable[[], None]) -> None:
    """Chạy `fn` sau khi giao dịch đang mở của phiên commit; rollback thì bỏ."""
    sync = session.sync_session
    if not event.contains(sync, "after_commit", _run_pending):
        event.listen(sync, "after_commit", _run_pending)
        # Không dùng `after_rollback`: nó cũng chạy khi lùi một savepoint (`begin_nested`), làm
        # mất việc của phần giao dịch ngoài vẫn sẽ commit.
        event.listen(sync, "after_transaction_end", _drop_pending)
    sync.info.setdefault(_PENDING, []).append(fn)


def emit(session: AsyncSession, name: str, payload: dict[str, Any]) -> None:
    """Phát sự kiện `name` sau commit. Tên theo dạng `fleet.<việc_đã_xảy_ra>`."""
    after_commit(session, lambda: _dispatch(name, payload))


def _dispatch(name: str, payload: dict[str, Any]) -> None:
    log.debug("fleet event", extra={"event": name, "payload": payload})
    for fn in list(_listeners):
        try:
            fn(name, payload)
        except Exception:
            log.exception("fleet event listener failed", extra={"event": name})


def _run_pending(sync: Session) -> None:
    # `after_commit` cũng chạy khi nhả một savepoint (`begin_nested`): chỉ chạy việc khi giao
    # dịch gốc commit.
    if sync.in_nested_transaction():
        return
    pending = sync.info.pop(_PENDING, [])
    for fn in pending:
        try:
            fn()
        except Exception:
            log.exception("after-commit hook failed")


def _drop_pending(sync: Session, transaction: SessionTransaction) -> None:
    # Giao dịch gốc kết thúc mà chưa commit (rollback, đóng phiên): bỏ việc đang chờ. Sau commit
    # danh sách đã được `_run_pending` lấy hết.
    if transaction.parent is None:
        sync.info.pop(_PENDING, None)
