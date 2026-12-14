"""Bộ nhận MQTT của fleet chạy trong `lifespan` của api (AD-1): nối broker bằng tài khoản dịch
vụ của backend, nhận bản tin thiết bị, gắn cổng publish cho các service.
"""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.integrations import mqtt as mqtt_port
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


def build_bridge(sm: async_sessionmaker[AsyncSession]) -> MqttBridge:
    st = get_settings()
    bridge = MqttBridge(
        host=st.mqtt_host,
        port=st.mqtt_port,
        username=st.mqtt_backend_username,
        password=st.mqtt_backend_password or "",
        client_id="ueh-api",
    )
    # QoS 0 theo hợp đồng: bản tin mất một lần không sao, lần sau sẽ tới.
    bridge.route(TELEMETRY_FILTER, 0, telemetry_handler(sm))

    lost_at: list[datetime | None] = [None]

    async def connected() -> None:
        # Mốc bắt đầu nghe: lần nối đầu, hoặc sau lần rớt lâu hơn REGRACE (trong lúc rớt backend
        # không nghe được Xe nào, nên không được kết luận Xe im lặng).
        now = clock.now()
        if status.listening_since() is None or (
            lost_at[0] is not None and now - lost_at[0] > REGRACE
        ):
            status.set_listening_since(now)
        lost_at[0] = None

    def disconnected() -> None:
        if lost_at[0] is None:
            lost_at[0] = clock.now()

    bridge.on_connected(connected)
    bridge.on_disconnected(disconnected)
    return bridge


def connected() -> bool:
    """Backend đang nối broker (job quét mất kết nối chỉ chạy khi đúng)."""
    return _bridge is not None and _bridge.connected


@asynccontextmanager
async def run() -> AsyncIterator[MqttBridge | None]:
    """Khởi động cầu nối MQTT nếu bật (`MQTT_ENABLED`); thiếu mật khẩu thì ghi lỗi, bỏ qua."""
    st = get_settings()
    if not st.mqtt_enabled:
        yield None
        return
    if not st.mqtt_backend_password:
        log.error("MQTT_ENABLED nhưng thiếu MQTT_BACKEND_PASSWORD: không nối broker")
        yield None
        return
    global _bridge
    bridge = build_bridge(get_sessionmaker())
    await bridge.start()
    mqtt_port.set_publisher(bridge)
    _bridge = bridge
    try:
        yield bridge
    finally:
        _bridge = None
        mqtt_port.set_publisher(None)
        status.set_listening_since(None)
        await bridge.stop()
