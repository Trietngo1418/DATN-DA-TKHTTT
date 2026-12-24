"""Phần MQTT của simcontrol: phát danh sách Xe ảo khi nối broker và khi danh mục Xe đổi; nghe
`sim/status` của Trình giả lập."""

import json
import logging
from collections.abc import Callable

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import events
from app.core.enums import CommandKind, CommandPurpose
from app.core.errors import AppError
from app.core.sse_events import VehicleCommandResult
from app.integrations.mqtt.bridge import MqttBridge
from app.modules.fleet import events as fleet_events
from app.modules.fleet import status
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import drive, npc, service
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

    async def on_vehicle_placed(ev: fleet_events.Event) -> None:
        # Nhân viên kéo Xe sang chỗ mới: Xe ảo phải đứng theo, không thì bản tin kế tiếp kéo Xe về.
        if isinstance(ev.data, fleet_events.VehiclePlaced):
            service.publish_place(ev.data)

    async def on_remote_unlock(ev: fleet_events.Event) -> None:
        # Nhân viên mở khóa từ xa: không ai lên xe nên Xe ảo đứng yên. Không thì nó tự chạy đi và
        # hệ thống báo "chạy khi không có chuyến" ngay sau thao tác của chính nhân viên.
        r = ev.data
        if (
            not isinstance(r, VehicleCommandResult)
            or r.kind != CommandKind.UNLOCK
            or r.purpose != CommandPurpose.REMOTE
        ):
            return
        async with sm() as s:
            v = await s.get(Vehicle, r.vehicle_id)
            if v is None or not v.is_simulated or await status.has_trip(s, v.id):
                return
            try:
                await drive.stand_still(s, v.code)
            except AppError as e:
                log.warning("sim hold skipped", extra={"code": v.code, "err": e.code})

    async def on_trip_destination(ev: events.Event) -> None:
        # Chuyến của Xe ảo vừa bắt đầu hoặc vừa đổi điểm đến. Xe đi trong Cơ sở N do người thuê
        # tự lái nên đứng yên; Xe đi giữa các Cơ sở, ở Cơ sở khác và khách mô phỏng thì tự chạy.
        trip_id = getattr(ev.data, "id", None)
        if trip_id is None:
            return
        async with sm() as s:
            code = await drive.renter_drives(s, trip_id)
            if code is not None:
                # Đang tự chạy sang Cơ sở khác mà đổi nơi đến về Cơ sở N thì cũng dừng lại.
                if ev.name != "trips.trip_started" and drive.being_driven(code):
                    return
                try:
                    await drive.stand_still(s, code)
                except AppError as e:
                    log.warning("sim hold skipped", extra={"code": code, "err": e.code})
                return
        await service.route_to_destination(sm, trip_id)

    def jump_scale(v: Vehicle) -> int:
        # Xe ảo đang tua nhanh đi xa gấp `pace` lần mỗi giây thật: nới ngưỡng nhảy GPS tương ứng.
        if not v.is_simulated:
            return 1
        # Người thuê đang tự lái: khung qua mạng tới không đều, hai bản tin có lúc cách nhau xa hơn.
        return max(service.pace_of(v.code), 2 if drive.being_driven(v.code) else 1)

    rides.set_jump_scale(jump_scale)
    _unsubscribe = [
        fleet_events.subscribe("fleet.catalog_changed", on_catalog_changed),
        fleet_events.subscribe("fleet.vehicle_placed", on_vehicle_placed),
        fleet_events.subscribe("fleet.command_succeeded", on_remote_unlock),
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
