"""Phần MQTT của fleet: bộ xử lý bản tin, `ack` của Lệnh xe, mốc bắt đầu nghe (AD-6) và
`reconcile` lần đầu nối broker sau khi api khởi động (AD-3, AD-8).

`app/mqtt.py` dựng cầu nối rồi gọi `install` để gắn các chủ đề của fleet.
"""

import logging
from datetime import datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import commands, device, status

log = logging.getLogger(__name__)

TELEMETRY_FILTER = "v1/dev/+/telemetry"
ACK_FILTER = "v1/dev/+/ack"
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


def ack_handler(sm: async_sessionmaker[AsyncSession]):
    async def handle(topic: str, payload: bytes) -> None:
        parsed = device.device_from_topic(topic)
        if parsed is None:
            return
        msg = device.parse_payload(payload, commands.AckIn, topic=topic)
        if msg is None:
            return
        async with sm() as s, s.begin():
            await commands.ingest_ack(s, parsed[0], msg)

    return handle


async def reconcile(sm: async_sessionmaker[AsyncSession]) -> None:
    async with sm() as s, s.begin():
        await commands.reconcile(s)


def install(bridge: MqttBridge, sm: async_sessionmaker[AsyncSession]) -> None:
    global _bridge
    _bridge = bridge
    # QoS 0 theo hợp đồng: bản tin mất một lần không sao, lần sau sẽ tới.
    bridge.route(TELEMETRY_FILTER, 0, telemetry_handler(sm))
    bridge.route(ACK_FILTER, 1, ack_handler(sm))

    lost_at: list[datetime | None] = [None]
    reconciled = [False]

    async def on_connected() -> None:
        # Mốc bắt đầu nghe: lần nối đầu, hoặc sau lần rớt lâu hơn REGRACE (trong lúc rớt backend
        # không nghe được Xe nào, nên không được kết luận Xe im lặng).
        now = clock.now()
        if status.listening_since() is None or (
            lost_at[0] is not None and now - lost_at[0] > REGRACE
        ):
            status.set_listening_since(now)
        lost_at[0] = None
        if not reconciled[0]:
            # Một lần mỗi tiến trình, khi đã nối broker để lệnh khóa bù gửi đi được.
            reconciled[0] = True
            await reconcile(sm)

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
