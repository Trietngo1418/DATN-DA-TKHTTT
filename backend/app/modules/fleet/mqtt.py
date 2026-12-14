"""Phần MQTT của fleet: bộ xử lý bản tin thiết bị và mốc bắt đầu nghe (AD-6).

`app/mqtt.py` dựng cầu nối rồi gọi `install` để gắn các chủ đề của fleet.
"""

import logging
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import device, status

log = logging.getLogger(__name__)

TELEMETRY_FILTER = "v1/dev/+/telemetry"
# Rớt kết nối lâu hơn mốc này thì tính lại ân hạn mất kết nối từ lúc nối lại.
REGRACE = timedelta(seconds=30)

_bridge: MqttBridge | None = None


def telemetry_handler(sm: async_sessionmaker[AsyncSession]):
    async def handle(topic: str, payload: bytes) -> None:
        parsed = device.device_from_topic(topic)
        if parsed is None:
            return
        msg = device.parse_payload(payload, device.TelemetryIn, topic=topic)
        if msg is None:
            return
        async with sm() as s, s.begin():
            await device.ingest_telemetry(s, parsed[0], msg)

    return handle


def install(bridge: MqttBridge, sm: async_sessionmaker[AsyncSession]) -> None:
    global _bridge
    _bridge = bridge
    # QoS 0 theo hợp đồng: bản tin mất một lần không sao, lần sau sẽ tới.
    bridge.route(TELEMETRY_FILTER, 0, telemetry_handler(sm))

    lost_at: list[datetime | None] = [None]

    async def on_connected() -> None:
        # Mốc bắt đầu nghe: lần nối đầu, hoặc sau lần rớt lâu hơn REGRACE (trong lúc rớt backend
        # không nghe được Xe nào, nên không được kết luận Xe im lặng).
        now = clock.now()
        if status.listening_since() is None or (
            lost_at[0] is not None and now - lost_at[0] > REGRACE
        ):
            status.set_listening_since(now)
        lost_at[0] = None

    def on_disconnected() -> None:
        if lost_at[0] is None:
            lost_at[0] = clock.now()

    bridge.on_connected(on_connected)
    bridge.on_disconnected(on_disconnected)


def uninstall() -> None:
    global _bridge
    _bridge = None
    status.set_listening_since(None)


def connected() -> bool:
    """Backend đang nối broker (job quét mất kết nối chỉ chạy khi đúng)."""
    return _bridge is not None and _bridge.connected
