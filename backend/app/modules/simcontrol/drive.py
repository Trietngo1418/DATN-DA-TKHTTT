"""Lái xe trong app (22/12): Người thuê tự lái scooter ảo của Chuyến mình đang đi ở Cơ sở N trong
cảnh 3D, dữ liệu đi như thật. Quản trị viên và nhân viên thấy Xe chạy trên bản đồ như mọi Xe
khác.

Trình duyệt gửi khung lái (vị trí, hướng, tốc độ, gia tốc dọc và ngang, góc nghiêng, sự kiện)
khoảng 4 lần mỗi giây. Backend kiểm khung rồi publish `sim/control/drive`; Trình giả lập áp
khung vào Xe ảo và gửi bản tin `telemetry` bằng khóa của Xe như thiết bị thật. Phanh gấp, tăng
tốc gấp, đổ xe vì thế đi qua đúng đường nhận bản tin (`fleet.device`, `fleet.driving`), Điểm lái
và Cảnh báo đổ xe (học máy chấm góc nghiêng, `ml.live`) là thật. Không ghi CSDL ở đây.

Ngưỡng màn lái dùng để vẽ vạch và quyết khi nào báo sự kiện: - phanh gấp, tăng tốc gấp: gia tốc
dọc −6,5 / +4,5 m/s², cùng số với kịch bản của Trình giả lập (`simulator/sim/vehicle.py`,
`docs/api/device-contract.md`); - đổ: góc nghiêng mô hình bất thường coi là quá mức bình thường
(phân vị 99 của dữ liệu học, đặc trưng `max_tilt_deg`). Chưa nạp được mô hình thì 20°.

Phiên lái gắn với người lái (tài khoản và mã phiên trình duyệt tạo): người khác lái cùng Xe
trong 10 giây sau khung cuối thì bị từ chối (mở game ở hai máy cùng lúc). Khung nhảy vị trí quá
60 km/h bị bỏ; mỗi loại sự kiện tối đa một lần mỗi giây. Xe luôn là Xe của Chuyến đang mở của
người gọi.

Lái chung (23/12): mỗi khung trả về tư thế mới nhất của những người khác đang lái ở Cơ sở N, để
cảnh 3D vẽ được họ. Chỉ kèm mã Xe, không kèm tên người lái. Tư thế nằm trong bộ nhớ, không ghi
CSDL."""

import logging
import math
import uuid
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import AlertStatus, DrivingEventKind, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.catalog import service as catalog_service
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Campus
from app.modules.fleet import driving
from app.modules.fleet.models import Alert, Vehicle
from app.modules.simcontrol import service
from app.modules.simcontrol.npc_marks import is_npc_id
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
CACHE_TTL = timedelta(seconds=15)
EARTH_M = 6_371_008.8
# Người khác lái cùng Xe trong mốc này sau khung cuối của phiên đang có thì bị từ chối.
BUSY_TTL = timedelta(seconds=10)
# Khung suy ra tốc độ quá mốc này so với khung nhận trước bị bỏ (mọi xe lái được đều chậm hơn).
JUMP_KMH = 60.0
JUMP_MIN_DT_S = 0.25
# Mạng khựng rồi khung dồn tới sát nhau: xe chạy hết tốc độ vẫn không bị coi là nhảy.
JUMP_SLACK_M = 12.0
# Mỗi loại sự kiện tối đa một lần trong mốc này.
EVENT_GAP = timedelta(seconds=1)
# Khung đầu của phiên phải ở gần chỗ Xe báo lần cuối: không dịch thẳng Xe vào bãi được.
FIRST_SLACK_M = 40.0
# Khung còn trên đường khi người lái vừa thôi: bỏ, không mở lại phiên.
ENDED_TTL = timedelta(seconds=2)
# Số mã sự kiện gần nhất nhớ trong phiên để bỏ lần gửi lại.
SEEN_EVENTS = 60
# Người lái không gửi khung quá mốc này thì người khác thôi thấy.
OTHERS_TTL = timedelta(seconds=5)
MAX_OTHERS = 12
# Người lái rời màn giữa chừng: Xe vẫn đứng đó cho người khác thấy và tránh, tới khi có người lái
# tiếp.
LEFT_TTL = timedelta(minutes=30)
MAX_LEFT = 20
# CSDL nói Xe đã ở chỗ khác quá mốc này (khách mô phỏng thuê, quản trị viên kéo đi) thì quên chỗ cũ.
LEFT_MOVED_M = 3.0
LEFT_CHECK = timedelta(seconds=3)
# Tâm hai scooter gần nhau hơn mốc này là chồng lên nhau trong một ô.
# Xe đạp ra khỏi ranh giới Cơ sở N quá chừng này (m) là đang đi ngoài phố, không còn trong cảnh 3D.
CAMPUS_EDGE_M = 120
CLASH_M = 0.5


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
    event_ids: tuple[str, ...] = ()
    # Người lái đã xuống xe, đang đi bộ: kinh độ, vĩ độ, hướng nhìn. Chỉ dùng cho lái chung.
    walker: tuple[float, float, float] | None = None
    # Số lần đã vẫy tay từ đầu phiên.
    waves: int = 0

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
    seen_events: list[str] = field(default_factory=list)
    origin: tuple[float, float] | None = None
    frames: int = 0
    pose: Frame | None = None
    pose_at: datetime | None = None

    def seen_at(self) -> datetime:
        return self.last_frame_at or self.started_at


@dataclass(slots=True)
class _State:
    sessions: dict[str, _Session] = field(default_factory=dict)
    ended: dict[tuple[str, str], datetime] = field(default_factory=dict)
    center: tuple[float, float] | None = None
    center_at: datetime | None = None
    # Xe bỏ lại giữa chừng: tư thế cuối, và lần cuối đối chiếu với CSDL.
    left: dict[str, tuple[Frame, datetime]] = field(default_factory=dict)
    left_checked: datetime | None = None
    # Loại xe theo mã Xe đã từng lái, để máy người khác vẽ đúng xe.
    kinds: dict[str, str] = field(default_factory=dict)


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
    return r


async def my_vehicle(session: AsyncSession, renter: uuid.UUID) -> str:
    """Mã Xe của Chuyến đang mở của Người thuê; không có Chuyến thì 404."""
    code = await session.scalar(
        select(Vehicle.code)
        .join(Trip, Trip.vehicle_id == Vehicle.id)
        .where(Trip.renter_id == renter, Trip.ended_at.is_(None))
    )
    if code is None:
        raise _err("TRIP_NOT_FOUND", "no open trip", 404)
    return code


async def _blocked(session: AsyncSession, v: _Row, renter: uuid.UUID) -> str | None:
    """Mã lý do Người thuê không lái được Xe lúc này, hoặc None. Xe vừa hết Chuyến của họ (khung tới
    trễ sau khi khóa) thì không nhận nữa. Báo hỏng nặng giữa Chuyến đưa Xe sang bảo trì (FR-42)
    nhưng Chuyến còn mở: họ vẫn phải đưa Xe tới Bãi mới trả được (FR-13)."""
    mine = await session.scalar(
        select(Trip.id).where(
            Trip.vehicle_id == v.id, Trip.renter_id == renter, Trip.ended_at.is_(None)
        )
    )
    if mine is not None:
        return None
    if v.status == VehicleStatus.MAINTENANCE.value:
        return "DRIVE_MAINTENANCE"
    return "DRIVE_TRIP_OTHER"


async def _in_area(session: AsyncSession, lon: float, lat: float) -> bool:
    c = await _center(session)
    return distance_m(c[0], c[1], lon, lat) <= RADIUS_M


async def _stays_home(session: AsyncSession, v: _Row) -> bool:
    """Chuyến đang mở của Xe đi tới một Bãi trong Cơ sở N. Cảnh 3D chỉ dựng Cơ sở N, nên xe đạp,
    xe đạp điện sang Cơ sở khác vẫn tự chạy. Xe đang tự chạy ngoài phố mà đổi nơi đến về lại Cơ
    sở N thì chạy tiếp cho tới nơi."""
    goal = await session.scalar(
        select(Trip.destination_station_id).where(Trip.vehicle_id == v.id, Trip.ended_at.is_(None))
    )
    at = await catalog_service.station_point(session, goal) if goal is not None else None
    if at is not None and not await _in_area(session, *at):
        return False
    if v.vehicle_type == VehicleType.E_SCOOTER.value or v.lon is None or v.lat is None:
        return True
    return await catalog_service.near_operating_zone(
        session, VehicleType.E_SCOOTER, v.lon, v.lat, CAMPUS_EDGE_M
    )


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
    zone: list[list[tuple[float, float]]]
    speed_limit_kmh: int
    hard_brake_ms2: float
    hard_accel_ms2: float
    fall_tilt_deg: float
    weights: dict[str, int]
    trip: TripScore | None
    open_alerts: list[str]
    driving: bool
    blocked: str | None


async def info(session: AsyncSession, vehicle_code: str, renter: uuid.UUID) -> DriveInfo:
    """Mọi thứ màn lái cần: Xe, ngưỡng, điểm trừ, Chuyến đang mở với Điểm lái tạm tính, Cảnh báo
    đang mở của Xe. Màn lái hỏi lại vài giây một lần để thấy điểm và Cảnh báo đổi theo cách lái."""
    code = vehicle_code.strip().upper()
    v = await _vehicle(session, code)
    in_area = (
        v.lon is not None
        and v.lat is not None
        and await _in_area(session, v.lon, v.lat)
        and await _stays_home(session, v)
    )
    kind = VehicleType(v.vehicle_type)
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
        zone=await catalog_service.operating_rings(session, kind),
        speed_limit_kmh=await catalog_settings.get(session, f"speed_limit_kmh_{kind.value}"),
        hard_brake_ms2=HARD_BRAKE_MS2,
        hard_accel_ms2=HARD_ACCEL_MS2,
        fall_tilt_deg=await fall_tilt_deg(session),
        weights={k: weights.get(k, 0) for k in (*DRIVE_EVENTS, DrivingEventKind.OVERSPEED)},
        trip=score,
        open_alerts=list(dict.fromkeys(alerts)),
        driving="manual" in service.current_status().active.get(v.code, []),
        blocked=await _blocked(session, v, renter),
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
    if s is None or now - s.checked_at >= CACHE_TTL:
        v = await _vehicle(session, code)
        reason = await _blocked(session, v, owner)
        if reason is not None:
            raise _err(reason, "vehicle cannot be driven now", 409, code=code)
        if s is None:
            s = _Session(v.device_code, now, owner, sid, now)
            _state.kinds[code] = v.vehicle_type
            if v.lon is not None and v.lat is not None:
                s.origin = (v.lon, v.lat)
            _state.sessions[code] = s
            _state.left.pop(code, None)
        else:
            s.device_code, s.checked_at = v.device_code, now
    return s


def _jumped(s: _Session, frame: Frame, now: datetime) -> bool:
    # Nghỉ càng lâu thì được đi càng xa, nên phiên bỏ dở lâu không bị coi là nhảy.
    at, slack = (s.last_pos, JUMP_SLACK_M) if s.last_pos else (s.origin, FIRST_SLACK_M)
    if at is None:
        return False
    dt = max((now - s.seen_at()).total_seconds(), JUMP_MIN_DT_S)
    return distance_m(at[0], at[1], frame.lon, frame.lat) > JUMP_KMH / 3.6 * dt + slack


async def send_frame(
    session: AsyncSession, vehicle_code: str, frame: Frame, owner: uuid.UUID, sid: str
) -> bool:
    """Kiểm rồi publish một khung lái. Trả False khi bỏ khung: tới quá sát khung trước, hay vị trí
    nhảy xa hơn tốc độ cho phép."""
    code = vehicle_code.strip().upper()
    ended_at = _state.ended.get((code, sid))
    if ended_at is not None:
        if clock.now() - ended_at < ENDED_TTL:
            return False
        _state.ended.pop((code, sid), None)
    s = await _session_for(session, code, owner, sid)
    if not await _in_area(session, frame.lon, frame.lat):
        raise _err("DRIVE_OUT_OF_AREA", "frame is outside campus N", 422, code=code)
    now = clock.now()
    if _jumped(s, frame, now):
        log.info("sim drive frame jumped", extra={"code": code})
        return False
    # Màn lái gửi lại sự kiện khi mạng chậm: mã đã nhận rồi thì không tính lần nữa.
    ids = dict(zip(frame.events, frame.event_ids, strict=False))
    events = tuple(
        k
        for k in frame.events
        if ids.get(k) not in s.seen_events
        and (k not in s.last_event_at or now - s.last_event_at[k] >= EVENT_GAP)
    )
    if s.last_frame_at is not None and now - s.last_frame_at < MIN_GAP and not events:
        return False
    _need_broker()
    for k in events:
        s.last_event_at[k] = now
        if k in ids:
            s.seen_events = [*s.seen_events[1 - SEEN_EVENTS :], ids[k]]
    frame = Frame(
        frame.lon,
        frame.lat,
        frame.heading,
        frame.speed_kmh,
        frame.ax,
        frame.ay,
        frame.tilt_deg,
        events,
        walker=frame.walker,
        waves=frame.waves,
    )
    s.pose, s.pose_at = frame, now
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


@dataclass(frozen=True, slots=True)
class Other:
    code: str
    pose: Frame
    age_ms: int
    vehicle_type: str
    # Không còn ai lái: chỉ chiếc xe đứng đó.
    away: bool = False


def _still(pose: Frame) -> Frame:
    return replace(pose, speed_kmh=0.0, ax=0.0, ay=0.0, walker=None, events=(), event_ids=())


async def _left_behind(session: AsyncSession) -> dict[str, tuple[Frame, datetime]]:
    """Xe người lái bỏ lại: rời màn, hay mất kết nối quá `OTHERS_TTL`. Vài giây đối chiếu CSDL
    một lần."""
    now = clock.now()
    for code, s in _state.sessions.items():
        if s.pose and s.pose_at and now - s.pose_at >= OTHERS_TTL:
            _state.left[code] = (_still(s.pose), s.pose_at)
    left = {c: p for c, p in _state.left.items() if now - p[1] < LEFT_TTL}
    if left and (_state.left_checked is None or now - _state.left_checked >= LEFT_CHECK):
        _state.left_checked = now
        geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
        rows = await session.execute(
            select(Vehicle.code, func.ST_X(geom), func.ST_Y(geom)).where(Vehicle.code.in_(left))
        )
        at = {code: (lon, lat) for code, lon, lat in rows if lon is not None}
        left = {
            c: p
            for c, p in left.items()
            if c in at and distance_m(*at[c], p[0].lon, p[0].lat) <= LEFT_MOVED_M
        }
    _state.left = left
    return left


def _kind(code: str) -> str:
    return _state.kinds.get(code, VehicleType.E_SCOOTER.value)


async def others(session: AsyncSession, vehicle_code: str) -> list[Other]:
    """Tư thế mới nhất của những người khác đang lái, gần đây nhất trước; rồi tới Xe bỏ lại."""
    mine, now = vehicle_code.strip().upper(), clock.now()
    left = await _left_behind(session)
    seen = [
        Other(code, s.pose, max(0, int((now - s.pose_at).total_seconds() * 1000)), _kind(code))
        for code, s in _state.sessions.items()
        if code != mine and s.pose and s.pose_at and now - s.pose_at < OTHERS_TTL
    ]
    seen = sorted(seen, key=lambda o: o.age_ms)[:MAX_OTHERS]
    live = {o.code for o in seen}
    gone = [
        Other(code, pose, 0, _kind(code), away=True)
        for code, (pose, _) in left.items()
        if code != mine and code not in live
    ]
    return seen + gone[:MAX_LEFT]


async def clash(session: AsyncSession, vehicle_code: str) -> str | None:
    """Mã xe khác đang nằm chồng lên Xe này trong cảnh lái chung, hoặc None."""
    code = vehicle_code.strip().upper()
    s = _state.sessions.get(code)
    if s is None or s.pose is None:
        return None
    for o in await others(session, code):
        if distance_m(s.pose.lon, s.pose.lat, o.pose.lon, o.pose.lat) < CLASH_M:
            return o.code
    return None


async def hold(session: AsyncSession, vehicle_code: str, owner: uuid.UUID, sid: str) -> None:
    """Mở màn lái: giữ Xe đứng tại chỗ chờ người lái, kể cả Xe đang chạy theo kịch bản."""
    code = vehicle_code.strip().upper()
    v = await _vehicle(session, code)
    if (
        v.lon is None
        or v.lat is None
        or not await _in_area(session, v.lon, v.lat)
        or not await _stays_home(session, v)
    ):
        raise _err("DRIVE_OUT_OF_AREA", "vehicle is outside campus N", 422, code=code)
    _state.ended.pop((code, sid), None)
    await send_frame(session, code, Frame(v.lon, v.lat, 0.0, 0.0, 0.0, 0.0, 0.0), owner, sid)


async def renter_drives(session: AsyncSession, trip_id: uuid.UUID) -> str | None:
    """Mã Xe nếu Chuyến này do người thuê tự lái trong app: Xe ảo đang ở Cơ sở N, đi trong Cơ sở
    N, không phải khách mô phỏng. Xe như vậy không tự chạy; điểm đến chỉ để vẽ đường."""
    code = await session.scalar(
        select(Vehicle.code)
        .join(Trip, Trip.vehicle_id == Vehicle.id)
        .where(
            Trip.id == trip_id,
            Trip.ended_at.is_(None),
            Vehicle.is_simulated.is_(True),
            Vehicle.last_location.is_not(None),
            ~is_npc_id(Trip.renter_id),
        )
    )
    if code is None:
        return None
    v = await _vehicle(session, code)
    if v.lon is None or v.lat is None or not await _in_area(session, v.lon, v.lat):
        return None
    return code if await _stays_home(session, v) else None


def being_driven(vehicle_code: str) -> bool:
    """Có người đang cầm lái Xe này ngay lúc này."""
    s = _state.sessions.get(vehicle_code)
    return s is not None and clock.now() - s.seen_at() < BUSY_TTL


async def stand_still(session: AsyncSession, vehicle_code: str) -> None:
    """Xe vừa mở khóa: bảo Trình giả lập đứng yên chờ người lái, đừng tự chọn tuyến."""
    _publish_end(vehicle_code, (await _vehicle(session, vehicle_code)).device_code)


def _publish_end(code: str, device_code: str) -> None:
    _need_broker()
    msg = {
        "v": 1,
        "id": str(uuid.uuid4()),
        "at": clock.now().isoformat(),
        "code": code,
        "device_code": device_code,
    }
    mqtt_port.publisher().publish(DRIVE_END_TOPIC, mqtt_port.encode(msg), qos=1)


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
    _publish_end(code, device_code)
    _state.sessions.pop(code, None)
    if s is not None and s.pose and s.pose_at:
        _state.left[code] = (_still(s.pose), now)
    _state.ended = {k: at for k, at in _state.ended.items() if now - at < ENDED_TTL}
    _state.ended[(code, sid)] = now
    log.info("sim drive end", extra={"code": code})
