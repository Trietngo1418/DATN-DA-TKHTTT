"""Sổ schema của sự kiện đẩy qua SSE (AD-19). Mọi sự kiện gửi tới trình duyệt khai báo ở đây.

Khai một sự kiện mới:

    @sse_event("fleet.command_succeeded")
    @sse_event("fleet.command_failed")      # nhiều tên dùng chung một schema được
    class VehicleCommandResult(SsePayload):
        vehicle_id: uuid.UUID

Tên theo `<mô-đun>.<việc_đã_xảy_ra>` (AD-3). Payload luôn có `id` (tài nguyên) và `at`.
Schema xuất vào OpenAPI (`components.schemas`), kèm `SseEventName` (enum tên) và
`SseEventMap` (tên → schema), nên frontend có kiểu sinh tự động qua `npm run gen:api`.

Schema chỉ dành cho Quản trị viên (Cước, tiền hoàn, doanh thu) tách lớp riêng, ví dụ
`TripEndedAdmin(TripEnded)`, và truyền qua `Event.views` (xem `core/events.py`).
"""

import re
import uuid
from collections.abc import Callable
from datetime import datetime
from typing import Any

from pydantic import BaseModel

from app.core.enums import (
    AlertKind,
    AlertSeverity,
    AlertSource,
    AlertStatus,
    CommandKind,
    CommandPurpose,
    CommandStatus,
    DamageCategory,
    DamageSeverity,
    DamageStatus,
    DrivingEventKind,
    LockState,
    NotificationKind,
    VehicleStatus,
)

EVENT_NAME_RE = re.compile(r"^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$")
STREAM_PATH = "/api/v1/stream"
_REF = "#/components/schemas/"


class SsePayload(BaseModel):
    """Gốc của `data` mọi sự kiện SSE."""

    id: uuid.UUID
    at: datetime


SSE_EVENTS: dict[str, type[SsePayload]] = {}


def sse_event[P: type[SsePayload]](name: str) -> Callable[[P], P]:
    """Đăng ký `name` → schema. Tên trùng là lỗi lập trình."""

    def register(cls: P) -> P:
        if not EVENT_NAME_RE.fullmatch(name):
            raise ValueError(f"Tên sự kiện phải dạng <mô-đun>.<việc_đã_xảy_ra>: {name!r}")
        if not issubclass(cls, SsePayload):
            raise TypeError(f"{cls.__name__} phải kế thừa SsePayload")
        if name in SSE_EVENTS:
            raise ValueError(f"Sự kiện {name!r} đã khai báo")
        SSE_EVENTS[name] = cls
        return cls

    return register


# --- Sự kiện ---------------------------------------------------------------------------------


@sse_event("stream.connected")
class StreamConnected(SsePayload):
    """Gửi ngay khi luồng mở. `id` là mã kết nối. Client nhận được thì tải lại dữ liệu đang xem."""


@sse_event("support.notification_created")
class NotificationCreated(SsePayload):
    """Thông báo mới cho đúng Người thuê nhận. `id` là mã thông báo, `unread` là số chưa đọc."""

    kind: NotificationKind
    unread: int


@sse_event("fleet.telemetry_received")
class VehicleTelemetry(SsePayload):
    """Bản tin mới của một Xe (nhân viên). `id` là mã Xe (uuid), `at` là lúc server nhận."""

    code: str
    status: VehicleStatus
    device_ts: datetime
    lat: float
    lon: float
    speed_kmh: float
    lock: LockState
    battery_pct: int | None
    events: list[DrivingEventKind]


@sse_event("fleet.vehicle_status_changed")
class VehicleStatusChanged(SsePayload):
    """Trạng thái xe đổi (nhân viên). `id` là mã Xe."""

    code: str
    status: VehicleStatus
    prev_status: VehicleStatus | None


@sse_event("fleet.command_succeeded")
@sse_event("fleet.command_failed")
class VehicleCommandResult(SsePayload):
    """Kết quả Lệnh xe (nhân viên; Người thuê nhận lệnh mở, đóng Chuyến của mình). `id` là mã
    Lệnh xe; giao diện ngừng vòng chờ khi nhận sự kiện này (AD-8)."""

    vehicle_id: uuid.UUID
    code: str
    kind: CommandKind
    purpose: CommandPurpose
    status: CommandStatus


@sse_event("fleet.alert_opened")
@sse_event("fleet.alert_changed")
class AlertEvent(SsePayload):
    """Cảnh báo mới, hoặc đổi trạng thái, người nhận việc, điều kiện đã hết (nhân viên). `id` là
    mã Cảnh báo. Lần phát hiện lặp lại chỉ cập nhật `last_seen_at`, không phát sự kiện."""

    vehicle_id: uuid.UUID
    code: str
    kind: AlertKind
    source: AlertSource
    severity: AlertSeverity
    status: AlertStatus
    assignee_id: uuid.UUID | None
    cleared: bool


@sse_event("maintenance.damage_report_created")
@sse_event("maintenance.damage_report_changed")
class DamageReportEvent(SsePayload):
    """Báo hỏng mới hoặc vừa được sửa (nhân viên). `id` là mã phiếu; danh sách tải lại."""

    vehicle_id: uuid.UUID
    code: str
    category: DamageCategory
    severity: DamageSeverity | None
    status: DamageStatus


@sse_event("trips.trip_started")
class TripStarted(SsePayload):
    """Xe đã xác nhận mở: Chuyến bắt đầu. `id` là mã Chuyến."""

    vehicle_code: str
    command_id: uuid.UUID


@sse_event("trips.unlock_failed")
@sse_event("trips.lock_failed")
class TripCommandFailed(SsePayload):
    """Lệnh mở hoặc khóa của Chuyến không thành (quá 30 giây). `id` là mã lệnh."""

    vehicle_code: str
    trip_id: uuid.UUID | None = None


@sse_event("trips.trip_updated")
class TripProgress(SsePayload):
    """Số đang chạy của Chuyến sau mỗi bản tin (AD-11). `id` là mã Chuyến."""

    seconds: int
    actual_m: int
    fare: int


@sse_event("trips.trip_ended")
class TripEnded(SsePayload):
    """Xe đã khóa, Chuyến đóng và đã trừ Cước. `id` là mã Chuyến."""

    vehicle_code: str
    fare: int
    billed_m: int
    billed_minutes: int


# --- OpenAPI ---------------------------------------------------------------------------------


def _schemas_of(models: set[type[BaseModel]]) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for model in sorted(models, key=lambda m: m.__name__):
        schema = model.model_json_schema(ref_template=_REF + "{model}")
        out.update(schema.pop("$defs", {}))
        out[model.__name__] = schema
    return out


def install_openapi(spec: dict[str, Any]) -> None:
    """Thêm schema sự kiện vào `components.schemas` và mô tả từng sự kiện của `/stream`."""
    schemas = spec.setdefault("components", {}).setdefault("schemas", {})
    names = sorted(SSE_EVENTS)
    schemas.update(_schemas_of(set(SSE_EVENTS.values())))
    schemas["SseEventName"] = {"type": "string", "enum": names, "title": "SseEventName"}
    schemas["SseEventMap"] = {
        "type": "object",
        "title": "SseEventMap",
        "description": "Tên sự kiện SSE → schema của `data`.",
        "properties": {n: {"$ref": _REF + SSE_EVENTS[n].__name__} for n in names},
        "required": names,
    }
    stream = spec.get("paths", {}).get(STREAM_PATH, {}).get("get")
    if stream is None:
        return
    content = stream.get("responses", {}).get("200", {}).get("content", {})
    if "text/event-stream" not in content:
        return
    content["text/event-stream"]["itemSchema"] = {
        "oneOf": [
            {
                "type": "object",
                "required": ["event", "data"],
                "properties": {
                    "event": {"const": n},
                    "data": {
                        "type": "string",
                        "contentMediaType": "application/json",
                        "contentSchema": {"$ref": _REF + SSE_EVENTS[n].__name__},
                    },
                },
            }
            for n in names
        ]
    }
