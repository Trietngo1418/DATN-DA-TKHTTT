"""Phần MQTT của simcontrol: phát danh sách Xe ảo khi nối broker và khi danh mục Xe đổi."""

import asyncio
import logging
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import events as fleet_events
from app.modules.simcontrol import service

log = logging.getLogger(__name__)

_listener: Any = None
_tasks: set[asyncio.Task[Any]] = set()


def install(bridge: MqttBridge, sm: async_sessionmaker[AsyncSession]) -> None:
    global _listener

    async def on_connected() -> None:
        await service.publish_fleet(sm)

    bridge.on_connected(on_connected)

    def on_event(name: str, _payload: dict[str, Any]) -> None:
        # Sau commit, trên vòng asyncio của api: phát lại danh sách, không chặn người gọi.
        if name == "fleet.catalog_changed":
            task = asyncio.get_running_loop().create_task(service.publish_fleet(sm))
            _tasks.add(task)
            task.add_done_callback(_tasks.discard)

    _listener = on_event
    fleet_events.subscribe(on_event)


def uninstall() -> None:
    global _listener
    if _listener is not None:
        fleet_events.unsubscribe(_listener)
        _listener = None
