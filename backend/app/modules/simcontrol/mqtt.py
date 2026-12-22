"""Phần MQTT của simcontrol: phát danh sách Xe ảo khi nối broker và khi danh mục Xe đổi; nghe
`sim/status` của Trình giả lập."""

import json
import logging
from collections.abc import Callable

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import events
from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import events as fleet_events
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import npc, service
from app.modules.trips import rides

log = logging.getLogger(__name__)

_unsubscribe: list[Callable[[], None]] = []


def install(bridge: MqttBridge, sm: async_sessionmaker[AsyncSession]) -> None:
    global _unsubscribe
    uninstall_hooks()

    async def on_connected() -> None:
        await service.publish_fleet(sm)
        # Khách mô phỏng đi dở từ trước khi api khởi động lại: đưa Xe về bãi đích.
        await npc.recover(sm)

    npc.configure(sm)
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

    async def on_trip_destination(ev: events.Event) -> None:
        # Chuyến của Xe ảo vừa bắt đầu hoặc vừa đổi điểm đến: Xe tự chạy tới bãi đích.
        trip_id = getattr(ev.data, "id", None)
        if trip_id is not None:
            await service.route_to_destination(sm, trip_id)

    def jump_scale(v: Vehicle) -> int:
        # Xe ảo đang tua nhanh đi xa gấp `pace` lần mỗi giây thật: nới ngưỡng nhảy GPS tương ứng.
        return service.pace_of(v.code) if v.is_simulated else 1

    rides.set_jump_scale(jump_scale)
    _unsubscribe = [
        fleet_events.subscribe("fleet.catalog_changed", on_catalog_changed),
        events.subscribe("trips.trip_started", on_trip_destination),
        events.subscribe("trips.destination_changed", on_trip_destination),
    ]


def uninstall_hooks() -> None:
    global _unsubscribe
    for off in _unsubscribe:
        off()
    _unsubscribe = []
    rides.set_jump_scale(None)
    npc.shutdown()
    npc.configure(None)


def uninstall() -> None:
    uninstall_hooks()
    service.clear_status()
