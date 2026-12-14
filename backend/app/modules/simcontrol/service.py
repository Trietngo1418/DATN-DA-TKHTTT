"""Nghiệp vụ simcontrol (AD-30).

Danh sách Xe ảo: tin giữ lại `sim/control/fleet` (QoS 1), phát khi nối broker, mỗi phút (job
`sim.publish_fleet`) và khi danh mục Xe đổi (`fleet.catalog_changed`). Trình giả lập tự tính khóa
bí mật bằng HMAC nên tin này không chứa khóa; vị trí, pin chỉ là điểm xuất phát khi Xe ảo khởi
động lần đầu, Xe đang chạy không bị kéo về.

Kịch bản (story 3.5, phần 3.6): `sim/control/<kịch bản>` (QoS 1, không giữ lại), chỉ tài khoản
`backend` publish được (ACL EMQX). Trình giả lập báo sống qua `sim/status`; backend giữ bản mới
nhất trong bộ nhớ cho `GET /staff/sim/status`.
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.core.enums import VehicleType
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.fleet import service as fleet
from app.modules.fleet.models import Vehicle

log = logging.getLogger(__name__)

CONTROL_PREFIX = "sim/control/"
FLEET_TOPIC = CONTROL_PREFIX + "fleet"
STATUS_TOPIC = "sim/status"
# Trình giả lập báo mỗi 10 giây; quá mốc này coi như đã tắt.
STATUS_STALE = timedelta(seconds=30)


class Scenario(StrEnum):
    """Bảy kịch bản của AD-30, thêm `reset` để đưa Xe ảo về bình thường."""

    ROUTE = "route"
    BATTERY_DROP = "battery_drop"
    HARD_BRAKE = "hard_brake"
    HARD_ACCEL = "hard_accel"
    FALL = "fall"
    DISCONNECT = "disconnect"
    MOVE_WITHOUT_TRIP = "move_without_trip"
    RESET = "reset"


async def fleet_message(session: AsyncSession) -> dict[str, Any]:
    rows = await fleet.simulated_fleet(session)
    return {
        "v": 1,
        "at": clock.now().isoformat(),
        "vehicles": [
            {
                "code": r.code,
                "device_code": r.device_code,
                "vehicle_type": r.vehicle_type,
                "lat": r.lat,
                "lon": r.lon,
                "battery_pct": r.battery_pct,
            }
            for r in rows
        ],
    }


async def publish_fleet(sm: async_sessionmaker[AsyncSession]) -> int:
    """Phát lại danh sách Xe ảo (tin giữ lại thay tin cũ). Trả số Xe."""
    async with sm() as s:
        msg = await fleet_message(s)
    mqtt_port.publisher().publish(FLEET_TOPIC, mqtt_port.encode(msg), qos=1, retain=True)
    log.info("sim fleet published", extra={"vehicles": len(msg["vehicles"])})
    return len(msg["vehicles"])


@dataclass(frozen=True, slots=True)
class ScenarioSent:
    id: uuid.UUID
    scenario: Scenario
    vehicle_code: str
    topic: str
    params: dict[str, Any]


async def send_scenario(
    session: AsyncSession, scenario: Scenario, vehicle_code: str, params: dict[str, Any]
) -> ScenarioSent:
    """Kiểm Xe rồi publish kịch bản. Không ghi CSDL: Xe ảo đổi hành vi, backend chỉ thấy qua bản
    tin MQTT thường như với xe thật."""
    code = vehicle_code.strip().upper()
    row = (
        await session.execute(
            select(Vehicle.device_code, Vehicle.vehicle_type, Vehicle.is_simulated).where(
                Vehicle.code == code
            )
        )
    ).first()
    if row is None:
        raise AppError(
            "VEHICLE_NOT_FOUND", "vehicle not found", status_code=404, details={"code": code}
        )
    if not row.is_simulated:
        raise AppError(
            "VEHICLE_NOT_SIMULATED",
            "scenarios only apply to simulated vehicles",
            status_code=409,
            details={"code": code},
        )
    if scenario == Scenario.BATTERY_DROP and row.vehicle_type == VehicleType.BIKE:
        raise AppError(
            "SCENARIO_NOT_APPLICABLE",
            "bikes have no battery",
            status_code=422,
            details={"code": code, "scenario": scenario.value},
        )
    if not mqtt_port.connected():
        raise AppError(
            "MQTT_UNAVAILABLE", "backend is not connected to the broker", status_code=503
        )
    sid = uuid.uuid4()
    topic = CONTROL_PREFIX + scenario.value
    msg = {
        "v": 1,
        "id": str(sid),
        "at": clock.now().isoformat(),
        "code": code,
        "device_code": row.device_code,
        "params": params,
    }
    mqtt_port.publisher().publish(topic, mqtt_port.encode(msg), qos=1)
    log.info("sim scenario sent", extra={"scenario": scenario.value, "code": code})
    return ScenarioSent(sid, scenario, code, topic, params)


# --- Trạng thái Trình giả lập (sim/status) -------------------------------------------------------

_last_status: tuple[datetime, dict[str, Any]] | None = None


def record_status(payload: dict[str, Any], at: datetime | None = None) -> None:
    global _last_status
    _last_status = (at or clock.now(), payload)


def clear_status() -> None:
    global _last_status
    _last_status = None


@dataclass(frozen=True, slots=True)
class SimStatus:
    online: bool
    mqtt_connected: bool
    last_seen_at: datetime | None
    vehicles: int
    connected: int
    moving: int
    active: dict[str, list[str]]


def current_status() -> SimStatus:
    now = clock.now()
    mqtt_ok = mqtt_port.connected()
    if _last_status is None:
        return SimStatus(False, mqtt_ok, None, 0, 0, 0, {})
    at, p = _last_status

    def num(key: str) -> int:
        value = p.get(key)
        return value if isinstance(value, int) else 0

    active = p.get("active") if isinstance(p.get("active"), dict) else {}
    return SimStatus(
        online=mqtt_ok and now - at <= STATUS_STALE,
        mqtt_connected=mqtt_ok,
        last_seen_at=at,
        vehicles=num("vehicles"),
        connected=num("connected"),
        moving=num("moving"),
        active={str(k): [str(t) for t in v] for k, v in active.items() if isinstance(v, list)},
    )
