"""Nghiệp vụ simcontrol (AD-30).

Danh sách Xe ảo: tin giữ lại `sim/control/fleet` (QoS 1), phát khi nối broker, mỗi phút (job
`sim.publish_fleet`) và khi danh mục Xe đổi (`fleet.catalog_changed`). Trình giả lập tự tính khóa
bí mật bằng HMAC nên tin này không chứa khóa; vị trí, pin chỉ là điểm xuất phát khi Xe ảo khởi
động lần đầu, Xe đang chạy không bị kéo về.
"""

import logging
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.integrations import mqtt as mqtt_port
from app.modules.fleet import service as fleet

log = logging.getLogger(__name__)

FLEET_TOPIC = "sim/control/fleet"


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
