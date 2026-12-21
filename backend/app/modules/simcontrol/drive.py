"""Lái thử (21/12): Quản trị viên lái một scooter ảo ở Cơ sở N trong cảnh 3D, dữ liệu đi như thật.

Trình duyệt gửi khung lái (vị trí, hướng, tốc độ, gia tốc dọc và ngang, góc nghiêng, sự kiện) khoảng
4 lần mỗi giây. Backend kiểm khung rồi publish `sim/control/drive`; Trình giả lập áp khung vào Xe ảo
và gửi bản tin `telemetry` bằng khóa của Xe như thiết bị thật. Phanh gấp, tăng tốc gấp, đổ xe vì thế
đi qua đúng đường nhận bản tin (`fleet.device`, `fleet.driving`), Điểm lái và Cảnh báo đổ xe (học
máy chấm góc nghiêng, `ml.live`) là thật. Không ghi CSDL ở đây.

Ngưỡng màn lái dùng để vẽ vạch và quyết khi nào báo sự kiện:
- phanh gấp, tăng tốc gấp: gia tốc dọc −6,5 / +4,5 m/s², cùng số với kịch bản của Trình giả lập
  (`simulator/sim/vehicle.py`, `docs/api/device-contract.md`);
- đổ: góc nghiêng mô hình bất thường coi là quá mức bình thường (phân vị 99 của dữ liệu học, đặc
  trưng `max_tilt_deg`). Chưa nạp được mô hình thì 20°.

Phiên lái gắn với người lái (tài khoản và mã phiên trình duyệt tạo): người khác lái cùng Xe trong 10
giây sau khung cuối thì bị từ chối. Khung nhảy vị trí quá 40 km/h bị bỏ; mỗi loại sự kiện tối đa một
lần mỗi giây. Không lái Xe đang bảo trì, Xe đang trong Chuyến của người thuê khác tài khoản demo.
"""

import logging
import math
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import AlertStatus, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Campus
from app.modules.fleet import driving
from app.modules.fleet.models import Alert, Vehicle
from app.modules.simcontrol import service
from app.modules.trips.models import Trip

log = logging.getLogger(__name__)

DRIVE_TOPIC = service.CONTROL_PREFIX + "drive"
DRIVE_END_TOPIC = service.CONTROL_PREFIX + "drive_end"
DRIVE_EVENTS = ("hard_brake", "hard_accel", "fall")
HARD_BRAKE_MS2 = -6.5
HARD_ACCEL_MS2 = 4.5
FALL_TILT_FALLBACK = 20.0
# Lái được trong bán kính này quanh tâm Cơ sở N (gồm ký túc xá bên kia rạch).
CAMPUS = "N"
RADIUS_M = 700.0
# Hai khung cùng Xe gần hơn mốc này thì bỏ khung sau (trình duyệt gửi 4 lần mỗi giây).
MIN_GAP = timedelta(milliseconds=100)
# Mã thiết bị và tâm Cơ sở nhớ trong bộ nhớ, hỏi lại CSDL sau mốc này.
CACHE_TTL = timedelta(seconds=60)
EARTH_M = 6_371_008.8
# Người khác lái cùng Xe trong mốc này sau khung cuối của phiên đang có thì bị từ chối.
BUSY_TTL = timedelta(seconds=10)
# Khung suy ra tốc độ quá mốc này so với khung nhận trước bị bỏ (cùng mốc nhảy GPS của scooter).
JUMP_KMH = 40.0
JUMP_MIN_DT_S = 0.25
JUMP_SLACK_M = 1.0
# Mỗi loại sự kiện tối đa một lần trong mốc này.
EVENT_GAP = timedelta(seconds=1)
# Chuyến trên Xe lái thử phải của tài khoản demo này (người trình bày thuê rồi quản trị lái).
DEMO_RENTER = "lananh.nguyen@st.ueh.edu.vn"


@dataclass(frozen=True, slots=True)
class Frame:
    lon: float
    lat: float
    heading: float
    speed_kmh: float
    ax: float
    ay: float
    tilt_deg: float
    events: tuple[str, ...] = ()

    def payload(self) -> dict[str, Any]:
        return {
            "lon": round(self.lon, 7),
            "lat": round(self.lat, 7),
            "heading": round(self.heading % 360, 1),
            "speed_kmh": round(self.speed_kmh, 1),
            "ax": round(self.ax, 2),
            "ay": round(self.ay, 2),
            "tilt_deg": round(self.tilt_deg, 1),
            "events": list(self.events),
        }


@dataclass(slots=True)
class _Session:
    device_code: str
    checked_at: datetime
    owner: uuid.UUID
    sid: str
    started_at: datetime
    last_frame_at: datetime | None = None
    last_pos: tuple[float, float] | None = None
    last_event_at: dict[str, datetime] = field(default_factory=dict)
    frames: int = 0

    def seen_at(self) -> datetime:
        return self.last_frame_at or self.started_at


@dataclass(slots=True)
class _State:
    sessions: dict[str, _Session] = field(default_factory=dict)
    center: tuple[float, float] | None = None
    center_at: datetime | None = None


_state = _State()


def reset() -> None:
    """Quên phiên lái và tâm Cơ sở (kiểm thử)."""
    global _state
    _state = _State()


def distance_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_M * math.asin(math.sqrt(a))


async def _center(session: AsyncSession) -> tuple[float, float]:
    now = clock.now()
    if _state.center is not None and _state.center_at and now - _state.center_at < CACHE_TTL:
        return _state.center
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Campus.center))
    row = (
        await session.execute(select(func.ST_X(geom), func.ST_Y(geom)).where(Campus.code == CAMPUS))
    ).one()
    _state.center, _state.center_at = (float(row[0]), float(row[1])), now
    return _state.center


def _err(err: str, message: str, status: int, **details: Any) -> AppError:
    return AppError(err, message, status_code=status, details=details)


@dataclass(frozen=True, slots=True)
class _Row:
    id: uuid.UUID
    code: str
    device_code: str
    vehicle_type: str
    is_simulated: bool
    status: str
    battery_pct: int
    lock_state: str | None
    lon: float | None
    lat: float | None


async def _vehicle(session: AsyncSession, code: str) -> _Row:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    row = (
        await session.execute(
            select(
                Vehicle.id,
                Vehicle.code,
                Vehicle.device_code,
                Vehicle.vehicle_type,
                Vehicle.is_simulated,
                Vehicle.status,
                Vehicle.battery_pct,
                Vehicle.lock_state,
                func.ST_X(geom),
                func.ST_Y(geom),
            ).where(Vehicle.code == code)
        )
    ).first()
    if row is None:
        raise _err("VEHICLE_NOT_FOUND", "vehicle not found", 404, code=code)
    r = _Row(*row)
    if not r.is_simulated:
        raise _err("VEHICLE_NOT_SIMULATED", "only simulated vehicles can be driven", 409, code=code)
    if r.vehicle_type != VehicleType.E_SCOOTER.value:
        raise _err("DRIVE_SCOOTER_ONLY", "only e-scooters can be driven", 422, code=code)
    return r


async def _blocked(session: AsyncSession, v: _Row) -> str | None:
    """Mã lý do không lái được Xe lúc này, hoặc None."""
    if v.status == VehicleStatus.MAINTENANCE.value:
        return "DRIVE_MAINTENANCE"
    email = (
        await session.execute(
            select(UserAccount.email)
            .join(Trip, Trip.renter_id == UserAccount.id)
            .where(Trip.vehicle_id == v.id, Trip.ended_at.is_(None))
        )
    ).scalar_one_or_none()
    if email is not None and email != DEMO_RENTER:
        return "DRIVE_TRIP_OTHER"
    return None


async def _in_area(session: AsyncSession, lon: float, lat: float) -> bool:
    c = await _center(session)
    return distance_m(c[0], c[1], lon, lat) <= RADIUS_M


async def fall_tilt_deg(session: AsyncSession) -> float:
    """Góc nghiêng mô hình bất thường coi là vượt mức bình thường (phân vị 99 của dữ liệu học)."""
    from app.ml import live

    try:
        loaded = await live.ensure(session, "anomaly")
    except Exception:  # noqa: BLE001 — mô hình hỏng thì màn lái vẫn chạy với ngưỡng mặc định
        log.warning("drive fall tilt from model failed", exc_info=True)
        loaded = None
    p99 = (loaded.artifact.get("normal_p99") or {}) if loaded is not None else {}
    value = p99.get("max_tilt_deg") if isinstance(p99, dict) else None
    if isinstance(value, int | float) and 5 <= value <= 80:
        return round(float(value), 1)
    return FALL_TILT_FALLBACK


@dataclass(frozen=True, slots=True)
class TripScore:
    id: uuid.UUID
    started_at: datetime
    score: int
    counts: dict[str, int]


@dataclass(frozen=True, slots=True)
class DriveInfo:
    code: str
    status: str
    battery_pct: int
    lock: str | None
    lon: float | None
    lat: float | None
    in_area: bool
    speed_limit_kmh: int
    hard_brake_ms2: float
    hard_accel_ms2: float
    fall_tilt_deg: float
    weights: dict[str, int]
    trip: TripScore | None
    open_alerts: list[str]
    driving: bool
    blocked: str | None


async def info(session: AsyncSession, vehicle_code: str) -> DriveInfo:
    """Mọi thứ màn lái cần: Xe, ngưỡng, điểm trừ, Chuyến đang mở với Điểm lái tạm tính, Cảnh báo
    đang mở của Xe. Màn lái hỏi lại vài giây một lần để thấy điểm và Cảnh báo đổi theo cách lái."""
    code = vehicle_code.strip().upper()
    v = await _vehicle(session, code)
    in_area = v.lon is not None and v.lat is not None and await _in_area(session, v.lon, v.lat)
    weights = await driving.current_weights(session)
    trip = (
        await session.execute(
            select(Trip.id, Trip.started_at).where(Trip.vehicle_id == v.id, Trip.ended_at.is_(None))
        )
    ).first()
    score = None
    if trip is not None:
        counts = await driving.counts(session, v.id, trip.started_at, None)
        score = TripScore(trip.id, trip.started_at, driving.compute_score(counts, weights), counts)
    alerts = (
        (
            await session.execute(
                select(Alert.kind)
                .where(Alert.vehicle_id == v.id, Alert.status != AlertStatus.RESOLVED.value)
                .order_by(Alert.opened_at)
            )
        )
        .scalars()
        .all()
    )
    return DriveInfo(
        code=v.code,
        status=v.status,
        battery_pct=v.battery_pct,
        lock=v.lock_state,
        lon=v.lon,
        lat=v.lat,
        in_area=in_area,
        speed_limit_kmh=await catalog_settings.get(session, "speed_limit_kmh_e_scooter"),
        hard_brake_ms2=HARD_BRAKE_MS2,
        hard_accel_ms2=HARD_ACCEL_MS2,
        fall_tilt_deg=await fall_tilt_deg(session),
        weights={k: weights.get(k, 0) for k in DRIVE_EVENTS},
        trip=score,
        open_alerts=list(dict.fromkeys(alerts)),
        driving="manual" in service.current_status().active.get(v.code, []),
        blocked=await _blocked(session, v),
    )


def _need_broker() -> None:
    if not mqtt_port.connected():
        raise _err("MQTT_UNAVAILABLE", "backend is not connected to the broker", 503)


def _busy(code: str) -> AppError:
    return _err("DRIVE_BUSY", "another session is driving this vehicle", 409, code=code)


def _owned(s: _Session, owner: uuid.UUID, sid: str) -> bool:
    return s.owner == owner and s.sid == sid


async def _session_for(session: AsyncSession, code: str, owner: uuid.UUID, sid: str) -> _Session:
    """Phiên lái của người gọi. Phiên của người khác còn mới thì 409; cũ quá 10 giây thì thay."""
    now = clock.now()
    s = _state.sessions.get(code)
    if s is not None and not _owned(s, owner, sid):
        if now - s.seen_at() < BUSY_TTL:
            raise _busy(code)
        s = None
    if s is not None and now - s.seen_at() >= BUSY_TTL:
        # Lâu không có khung: quên vị trí cũ, khung kế không bị coi là nhảy.
        s.last_pos = None
    if s is None or now - s.checked_at >= CACHE_TTL:
        v = await _vehicle(session, code)
        reason = await _blocked(session, v)
        if reason is not None:
            raise _err(reason, "vehicle cannot be driven now", 409, code=code)
        if s is None:
            s = _Session(v.device_code, now, owner, sid, now)
            _state.sessions[code] = s
        else:
            s.device_code, s.checked_at = v.device_code, now
    return s


def _jumped(s: _Session, frame: Frame, now: datetime) -> bool:
    if s.last_pos is None or s.last_frame_at is None:
        return False
    dt = max((now - s.last_frame_at).total_seconds(), JUMP_MIN_DT_S)
    moved = distance_m(s.last_pos[0], s.last_pos[1], frame.lon, frame.lat)
    return moved > JUMP_KMH / 3.6 * dt + JUMP_SLACK_M


async def send_frame(
    session: AsyncSession, vehicle_code: str, frame: Frame, owner: uuid.UUID, sid: str
) -> bool:
    """Kiểm rồi publish một khung lái. Trả False khi bỏ khung: tới quá sát khung trước, hay vị trí
    nhảy xa hơn tốc độ cho phép."""
    code = vehicle_code.strip().upper()
    s = await _session_for(session, code, owner, sid)
    if not await _in_area(session, frame.lon, frame.lat):
        raise _err("DRIVE_OUT_OF_AREA", "frame is outside campus N", 422, code=code)
    now = clock.now()
    if _jumped(s, frame, now):
        log.info("sim drive frame jumped", extra={"code": code})
        return False
    events = tuple(
        k for k in frame.events if k not in s.last_event_at or now - s.last_event_at[k] >= EVENT_GAP
    )
    if s.last_frame_at is not None and now - s.last_frame_at < MIN_GAP and not events:
        return False
    _need_broker()
    for k in events:
        s.last_event_at[k] = now
    frame = Frame(
        frame.lon,
        frame.lat,
        frame.heading,
        frame.speed_kmh,
        frame.ax,
        frame.ay,
        frame.tilt_deg,
        events,
    )
    s.last_frame_at = now
    s.last_pos = (frame.lon, frame.lat)
    s.frames += 1
    msg = {
        "v": 1,
        "id": str(uuid.uuid4()),
        "at": now.isoformat(),
        "code": code,
        "device_code": s.device_code,
        "frame": frame.payload(),
    }
    # Khung có sự kiện đi QoS 1 (Trình giả lập bỏ tin trùng theo `id`); khung thường QoS 0.
    mqtt_port.publisher().publish(DRIVE_TOPIC, mqtt_port.encode(msg), qos=1 if events else 0)
    if s.frames == 1 or events:
        log.info("sim drive frame", extra={"code": code, "events": list(events)})
    return True


async def end(session: AsyncSession, vehicle_code: str, owner: uuid.UUID, sid: str) -> None:
    """Thôi lái: Xe ảo đứng yên tại chỗ. Gửi cả khi backend không nhớ phiên (tiến trình khởi động
    lại giữa chừng); Xe không đang lái thì Trình giả lập bỏ qua. Phiên của người khác còn mới thì
    409, không cắt ngang người đang lái."""
    code = vehicle_code.strip().upper()
    now = clock.now()
    s = _state.sessions.get(code)
    if s is not None and not _owned(s, owner, sid) and now - s.seen_at() < BUSY_TTL:
        raise _busy(code)
    device_code = s.device_code if s is not None else (await _vehicle(session, code)).device_code
    _need_broker()
    msg = {
        "v": 1,
        "id": str(uuid.uuid4()),
        "at": now.isoformat(),
        "code": code,
        "device_code": device_code,
    }
    mqtt_port.publisher().publish(DRIVE_END_TOPIC, mqtt_port.encode(msg), qos=1)
    _state.sessions.pop(code, None)
    log.info("sim drive end", extra={"code": code})
