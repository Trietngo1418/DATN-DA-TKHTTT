"""Hợp đồng thiết bị (AD-6, `docs/api/device-contract.md`): chủ đề, payload, xác thực và ACL
cho EMQX, nhận bản tin.

Thiết bị chỉ được publish `v1/dev/<mã>/telemetry`, `v1/dev/<mã>/ack` và subscribe
`v1/dev/<mã>/cmd`, với username là Mã thiết bị và client id trùng username.
"""

import hmac
import json
import logging
import re
import uuid
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Literal

from geoalchemy2 import WKTElement
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import LockState, VehicleType
from app.core.sse_events import VehicleTelemetry
from app.modules.fleet import alerts, driving, events, parking, repo, status
from app.modules.fleet.models import Telemetry, Vehicle
from app.modules.fleet.service import hash_secret

log = logging.getLogger(__name__)

CONTRACT_VERSION = 1
DEVICE_CODE_RE = re.compile(r"^dev-[a-z0-9]{12}$")


def telemetry_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/telemetry"


def ack_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/ack"


def cmd_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/cmd"


def device_from_topic(topic: str) -> tuple[str, str] | None:
    """`v1/dev/<mã>/<loại>` → (mã, loại); chủ đề lạ trả None."""
    parts = topic.split("/")
    if len(parts) != 4 or parts[0] != "v1" or parts[1] != "dev":
        return None
    if not DEVICE_CODE_RE.fullmatch(parts[2]):
        return None
    return parts[2], parts[3]


# --- Xác thực và ACL cho EMQX ---------------------------------------------------------------


async def authenticate_device(
    session: AsyncSession, *, clientid: str, username: str, password: str
) -> bool:
    """Đúng khi username là Mã thiết bị có trong CSDL, client id trùng mã và khóa đúng."""
    if not DEVICE_CODE_RE.fullmatch(username or "") or clientid != username or not password:
        return False
    stored = await repo.device_secret_hash(session, username)
    if stored is None:
        return False
    return hmac.compare_digest(stored.encode(), hash_secret(password).encode())


def acl_allows(*, username: str, topic: str, action: str) -> bool:
    """Thiết bị chỉ chạm ba chủ đề của chính mình. Tài khoản dịch vụ do EMQX tự xét trước."""
    if not DEVICE_CODE_RE.fullmatch(username or ""):
        return False
    if action == "publish":
        return topic in (telemetry_topic(username), ack_topic(username))
    if action == "subscribe":
        return topic == cmd_topic(username)
    return False


# --- Payload ---------------------------------------------------------------------------------


class Accel(BaseModel):
    x: float
    y: float
    z: float


class DeviceEvent(BaseModel):
    """Sự kiện thiết bị tự phát hiện; quá tốc độ do server tính nên không có ở đây."""

    kind: Literal["hard_brake", "hard_accel", "fall"]
    ts: AwareDatetime
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class TelemetryIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    v: Literal[1]
    ts: AwareDatetime
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    speed_kmh: float = Field(ge=0, le=200)
    lock: LockState
    accel: Accel
    tilt_deg: float = Field(ge=0, le=180)
    battery_pct: int | None = Field(default=None, ge=0, le=100)
    events: list[DeviceEvent] = Field(default_factory=list, max_length=50)


def parse_payload[M: BaseModel](raw: bytes, model: type[M], *, topic: str) -> M | None:
    """JSON đúng hợp đồng thì trả model; sai định dạng hay `v` lạ thì ghi log và trả None."""
    try:
        data = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError):
        log.warning("device payload is not JSON", extra={"topic": topic})
        return None
    if not isinstance(data, dict) or data.get("v") != CONTRACT_VERSION:
        version = data.get("v") if isinstance(data, dict) else None
        log.warning("device payload version unsupported", extra={"topic": topic, "v": version})
        return None
    try:
        return model.model_validate(data)
    except ValidationError as e:
        fields = [".".join(str(p) for p in err["loc"]) for err in e.errors()]
        log.warning("device payload invalid", extra={"topic": topic, "fields": fields})
        return None


# --- Nhận bản tin ----------------------------------------------------------------------------

# Việc chạy ngay trong giao dịch nhận bản tin (AD-11): trips cộng dồn km của Chuyến đang mở.
TelemetryHook = Callable[[AsyncSession, Vehicle, float, float, datetime], Awaitable[None]]
_telemetry_hooks: list[TelemetryHook] = []


def register_telemetry_hook(fn: TelemetryHook) -> None:
    if fn not in _telemetry_hooks:
        _telemetry_hooks.append(fn)


async def ingest_telemetry(
    session: AsyncSession, device_code: str, msg: TelemetryIn
) -> uuid.UUID | None:
    """Lưu bản tin, cập nhật Xe, tính lại trạng thái, kiểm Cảnh báo; phát
    `fleet.telemetry_received` sau commit.

    Người gọi mở giao dịch. Mã thiết bị lạ thì bỏ qua (trả None).
    """
    v = await repo.vehicle_by_device(session, device_code, for_update=True)
    if v is None:
        log.warning("telemetry from unknown device", extra={"device_code": device_code})
        return None
    now = clock.now()
    # Xe đạp không có pin: bỏ trường nếu thiết bị vẫn gửi.
    battery = None if v.vehicle_type == VehicleType.BIKE else msg.battery_pct
    wkt = f"POINT({msg.lon} {msg.lat})"
    session.add(
        Telemetry(
            vehicle_id=v.id,
            device_ts=msg.ts,
            received_at=now,
            location=WKTElement(wkt, srid=4326),
            speed_kmh=msg.speed_kmh,
            lock_state=msg.lock.value,
            accel_x=msg.accel.x,
            accel_y=msg.accel.y,
            accel_z=msg.accel.z,
            tilt_deg=msg.tilt_deg,
            battery_pct=battery,
            events=[e.model_dump(mode="json") for e in msg.events],
        )
    )
    prev_speed = v.speed_kmh
    v.last_location = WKTElement(wkt, srid=4326)
    v.last_seen_at = now
    v.lock_state = msg.lock.value
    v.speed_kmh = msg.speed_kmh
    if battery is not None:
        v.battery_pct = battery
    await session.flush()
    await status.recompute_status(session, v.id)
    # Xe đang đỗ trong một Bãi: bãi của Xe theo vị trí thật (panel, ghim, báo cáo đọc cột này).
    await parking.sync_from_fix(session, v, msg.lon, msg.lat)
    for hook in list(_telemetry_hooks):
        await hook(session, v, msg.lon, msg.lat, now)
    # Sự kiện lái của thiết bị và quá tốc độ do server tính (story 10.4).
    await driving.record(
        session,
        v,
        msg.events,
        ts=msg.ts,
        lon=msg.lon,
        lat=msg.lat,
        speed_kmh=msg.speed_kmh,
        prev_speed_kmh=prev_speed,
        now=now,
    )
    # AD-10: hai luật ngưỡng kiểm ngay khi nhận bản tin (sau hook để thấy Chuyến vừa cập nhật).
    await alerts.check_on_ingest(session, v, msg.lon, msg.lat)
    events.emit(
        session,
        events.Event(
            "fleet.telemetry_received",
            VehicleTelemetry(
                id=v.id,
                at=now,
                code=v.code,
                status=v.status,
                device_ts=msg.ts,
                lat=msg.lat,
                lon=msg.lon,
                speed_kmh=msg.speed_kmh,
                lock=msg.lock,
                battery_pct=battery,
                events=[e.kind for e in msg.events],
            ),
            staff=True,
        ),
    )
    return v.id


async def touch(session: AsyncSession, device_code: str, at: datetime) -> None:
    """Ghi nhận Xe còn sống (ví dụ khi nhận `ack`) mà không có bản tin vị trí."""
    v = await repo.vehicle_by_device(session, device_code, for_update=True)
    if v is not None and (v.last_seen_at is None or v.last_seen_at < at):
        v.last_seen_at = at
        await session.flush()
