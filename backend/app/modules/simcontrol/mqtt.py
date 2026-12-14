"""Phần MQTT của simcontrol: phát danh sách Xe ảo khi nối broker và khi danh mục Xe đổi; nghe
`sim/status` của Trình giả lập."""

import json
import logging
from collections.abc import Callable

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import events as fleet_events
from app.modules.simcontrol import service

log = logging.getLogger(__name__)

_unsubscribe: Callable[[], None] | None = None


def install(bridge: MqttBridge, sm: async_sessionmaker[AsyncSession]) -> None:
    global _unsubscribe

    async def on_connected() -> None:
        await service.publish_fleet(sm)

    bridge.on_connected(on_connected)

    async def on_status(_topic: str, payload: bytes) -> None:
        try:
            data = json.loads(payload)
        except (UnicodeDecodeError, json.JSONDecodeError):
            return
        if isinstance(data, dict) and data.get("v") == 1:
            service.record_status(data)

    bridge.route(service.STATUS_TOPIC, 0, on_status)

    async def on_catalog_changed(_ev: fleet_events.Event) -> None:
        # Sau commit, bus chạy handler async thành task: phát lại danh sách, không chặn người gọi.
        await service.publish_fleet(sm)

    _unsubscribe = fleet_events.subscribe("fleet.catalog_changed", on_catalog_changed)


def uninstall() -> None:
    global _unsubscribe
    if _unsubscribe is not None:
        _unsubscribe()
        _unsubscribe = None
    service.clear_status()
