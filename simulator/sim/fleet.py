"""Điều phối đội Xe ảo (AD-30).

Trình giả lập biết danh sách Xe ảo qua tin giữ lại `sim/control/fleet` do backend phát; mỗi Xe
mới trong danh sách được tạo và nối MQTT bằng Mã thiết bị và khóa HMAC tự tính; Xe không còn
trong danh sách thì ngắt. Một vòng duy nhất mỗi giây tiến thời gian cho mọi Xe và gửi bản tin
tới hạn. Không đọc, không ghi CSDL: mọi thay đổi tới backend chỉ qua bản tin MQTT thường.

Kịch bản (story 3.5) tới qua `sim/control/<kịch bản>`, chỉ backend publish được chủ đề này.
"""

import asyncio
import contextlib
import random
import re
import zlib
from collections import OrderedDict
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

from sim import contract
from sim.config import Config
from sim.link import ControlLink, DeviceLink
from sim.log import log
from sim.routes import RouteBook
from sim.vehicle import SCENARIOS, VirtualVehicle

DEVICE_CODE_RE = re.compile(r"^dev-[a-z0-9]{12}$")
TYPES = ("e_scooter", "e_bike", "bike")
DISCONNECT_DEFAULT_S = 120
DISCONNECT_MAX_S = 3600
SEEN_MEMORY = 256


class Link(Protocol):
    @property
    def connected(self) -> bool: ...

    def start(self) -> None: ...

    def stop(self) -> None: ...

    def publish(self, topic: str, payload: dict[str, Any], *, qos: int = 0) -> bool: ...


def utcnow() -> datetime:
    return datetime.now(UTC)


class Fleet:
    def __init__(
        self,
        cfg: Config,
        routes: RouteBook,
        *,
        clock: Callable[[], datetime] = utcnow,
        device_link: Callable[..., Link] = DeviceLink,
        control_link: Callable[..., Link] = ControlLink,
    ) -> None:
        self.cfg = cfg
        self.routes = routes
        self.clock = clock
        self._device_link = device_link
        self._control_link = control_link
        self.vehicles: dict[str, VirtualVehicle] = {}
        self.links: dict[str, Link] = {}
        self.control: Link | None = None
        self._to_start: list[str] = []
        self._starting = False
        self._last_status: datetime | None = None
        self._loop: asyncio.AbstractEventLoop | None = None
        self._bg: set[asyncio.Task[Any]] = set()
        # Xe đang bị ngắt theo kịch bản `disconnect`: mã xe -> lúc nối lại.
        self.offline_until: dict[str, datetime] = {}
        # id kịch bản đã làm (QoS 1 có thể gửi lại).
        self._seen: OrderedDict[str, None] = OrderedDict()

    # --- danh sách Xe ảo ---

    def _rng(self, code: str) -> random.Random:
        if self.cfg.seed is None:
            return random.Random()
        return random.Random(self.cfg.seed * 1_000_003 + zlib.crc32(code.encode()))

    def apply_fleet(self, msg: dict[str, Any]) -> tuple[list[str], list[str]]:
        """Đồng bộ với danh sách backend phát; Xe đã có giữ nguyên trạng thái. Trả (thêm, bớt)."""
        wanted: dict[str, dict[str, Any]] = {}
        for item in msg.get("vehicles") or []:
            if not isinstance(item, dict):
                continue
            code = str(item.get("code", "")).upper()
            if not code or (self.cfg.only and code not in self.cfg.only):
                continue
            if not DEVICE_CODE_RE.fullmatch(str(item.get("device_code", ""))):
                continue
            if item.get("vehicle_type") not in TYPES:
                continue
            if not isinstance(item.get("lat"), int | float) or not isinstance(
                item.get("lon"), int | float
            ):
                continue
            wanted[code] = item
        removed = [c for c in self.vehicles if c not in wanted]
        for code in removed:
            del self.vehicles[code]
            link = self.links.pop(code, None)
            if link is not None:
                self._spawn(asyncio.to_thread(link.stop))
        added = []
        for code, item in wanted.items():
            known = self.vehicles.get(code)
            if known is not None and known.device_code == item["device_code"]:
                continue
            self.vehicles[code] = VirtualVehicle(
                code=code,
                device_code=item["device_code"],
                vehicle_type=item["vehicle_type"],
                position=(float(item["lon"]), float(item["lat"])),
                battery_pct=item.get("battery_pct"),
                moving_interval_s=self.cfg.moving_interval_s,
                parked_interval_s=self.cfg.parked_interval_s,
                rng=self._rng(code),
                routes=self.routes,
                auto_ride=self.cfg.auto_ride,
                ride_delay_s=self.cfg.ride_delay_s,
            )
            self._to_start.append(code)
            added.append(code)
        return added, removed

    # --- MQTT ---

    def on_control(self, topic: str, payload: bytes) -> None:
        msg = contract.decode(payload)
        if msg is None or msg.get("v") != contract.VERSION:
            log("bỏ tin điều khiển sai định dạng", topic=topic)
            return
        if topic == contract.FLEET_TOPIC:
            added, removed = self.apply_fleet(msg)
            if added or removed:
                log("danh sách Xe ảo", them=len(added), bot=len(removed), tong=len(self.vehicles))
            return
        if topic in (contract.DRIVE_TOPIC, contract.DRIVE_END_TOPIC):
            self.apply_drive(msg, end=topic == contract.DRIVE_END_TOPIC)
            return
        if topic == contract.PLACE_TOPIC:
            self.apply_place(msg)
            return
        name = topic.removeprefix(contract.CONTROL_PREFIX)
        if name in SCENARIOS:
            self.apply_scenario(name, msg)
        else:
            log("bỏ tin điều khiển lạ", topic=topic)

    def _first_time(self, msg: dict[str, Any]) -> bool:
        """Tin có `id` đã làm rồi (QoS 1 gửi lại) thì False."""
        sid = str(msg.get("id", ""))
        if sid and sid in self._seen:
            return False
        if sid:
            self._seen[sid] = None
            while len(self._seen) > SEEN_MEMORY:
                self._seen.popitem(last=False)
        return True

    def apply_drive(self, msg: dict[str, Any], *, end: bool = False) -> bool:
        """Khung lái hay lệnh thôi lái từ màn lái thử. Chỉ ghi log lúc bắt đầu và lúc thôi lái."""
        if not self._first_time(msg):
            return False
        code = str(msg.get("code", "")).upper()
        v = self.vehicles.get(code)
        if v is None or v.device_code != msg.get("device_code"):
            log("khung lái cho Xe không có trong Trình giả lập", xe=code)
            return False
        now = self.clock()
        if end:
            ok = v.end_drive(now)
            if ok:
                log("thôi lái thử", xe=code)
                # Báo trạng thái ở vòng kế cho màn lái thấy ngay, không chờ 10 giây.
                self._last_status = None
            return ok
        frame = contract.parse_drive(msg.get("frame"))
        if frame is None:
            log("bỏ khung lái sai định dạng", xe=code)
            return False
        started = not v.manual
        v.drive(frame, now)
        if started:
            log("bắt đầu lái thử", xe=code)
            self._last_status = None
        return True

    def apply_place(self, msg: dict[str, Any]) -> bool:
        if not self._first_time(msg):
            return False
        code = str(msg.get("code", "")).upper()
        v = self.vehicles.get(code)
        at = contract.parse_point(msg)
        if v is None or v.device_code != msg.get("device_code") or at is None:
            log("bỏ tin dời Xe", xe=code)
            return False
        v.place(at)
        log("dời Xe", xe=code, lon=at[0], lat=at[1])
        return True

    def apply_scenario(self, name: str, msg: dict[str, Any]) -> bool:
        if not self._first_time(msg):
            return False
        code = str(msg.get("code", "")).upper()
        v = self.vehicles.get(code)
        if v is None or v.device_code != msg.get("device_code"):
            log("kịch bản cho Xe không có trong Trình giả lập", kich_ban=name, xe=code)
            return False
        params = msg.get("params") if isinstance(msg.get("params"), dict) else {}
        now = self.clock()
        if name == "disconnect":
            seconds = params.get("seconds", DISCONNECT_DEFAULT_S)
            if not isinstance(seconds, int | float) or seconds <= 0:
                seconds = DISCONNECT_DEFAULT_S
            self.offline_until[code] = now + timedelta(seconds=min(seconds, DISCONNECT_MAX_S))
            link = self.links.get(code)
            if link is not None:
                self._spawn(asyncio.to_thread(link.stop))
            ok = True
        else:
            if name == "reset" and self.offline_until.pop(code, None) is not None:
                self._to_start.append(code)
            ok = v.scenario(name, params, now)
        shown = {
            key: f"{len(val)} điểm" if key == "path" and isinstance(val, list) else val
            for key, val in params.items()
        }
        log("kịch bản", kich_ban=name, xe=code, ap_duoc=ok, tham_so=shown or None)
        return ok

    def on_cmd(self, code: str, raw: bytes) -> None:
        v, link = self.vehicles.get(code), self.links.get(code)
        if v is None or link is None:
            return
        ack = v.handle_cmd(raw, self.clock())
        if ack is not None:
            link.publish(contract.ack_topic(v.device_code), ack, qos=1)
            log("đã làm lệnh", xe=code, cmd_id=ack["cmd_id"], lock=ack["lock"])

    def on_device_connect(self, code: str) -> None:
        v = self.vehicles.get(code)
        if v is not None:
            v.send_now = True

    def _make_link(self, code: str) -> Link:
        v = self.vehicles[code]
        assert self._loop is not None
        return self._device_link(
            self._loop,
            host=self.cfg.mqtt_host,
            port=self.cfg.mqtt_port,
            device_code=v.device_code,
            secret=contract.device_secret(self.cfg.provision_key, v.device_code),
            on_cmd=lambda raw, c=code: self.on_cmd(c, raw),
            on_connect=lambda c=code: self.on_device_connect(c),
        )

    async def _start_pending(self) -> None:
        if self._starting:
            return
        self._starting = True
        try:
            while self._to_start:
                code = self._to_start.pop(0)
                if code not in self.vehicles:
                    continue
                old = self.links.pop(code, None)
                if old is not None:
                    await asyncio.to_thread(old.stop)
                link = self._make_link(code)
                self.links[code] = link
                link.start()
                await asyncio.sleep(self.cfg.connect_stagger_s)
        finally:
            self._starting = False

    def status(self, now: datetime) -> dict[str, Any]:
        """Tóm tắt gửi `sim/status`: Trình giả lập còn sống, nối được bao nhiêu Xe."""
        return {
            "v": contract.VERSION,
            "at": contract.iso(now),
            "vehicles": len(self.vehicles),
            "connected": sum(1 for link in self.links.values() if link.connected),
            "moving": sum(1 for v in self.vehicles.values() if v.moving),
            "active": self.active(),
        }

    def active(self) -> dict[str, list[str]]:
        """Kịch bản đang có hiệu lực theo mã xe."""
        out: dict[str, list[str]] = {}
        for code, v in self.vehicles.items():
            tags = []
            if v.manual:
                tags.append("manual")
            if code in self.offline_until:
                tags.append("disconnect")
            if v.fallen:
                tags.append("fall")
            if v.ride is not None:
                tags.append("move_without_trip" if v.lock == "locked" else "route")
            if v.pace > 1:
                tags.append("pace")
            if tags:
                out[code] = tags
        return out

    def _report(self, now: datetime) -> None:
        if self.control is None or not self.control.connected:
            return
        due = self._last_status is None or (now - self._last_status).total_seconds() >= (
            self.cfg.status_interval_s
        )
        if due:
            self._last_status = now
            self.control.publish(contract.STATUS_TOPIC, self.status(now))

    # --- vòng chính ---

    def tick(self, now: datetime) -> int:
        """Tiến thời gian mọi Xe; gửi bản tin tới hạn. Trả số bản tin đã gửi."""
        for code, until in list(self.offline_until.items()):
            if now >= until:
                del self.offline_until[code]
                self._to_start.append(code)
        sent = 0
        for code, v in self.vehicles.items():
            link = self.links.get(code)
            can = link is not None and link.connected
            for payload in v.step(now, can_send=can):
                if link is not None and link.publish(
                    contract.telemetry_topic(v.device_code), payload
                ):
                    sent += 1
        return sent

    def _spawn(self, coro: Any) -> None:
        task = asyncio.ensure_future(coro)
        self._bg.add(task)
        task.add_done_callback(self._bg.discard)

    async def run(self, stop: asyncio.Event) -> None:
        self._loop = asyncio.get_running_loop()
        self.control = self._control_link(
            self._loop,
            host=self.cfg.mqtt_host,
            port=self.cfg.mqtt_port,
            username=self.cfg.sim_username,
            password=self.cfg.sim_password,
            on_message=self.on_control,
        )
        self.control.start()
        log(
            "trình giả lập chờ danh sách Xe ảo", broker=f"{self.cfg.mqtt_host}:{self.cfg.mqtt_port}"
        )
        try:
            while not stop.is_set():
                now = self.clock()
                self.tick(now)
                self._report(now)
                if self._to_start and not self._starting:
                    self._spawn(self._start_pending())
                with contextlib.suppress(TimeoutError):
                    await asyncio.wait_for(stop.wait(), timeout=self.cfg.tick_s)
        finally:
            links = [*self.links.values(), self.control]
            await asyncio.gather(*(asyncio.to_thread(link.stop) for link in links))
            log("trình giả lập dừng", xe=len(self.vehicles))
