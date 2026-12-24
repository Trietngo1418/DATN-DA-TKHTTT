"""Một Xe ảo: trạng thái và hành vi, không biết gì về MQTT (kiểm thử bằng thời gian truyền vào).

- Khởi động: khóa, đứng yên, gửi một bản tin ngay.
- Chu kỳ (FR-39): đang mở khóa hoặc chuyển động gửi 10 giây một lần, đỗ yên 5 phút; gửi ngay khi
  có sự kiện, khi bắt đầu chuyển động lúc đang khóa và sau mỗi lệnh.
- Đang có tuyến thì đi dọc tuyến với tốc độ theo Loại xe; Xe điện hao pin theo quãng đường.
- Xe đạp thường không có pin nên không gửi `battery_pct`.
- Kịch bản (story 3.5, AD-30) đổi hành vi qua `scenario`; mọi thay đổi chỉ tới backend qua bản tin.
- Tua nhanh: quãng đường mỗi bước nhân `pace`, tốc độ và gia tốc báo đi vẫn như chạy thường.
- Lái thử (21/12): khung lái từ màn lái của quản trị thay hẳn chuyển động tự chạy. Xe ảo nhận vị
  trí, tốc độ, gia tốc, góc nghiêng và sự kiện như cảm biến đọc được, gửi bản tin mỗi giây và gửi
  ngay khi có sự kiện. Không còn khung nào trong 10 giây hay nhận lệnh thôi lái thì Xe đứng yên.
"""

import random
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from sim import contract, geo
from sim.geo import Coord
from sim.routes import Route, RouteBook

G = 9.81
MOVING_KMH = 2.0
# Tốc độ chạy thường (km/h), dưới giới hạn mặc định FR-55 (scooter điện 15, xe đạp điện 25).
CRUISE_KMH = {"e_scooter": 13.0, "e_bike": 17.0, "bike": 12.0}
# Trần tốc độ khi chạy thường, để dao động ngẫu nhiên không thành vượt tốc độ giả.
MAX_KMH = {"e_scooter": 14.0, "e_bike": 22.0, "bike": 18.0}
# Hao pin theo quãng đường (%/km): tầm xa đầy pin 25 km và 40 km (fleet.schemas.FULL_RANGE_M).
DRAIN_PCT_PER_KM = {"e_scooter": 4.0, "e_bike": 2.5}
PARKED_TILT_DEG = 6.0
FALLEN_TILT_DEG = 85.0
ACK_MEMORY = 64
# Gia tốc dọc (m/s²) của phanh gấp, tăng tốc gấp; thiết bị thật phát hiện quanh ngưỡng này.
HARD_BRAKE_MS2 = -6.5
HARD_ACCEL_MS2 = 4.5
# Xe bị dắt, đẩy đi khi không có Chuyến: chậm, quãng ngắn nếu không có tuyến gần.
PUSHED_KMH = 6.0
PUSHED_M = 120.0
DEFAULT_LOW_BATTERY = 15
# Tua nhanh (màn giả lập): Xe đi nhanh gấp `pace` lần theo đồng hồ thật nhưng vẫn báo tốc độ thường,
# để chuyến liên cơ sở 35 phút xong trong vài phút mà không sinh cảnh báo quá tốc độ.
PACE_MAX = 10
FAST_INTERVAL_S = 2.0
# Lái thử: chu kỳ gửi khi đang lái, mốc coi như người lái đã rời màn, góc nghiêng coi như xe nằm.
MANUAL_INTERVAL_S = 1.0
MANUAL_TIMEOUT_S = 10.0
LYING_TILT_DEG = 60.0
# Hai khung cách nhau xa hơn mức này (m) thì không tính hao pin cho quãng đó.
MANUAL_MAX_STEP_M = 50.0
SCENARIOS = (
    "route",
    "pace",
    "battery_drop",
    "hard_brake",
    "hard_accel",
    "fall",
    "disconnect",
    "move_without_trip",
    "reset",
)


def _path(raw: Any) -> list[Coord] | None:
    """Đường gửi kèm kịch bản route: ít nhất hai điểm [kinh độ, vĩ độ] hợp lệ, sai thì bỏ qua."""
    if not isinstance(raw, list) or len(raw) < 2:
        return None
    out: list[Coord] = []
    for p in raw:
        if not (isinstance(p, list | tuple) and len(p) == 2):
            return None
        lon, lat = p
        if not all(isinstance(c, int | float) and not isinstance(c, bool) for c in (lon, lat)):
            return None
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            return None
        out.append((float(lon), float(lat)))
    return out


@dataclass
class Ride:
    route: Route
    cruise_kmh: float
    pos_m: float = 0.0


class VirtualVehicle:
    def __init__(
        self,
        *,
        code: str,
        device_code: str,
        vehicle_type: str,
        position: Coord,
        battery_pct: float | None,
        moving_interval_s: float,
        parked_interval_s: float,
        rng: random.Random,
        routes: RouteBook | None = None,
        auto_ride: bool = True,
        ride_delay_s: float = 5.0,
    ) -> None:
        self.code = code
        self.device_code = device_code
        self.vehicle_type = vehicle_type
        self.position = position
        self.battery: float | None = (
            None if vehicle_type == "bike" else float(100 if battery_pct is None else battery_pct)
        )
        self.moving_interval = timedelta(seconds=moving_interval_s)
        self.parked_interval = timedelta(seconds=parked_interval_s)
        self.rng = rng
        self.routes = routes
        self.auto_ride = auto_ride
        self.ride_delay = timedelta(seconds=ride_delay_s)

        self.lock = "locked"
        self.speed_kmh = 0.0
        self.heading = 0.0
        self.tilt_deg = PARKED_TILT_DEG
        self.accel = (0.0, 0.0, G)
        self.fallen = False
        self.ride: Ride | None = None
        self.ride_at: datetime | None = None
        self.pace = 1
        self.dense = False  # đi đúng tốc độ thật nhưng báo vị trí dày
        self.events: list[dict[str, Any]] = []
        # Gia tốc của phanh gấp / tăng tốc gấp chờ áp vào bước kế tiếp.
        self.impulse: float | None = None
        # Khởi động lại: gửi một bản tin ngay.
        self.send_now = True
        self.next_send: datetime | None = None
        self.last_step: datetime | None = None
        self.acks: dict[str, dict[str, Any]] = {}
        # Lái thử: lúc nhận khung lái gần nhất (None là không ai lái) và gia tốc dọc lớn nhất
        # (theo trị tuyệt đối) từ bản tin trước, để bản tin báo đúng đỉnh của cú phanh, cú vọt ga.
        self.manual_at: datetime | None = None
        self.manual_peak: float | None = None
        # Góc nghiêng lớn nhất từ lần gửi trước: đổ rồi dựng lại trong một giây vẫn vào bản tin.
        self.manual_tilt: float | None = None

    # --- trạng thái ---

    @property
    def electric(self) -> bool:
        return self.battery is not None

    @property
    def moving(self) -> bool:
        return self.speed_kmh > MOVING_KMH

    @property
    def running(self) -> bool:
        """ "Đang chạy" theo FR-39: đang mở khóa hoặc đang chuyển động."""
        return self.lock == "unlocked" or self.moving

    @property
    def manual(self) -> bool:
        return self.manual_at is not None

    def interval(self) -> timedelta:
        if self.manual:
            return timedelta(seconds=MANUAL_INTERVAL_S)
        if self.running and (self.pace > 1 or self.dense):
            # Tua nhanh thì 10 giây đã đi cả trăm mét: gửi dày hơn để xe không nhảy cóc trên bản đồ.
            return min(self.moving_interval, timedelta(seconds=FAST_INTERVAL_S))
        return self.moving_interval if self.running else self.parked_interval

    # --- vòng thời gian ---

    def step(self, now: datetime, *, can_send: bool = True) -> list[dict[str, Any]]:
        """Tiến thời gian tới `now`; trả các bản tin cần gửi (0 hoặc 1).

        `can_send=False` (Xe đang mất kết nối): vẫn di chuyển, giữ lại việc cần gửi tới khi nối.
        """
        dt = (now - self.last_step).total_seconds() if self.last_step else 0.0
        self.last_step = now
        was_moving = self.moving
        if self.manual_at is not None and (now - self.manual_at).total_seconds() > (
            MANUAL_TIMEOUT_S
        ):
            self.end_drive(now)
        if self.manual:
            # Người lái điều khiển: không tự chạy, không tự chọn tuyến sau khi mở khóa.
            self.ride_at = None
            self.ride = None
        else:
            if self.ride_at is not None and now >= self.ride_at:
                self.ride_at = None
                self.start_auto_ride()
            self._advance(max(dt, 0.0))
        if not was_moving and self.moving and self.lock == "locked":
            # Bắt đầu chuyển động lúc đang khóa: gửi ngay (AD-6), không chờ chu kỳ 5 phút.
            self.send_now = True
        if not can_send:
            return []
        if self.next_send is not None and self.running and self.next_send > now + self.interval():
            self.next_send = now + self.interval()
        if self.send_now or self.events or self.next_send is None or now >= self.next_send:
            latest, tilt = self.accel, self.tilt_deg
            if self.manual_peak is not None:
                self.accel = (round(self.manual_peak, 3), self.accel[1], G)
                self.manual_peak = None
            if self.manual_tilt is not None:
                self.tilt_deg = max(self.tilt_deg, self.manual_tilt)
                self.manual_tilt = None
            payload = self.telemetry(now)
            self.accel, self.tilt_deg = latest, tilt
            self.events = []
            self.send_now = False
            self.next_send = now + self.interval()
            return [payload]
        return []

    def _advance(self, dt: float) -> None:
        self._move(dt)
        if self.impulse is not None:
            ax, self.impulse = self.impulse, None
            if ax < 0:
                self.speed_kmh = round(self.speed_kmh * 0.4, 1)
            elif self.ride is not None:
                self.speed_kmh = min(MAX_KMH[self.vehicle_type], self.speed_kmh + 6.0)
            self.accel = (ax, self.accel[1], G)

    def _move(self, dt: float) -> None:
        r = self.ride
        if r is not None and self.electric and (self.battery or 0) <= 0:
            self.stop()
            r = None
        if r is None or dt <= 0:
            if r is None:
                self.speed_kmh = 0.0
                self.accel = (0.0, round(self.rng.gauss(0, 0.05), 3), G)
                self.tilt_deg = FALLEN_TILT_DEG if self.fallen else PARKED_TILT_DEG
            return
        remaining = r.route.length_m - r.pos_m
        target = r.cruise_kmh if remaining > 15 else max(3.0, r.cruise_kmh * remaining / 15)
        cap = max(MAX_KMH[self.vehicle_type], r.cruise_kmh)
        new = min(cap, max(0.0, target + self.rng.uniform(-1.2, 1.2)))
        ax = max(-3.0, min(3.0, (new - self.speed_kmh) / 3.6 / dt))
        dist = (self.speed_kmh + new) / 2 / 3.6 * dt * self.pace
        r.pos_m += dist
        self.position, self.heading = r.route.at(r.pos_m)
        self.speed_kmh = new
        self.accel = (round(ax, 3), round(self.rng.gauss(0, 0.3), 3), G)
        self.tilt_deg = abs(self.rng.gauss(0, 2.5))
        if self.electric:
            drain = DRAIN_PCT_PER_KM[self.vehicle_type] * dist / 1000
            self.battery = max(0.0, (self.battery or 0) - drain)
        if r.pos_m >= r.route.length_m:
            self.stop()

    # --- hành vi ---

    def start_ride(self, route: Route, cruise_kmh: float | None = None) -> None:
        base = cruise_kmh or CRUISE_KMH[self.vehicle_type]
        self.fallen = False
        self.ride = Ride(route.from_here(self.position), base * self.rng.uniform(0.9, 1.1))

    def start_auto_ride(self) -> bool:
        # Đã có tuyến (backend gửi tuyến tới bãi đích ngay sau khi mở) thì không chọn tuyến khác.
        if self.routes is None or self.lock != "unlocked" or self.ride is not None:
            return False
        route = self.routes.pick(self.position, self.vehicle_type, self.rng)
        if route is None:
            return False
        self.start_ride(route)
        return True

    def stop(self) -> None:
        self.ride = None
        self.speed_kmh = 0.0

    def _event(self, kind: str, now: datetime) -> None:
        # Sự kiện vào mảng `events` của bản tin kế tiếp; `step` gửi ngay khi có sự kiện.
        self.events.append(
            {
                "kind": kind,
                "ts": contract.iso(now),
                "lat": round(self.position[1], 7),
                "lon": round(self.position[0], 7),
            }
        )

    # --- lái thử ---

    def drive(self, frame: contract.DriveFrame, now: datetime) -> None:
        """Áp một khung lái: Xe ở đúng chỗ, đúng tư thế người lái thấy trên màn."""
        first = self.manual_at is None
        self.manual_at = now
        self.ride = None
        self.ride_at = None
        new = (frame.lon, frame.lat)
        if self.electric and not first:
            step = geo.distance_m(self.position, new)
            if step <= MANUAL_MAX_STEP_M:
                drain = DRAIN_PCT_PER_KM[self.vehicle_type] * step / 1000
                self.battery = max(0.0, (self.battery or 0) - drain)
        self.position = new
        self.heading = frame.heading
        self.speed_kmh = frame.speed_kmh
        if self.manual_peak is None or abs(frame.ax) > abs(self.manual_peak):
            self.manual_peak = frame.ax
        self.accel = (round(frame.ax, 3), round(frame.ay, 3), G)
        self.tilt_deg = frame.tilt_deg
        if self.manual_tilt is None or frame.tilt_deg > self.manual_tilt:
            self.manual_tilt = frame.tilt_deg
        lying = frame.tilt_deg >= LYING_TILT_DEG
        if lying and not self.fallen:
            # Vừa nằm hẳn xuống: báo góc nằm ngay để Cảnh báo đổ xe mở lúc đó.
            self.send_now = True
        self.fallen = lying
        for kind in frame.events:
            self._event(kind, now)
        if first:
            self.send_now = True

    def place(self, at: tuple[float, float]) -> None:
        """Xe được dời bằng tay: đứng yên ở chỗ mới và báo vị trí ngay."""
        self.manual_at = None
        self.manual_peak = None
        self.manual_tilt = None
        self.ride_at = None
        self.stop()
        self.position = at
        self.accel = (0.0, 0.0, G)
        self.send_now = True

    def end_drive(self, now: datetime) -> bool:
        """Đứng yên tại chỗ: thôi lái, hoặc Xe vừa mở khóa đang chờ người thuê tự lái (không tự chọn
        tuyến). Đang nằm thì vẫn nằm. Trả False khi Xe vốn đã đứng yên."""
        if self.manual_at is None:
            if self.ride is None and self.ride_at is None:
                return False
            self.ride_at = None
            self.stop()
            self.send_now = True
            return True
        self.manual_at = None
        self.manual_peak = None
        self.manual_tilt = None
        self.ride = None
        self.ride_at = None
        self.speed_kmh = 0.0
        self.accel = (0.0, 0.0, G)
        self.fallen = self.tilt_deg >= LYING_TILT_DEG
        self.tilt_deg = FALLEN_TILT_DEG if self.fallen else PARKED_TILT_DEG
        self.send_now = True
        return True

    def scenario(self, name: str, params: dict[str, Any], now: datetime) -> bool:
        """Đổi hành vi theo kịch bản (trừ `disconnect`, do `Fleet` ngắt client). Trả False khi
        kịch bản không áp được cho Xe này (ví dụ tụt pin xe đạp, không có tuyến)."""
        if name == "route":
            route = None
            wanted, to, path = params.get("route"), params.get("to"), _path(params.get("path"))
            if path is not None:
                # Đường app vẽ cho Chuyến: Xe chạy đúng đường người thuê thấy trên bản đồ.
                route = Route("chuyen", path, end=to if isinstance(to, str) else "")
            elif self.routes is not None:
                if isinstance(wanted, str):
                    route = self.routes.by_name.get(wanted)
                elif isinstance(to, str):
                    route = self.routes.toward(self.position, self.vehicle_type, to)
                else:
                    route = self.routes.pick(self.position, self.vehicle_type, self.rng)
            if route is None:
                return False
            # Tuyến gửi tới trong 5 giây đầu sau khi mở khóa thay cho tuyến tự chọn.
            self.ride_at = None
            self.start_ride(route)
        elif name == "pace":
            factor = params.get("factor", PACE_MAX)
            if (
                not isinstance(factor, int)
                or isinstance(factor, bool)
                or not 1 <= factor <= PACE_MAX
            ):
                return False
            self.pace = factor
            self.dense = params.get("dense") is True
        elif name == "battery_drop":
            if not self.electric:
                return False
            pct = params.get("battery_pct", DEFAULT_LOW_BATTERY)
            if not isinstance(pct, int | float):
                return False
            self.battery = float(min(max(pct, 0), 100))
        elif name in ("hard_brake", "hard_accel"):
            self.impulse = HARD_BRAKE_MS2 if name == "hard_brake" else HARD_ACCEL_MS2
            self._event(name, now)
        elif name == "fall":
            self.ride_at = None
            self.stop()
            self.fallen = True
            self.tilt_deg = FALLEN_TILT_DEG
            self._event("fall", now)
        elif name == "move_without_trip":
            route = None
            if self.routes is not None:
                route = self.routes.pick(self.position, self.vehicle_type, self.rng)
            if route is None:
                heading = self.rng.uniform(0, 360)
                route = Route("pushed", [self.position, geo.move(self.position, heading, PUSHED_M)])
            self.ride_at = None
            self.start_ride(route, PUSHED_KMH)
        elif name == "reset":
            self.manual_at = None
            self.manual_peak = None
            self.manual_tilt = None
            self.ride_at = None
            self.pace = 1
            self.dense = False
            self.stop()
            self.fallen = False
            self.impulse = None
            self.tilt_deg = PARKED_TILT_DEG
        else:
            return False
        self.send_now = True
        return True

    def handle_cmd(self, raw: bytes, now: datetime) -> dict[str, Any] | None:
        """Thực hiện `cmd`; trả `ack` cần gửi. Lệnh quá hạn hay sai định dạng thì bỏ (None).

        Lệnh nhận lại (QoS 1 gửi trùng) trả đúng `ack` cũ, không làm lại.
        """
        cmd = contract.parse_cmd(raw)
        if cmd is None:
            return None
        if cmd.cmd_id in self.acks:
            return self.acks[cmd.cmd_id]
        if cmd.expires_at <= now:
            return None
        if cmd.kind == "lock":
            self.lock = "locked"
            self.ride_at = None
            self.stop()
        elif cmd.kind == "unlock":
            self.lock = "unlocked"
            if self.auto_ride and self.ride is None:
                self.ride_at = now + self.ride_delay
        ack = contract.ack_payload(cmd.cmd_id, self.lock, now)
        self.acks[cmd.cmd_id] = ack
        while len(self.acks) > ACK_MEMORY:
            self.acks.pop(next(iter(self.acks)))
        # Sau mỗi lệnh gửi một bản tin mới (lệnh còi dùng để lấy vị trí mới khi trả xe).
        self.send_now = True
        return ack

    def telemetry(self, now: datetime) -> dict[str, Any]:
        p: dict[str, Any] = {
            "v": contract.VERSION,
            "ts": contract.iso(now),
            "lat": round(self.position[1], 7),
            "lon": round(self.position[0], 7),
            "speed_kmh": round(self.speed_kmh, 1),
            "lock": self.lock,
            "accel": {"x": self.accel[0], "y": self.accel[1], "z": self.accel[2]},
            "tilt_deg": round(self.tilt_deg, 1),
            "events": list(self.events),
        }
        if self.electric:
            p["battery_pct"] = int(round(self.battery or 0))
        return p
