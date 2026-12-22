"""Sự kiện của fleet qua bus `core.events` (AD-3), và việc làm sau commit cho MQTT.

Mọi sự kiện fleet phát từ đây (`emit`), chỉ sau commit. Sự kiện tới SSE khai schema ở
`core/sse_events.py`:
- `fleet.telemetry_received` (`VehicleTelemetry`, nhân viên);
- `fleet.vehicle_status_changed` (`VehicleStatusChanged`, nhân viên);
- `fleet.command_succeeded`, `fleet.command_failed` (`VehicleCommandResult`, nhân viên; Người thuê
  nhận lệnh mở, đóng Chuyến của mình qua `renter_id`).
Sự kiện chỉ cho handler nội bộ: `fleet.catalog_changed` (`CatalogChanged`; Trình giả lập nhận lại
danh sách Xe), `fleet.vehicle_placed` (`VehiclePlaced`; Xe ảo đứng sang chỗ mới).

`after_commit` chạy một hàm sau khi giao dịch gốc commit, ví dụ publish `cmd` sau khi dòng
`vehicle_command` đã lưu (AD-8). Nhả hay lùi savepoint (`begin_nested`) không tính.
"""

import logging
from collections.abc import Callable
from datetime import datetime

from pydantic import BaseModel
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session, SessionTransaction

from app.core import events as bus
from app.core.enums import CommandPurpose

log = logging.getLogger(__name__)

Event = bus.Event
_PENDING = "fleet_after_commit"
# Lệnh của Người thuê: kết quả cũng gửi riêng cho người yêu cầu qua SSE.
RENTER_PURPOSES = frozenset({CommandPurpose.TRIP_START.value, CommandPurpose.TRIP_END.value})


class CatalogChanged(BaseModel):
    """Danh mục Xe đổi (thêm, sửa, xóa Xe). Chỉ cho handler nội bộ."""

    at: datetime


class VehiclePlaced(BaseModel):
    """Nhân viên vừa ghi vị trí mới cho một Xe giả lập. Chỉ cho handler nội bộ."""

    code: str
    device_code: str
    lon: float
    lat: float


def emit(session: AsyncSession, ev: bus.Event) -> None:
    """Phát sự kiện sau khi giao dịch đang mở của phiên commit; rollback thì bỏ."""
    bus.emit(session, ev)


def subscribe(pattern: str, handler: bus.Handler) -> Callable[[], None]:
    """Nhận sự kiện fleet (`fleet.*` hoặc tên đúng). Trả hàm hủy đăng ký."""
    return bus.subscribe(pattern, handler)


def after_commit(session: AsyncSession, fn: Callable[[], None]) -> None:
    """Chạy `fn` sau khi giao dịch đang mở của phiên commit; rollback thì bỏ."""
    sync = session.sync_session
    if not event.contains(sync, "after_commit", _run_pending):
        event.listen(sync, "after_commit", _run_pending)
        # Không dùng `after_rollback`: nó cũng chạy khi lùi một savepoint (`begin_nested`), làm
        # mất việc của phần giao dịch ngoài vẫn sẽ commit.
        event.listen(sync, "after_transaction_end", _drop_pending)
    sync.info.setdefault(_PENDING, []).append(fn)


def _run_pending(sync: Session) -> None:
    # `after_commit` cũng chạy khi nhả một savepoint: chỉ chạy việc khi giao dịch gốc commit.
    if sync.in_nested_transaction():
        return
    pending = sync.info.pop(_PENDING, [])
    for fn in pending:
        try:
            fn()
        except Exception:
            log.exception("after-commit hook failed")


def _drop_pending(sync: Session, transaction: SessionTransaction) -> None:
    # Giao dịch gốc kết thúc mà chưa commit (rollback, đóng phiên): bỏ việc đang chờ.
    if transaction.parent is None:
        sync.info.pop(_PENDING, None)
