"""Nghiệp vụ simcontrol (AD-30).

Danh sách Xe ảo: tin giữ lại `sim/control/fleet` (QoS 1), phát khi nối broker, mỗi phút (job
`sim.publish_fleet`) và khi danh mục Xe đổi (`fleet.catalog_changed`). Trình giả lập tự tính khóa
bí mật bằng HMAC nên tin này không chứa khóa; vị trí, pin chỉ là điểm xuất phát khi Xe ảo khởi
động lần đầu, Xe đang chạy không bị kéo về.

Kịch bản (story 3.5, phần 3.6): `sim/control/<kịch bản>` (QoS 1, không giữ lại), chỉ tài khoản
`backend` publish được (ACL EMQX). Trình giả lập báo sống qua `sim/status`; backend giữ bản mới
nhất trong bộ nhớ cho `GET /staff/sim/status`.

Màn giả lập một chạm (21/12): Chuyến của Xe ảo vừa bắt đầu hoặc vừa đổi điểm đến thì backend tự
gửi kịch bản `route` tới bãi đích người thuê đã chọn, kèm đường app vẽ cho Chuyến (Tuyến gợi ý) để
Xe ảo chạy đúng đường người thuê thấy; chuyến thử không cần thao tác ở màn giả lập.
Kịch bản `pace` tua nhanh Xe ảo; backend nhớ hệ số để Chuyến không coi quãng đi nhanh là nhảy GPS.
"""

import json
import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from functools import lru_cache
from typing import Any

from geoalchemy2 import Geography, Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import aliased

from app.core import clock
from app.core.enums import VehicleType
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.catalog.models import Campus, Station
from app.modules.fleet import service as fleet
from app.modules.fleet.events import VehiclePlaced
from app.modules.fleet.models import Vehicle
from app.modules.trips.models import Trip

log = logging.getLogger(__name__)

CONTROL_PREFIX = "sim/control/"
PLACE_TOPIC = CONTROL_PREFIX + "place"
FLEET_TOPIC = CONTROL_PREFIX + "fleet"
STATUS_TOPIC = "sim/status"
# Trình giả lập báo mỗi 10 giây; quá mốc này coi như đã tắt.
STATUS_STALE = timedelta(seconds=30)
# Hệ số của nút tua nhanh: chuyến liên cơ sở 35 phút còn khoảng 3,5 phút.
PACE_FAST = 10
# Vừa bật hay tắt tua nhanh: trong mốc này dùng hệ số lớn hơn giữa lệnh vừa gửi và `sim/status`, để
# bản tin còn mang quãng ×10 (hoặc Trình giả lập chưa kịp báo) không bị coi là nhảy GPS.
PACE_GRACE = timedelta(seconds=20)


class Scenario(StrEnum):
    """Bảy kịch bản của AD-30, thêm `reset` để đưa Xe ảo về bình thường."""

    ROUTE = "route"
    BATTERY_DROP = "battery_drop"
    HARD_BRAKE = "hard_brake"
    HARD_ACCEL = "hard_accel"
    FALL = "fall"
    DISCONNECT = "disconnect"
    MOVE_WITHOUT_TRIP = "move_without_trip"
    PACE = "pace"
    RESET = "reset"


async def fleet_message(session: AsyncSession) -> dict[str, Any]:
    rows = await fleet.simulated_fleet(session)
    return {
        "v": 1,
        "at": clock.now().isoformat(),
        "vehicles": [
            {
                "code": r.code,
                "device_code": r.device_code,
                "vehicle_type": r.vehicle_type,
                "lat": r.lat,
                "lon": r.lon,
                "battery_pct": r.battery_pct,
            }
            for r in rows
        ],
    }


async def publish_fleet(sm: async_sessionmaker[AsyncSession]) -> int:
    """Phát lại danh sách Xe ảo (tin giữ lại thay tin cũ). Trả số Xe."""
    async with sm() as s:
        msg = await fleet_message(s)
    mqtt_port.publisher().publish(FLEET_TOPIC, mqtt_port.encode(msg), qos=1, retain=True)
    log.info("sim fleet published", extra={"vehicles": len(msg["vehicles"])})
    return len(msg["vehicles"])


@dataclass(frozen=True, slots=True)
class ScenarioSent:
    id: uuid.UUID
    scenario: Scenario
    vehicle_code: str
    topic: str
    params: dict[str, Any]


def publish_place(to: VehiclePlaced) -> None:
    """Xe ảo đứng sang chỗ nhân viên vừa ghi (kéo thả ở web quản trị) và báo vị trí ngay."""
    msg = {"v": 1, "id": str(uuid.uuid4()), "at": clock.now().isoformat(), **to.model_dump()}
    mqtt_port.publisher().publish(PLACE_TOPIC, mqtt_port.encode(msg), qos=1)


async def send_scenario(
    session: AsyncSession, scenario: Scenario, vehicle_code: str, params: dict[str, Any]
) -> ScenarioSent:
    """Kiểm Xe rồi publish kịch bản. Không ghi CSDL: Xe ảo đổi hành vi, backend chỉ thấy qua bản
    tin MQTT thường như với xe thật."""
    code = vehicle_code.strip().upper()
    row = (
        await session.execute(
            select(
                Vehicle.id, Vehicle.device_code, Vehicle.vehicle_type, Vehicle.is_simulated
            ).where(Vehicle.code == code)
        )
    ).first()
    if row is None:
        raise AppError(
            "VEHICLE_NOT_FOUND", "vehicle not found", status_code=404, details={"code": code}
        )
    if not row.is_simulated:
        raise AppError(
            "VEHICLE_NOT_SIMULATED",
            "scenarios only apply to simulated vehicles",
            status_code=409,
            details={"code": code},
        )
    if scenario == Scenario.BATTERY_DROP and row.vehicle_type == VehicleType.BIKE:
        raise AppError(
            "SCENARIO_NOT_APPLICABLE",
            "bikes have no battery",
            status_code=422,
            details={"code": code, "scenario": scenario.value},
        )
    to = params.get("to")
    if scenario == Scenario.ROUTE and isinstance(to, str) and "path" not in params:
        # Bấm đúng bãi đích của Chuyến đang mở: đi theo đường app vẽ, không thành Lệch tuyến.
        path = await _trip_path(session, row.id, to)
        if path is not None:
            params = {**params, "path": path}
    if (
        scenario == Scenario.ROUTE
        and isinstance(to, str)
        and "path" not in params
        and to not in route_ends(row.vehicle_type)
    ):
        raise AppError(
            "NO_ROUTE_TO_STATION",
            "no stored route ends at this station for this vehicle type",
            status_code=422,
            details={"code": code, "to": to},
        )
    if not mqtt_port.connected():
        raise AppError(
            "MQTT_UNAVAILABLE", "backend is not connected to the broker", status_code=503
        )
    sid = uuid.uuid4()
    topic = CONTROL_PREFIX + scenario.value
    msg = {
        "v": 1,
        "id": str(sid),
        "at": clock.now().isoformat(),
        "code": code,
        "device_code": row.device_code,
        "params": params,
    }
    mqtt_port.publisher().publish(topic, mqtt_port.encode(msg), qos=1)
    log.info("sim scenario sent", extra={"scenario": scenario.value, "code": code})
    if scenario == Scenario.PACE:
        _pace[code] = (int(params.get("factor", PACE_FAST)), clock.now())
    elif scenario == Scenario.RESET:
        _pace[code] = (1, clock.now())
    return ScenarioSent(sid, scenario, code, topic, params)


# Cuối tuyến cách tâm bãi trong chừng này thì coi như đã vào bãi (m).
ARRIVED_M = 5.0


async def _trip_path(
    session: AsyncSession, vehicle_id: uuid.UUID, to: str
) -> list[list[float]] | None:
    """Toạ độ Tuyến gợi ý của Chuyến đang mở trên Xe, nếu bãi đích của Chuyến là `to`. Tuyến bám
    lòng đường nên có thể dừng ngoài vòng bãi (Bãi cổng chính A lệch 33 m): nối thêm tâm bãi, để Xe
    chạy hẳn vào bãi mà trả được."""
    row = (
        await session.execute(
            select(
                func.ST_AsGeoJSON(Trip.suggested_route),
                func.ST_AsGeoJSON(Station.location),
                func.ST_Distance(
                    cast(func.ST_EndPoint(cast(Trip.suggested_route, Geometry)), Geography),
                    Station.location,
                ),
            )
            .join(Station, Station.id == Trip.destination_station_id)
            .where(
                Trip.vehicle_id == vehicle_id,
                Trip.ended_at.is_(None),
                Station.name == to,
                Trip.suggested_route.is_not(None),
            )
        )
    ).first()
    if row is None:
        return None
    points = json.loads(row[0])["coordinates"]
    if row[2] > ARRIVED_M:
        points.append(json.loads(row[1])["coordinates"])
    return [[round(x, 7), round(y, 7)] for x, y in points]


# --- Tuyến lưu sẵn, chạy tới bãi đích, tua nhanh --------------------------------------------------


@dataclass(frozen=True, slots=True)
class SimRoute:
    name: str
    campus: str
    from_station: str
    from_campus: str
    to_station: str
    types: tuple[str, ...]
    length_m: int


@lru_cache(maxsize=1)
def sim_route_list() -> tuple[SimRoute, ...]:
    """Tuyến lưu sẵn của Trình giả lập (cùng nguồn với `routes.json`), không kèm tọa độ."""
    from app.seed.catalog import catalog_seed
    from app.seed.sim_routes import sim_routes

    campus_of = {s.name: s.campus.value for s in catalog_seed().stations}
    return tuple(
        SimRoute(
            name=r["name"],
            campus=r["campus"],
            from_station=r["from"],
            from_campus=campus_of.get(r["from"], r["campus"]),
            to_station=r["to"],
            types=tuple(r["types"]),
            length_m=r["length_m"],
        )
        for r in sim_routes()["routes"]
    )


def route_ends(vehicle_type: str) -> set[str]:
    """Bãi mà Xe loại này chạy tới được bằng tuyến lưu sẵn."""
    return {r.to_station for r in sim_route_list() if vehicle_type in r.types}


async def route_to_destination(
    sm: async_sessionmaker[AsyncSession], trip_id: uuid.UUID
) -> ScenarioSent | None:
    """Xe ảo của Chuyến tự chạy tới bãi đích người thuê đã chọn, dọc đường app vẽ cho Chuyến. Chưa
    vẽ được đường thì đi tuyến lưu sẵn tới bãi đó. Chuyến không có điểm đến, Xe thật, hay không có
    đường nào tới bãi đó thì thôi: Trình giả lập tự chọn tuyến như trước."""
    async with sm() as s:
        row = (
            await s.execute(
                select(
                    Vehicle.code,
                    Vehicle.vehicle_type,
                    Vehicle.is_simulated,
                    Station.name,
                    Trip.suggested_route.is_not(None).label("has_line"),
                )
                .select_from(Trip)
                .join(Vehicle, Vehicle.id == Trip.vehicle_id)
                .join(Station, Station.id == Trip.destination_station_id)
                .where(Trip.id == trip_id, Trip.ended_at.is_(None))
            )
        ).first()
        if row is None or not row.is_simulated:
            return None
        if not row.has_line and row.name not in route_ends(row.vehicle_type):
            return None
        try:
            # send_scenario tự gắn đường app vẽ (Tuyến gợi ý) khi `to` là bãi đích của Chuyến.
            return await send_scenario(s, Scenario.ROUTE, row.code, {"to": row.name})
        except AppError as e:
            log.warning("sim route to destination skipped", extra={"code": row.code, "err": e.code})
            return None


# Lệnh tua nhanh gửi gần nhất theo mã xe: (hệ số, lúc gửi).
_pace: dict[str, tuple[int, datetime]] = {}


def pace_of(code: str) -> int:
    """Hệ số tua nhanh của Xe ảo, 1 là chạy thường. Chuẩn là `sim/status` (Trình giả lập khởi động
    lại thì Xe về ×1); ngay sau khi bật hay tắt thì lấy hệ số lớn hơn giữa lệnh và bản báo."""
    st = current_status()
    sent = _pace.get(code)
    if "pace" in st.active.get(code, []):
        reported = sent[0] if sent is not None and sent[0] > 1 else PACE_FAST
    else:
        reported = 1
    if sent is not None and clock.now() - sent[1] <= PACE_GRACE:
        return max(sent[0], reported)
    if st.online or sent is None:
        return reported
    return sent[0]


@dataclass(frozen=True, slots=True)
class SimVehicleRow:
    id: uuid.UUID
    code: str
    vehicle_type: str
    campus: str
    status: str
    battery_pct: int | None
    speed_kmh: float | None
    station_name: str | None
    in_trip: bool
    destination: str | None
    active: list[str]
    pace: int
    trip_started_at: datetime | None = None


async def sim_vehicles(session: AsyncSession) -> list[SimVehicleRow]:
    """Xe ảo cho màn giả lập: Xe đang có Chuyến trước (Chuyến mới nhất đầu tiên, kèm bãi đích),
    rồi theo mã. Bãi và Cơ sở tính theo vị trí gần nhất của Xe, không theo bãi gán trong danh mục
    (Xe đi xong một Chuyến thì đứng ở bãi khác)."""
    dest = aliased(Station)
    here = aliased(Station)
    near = aliased(Station)
    near_campus = aliased(Campus)
    here_name = (
        select(here.name)
        .where(func.ST_DWithin(here.location, Vehicle.last_location, here.radius_m))
        .order_by(here.location.op("<->")(Vehicle.last_location))
        .limit(1)
        .correlate(Vehicle)
        .scalar_subquery()
    )
    here_campus = (
        select(near_campus.code)
        .select_from(near)
        .join(near_campus, near_campus.id == near.campus_id)
        .order_by(near.location.op("<->")(Vehicle.last_location))
        .limit(1)
        .correlate(Vehicle)
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            select(
                Vehicle.id,
                Vehicle.code,
                Vehicle.vehicle_type,
                Campus.code.label("campus"),
                Vehicle.status,
                Vehicle.battery_pct,
                Vehicle.speed_kmh,
                Station.name.label("station_name"),
                Vehicle.last_location.is_not(None).label("located"),
                here_name.label("here_name"),
                here_campus.label("here_campus"),
                Trip.id.label("trip_id"),
                Trip.started_at.label("trip_started_at"),
                dest.name.label("destination"),
            )
            .join(Campus, Campus.id == Vehicle.campus_id)
            .outerjoin(Station, Station.id == Vehicle.station_id)
            .outerjoin(Trip, (Trip.vehicle_id == Vehicle.id) & Trip.ended_at.is_(None))
            .outerjoin(dest, dest.id == Trip.destination_station_id)
            .where(Vehicle.is_simulated)
        )
    ).all()
    active = current_status().active
    out = [
        SimVehicleRow(
            id=r.id,
            code=r.code,
            vehicle_type=r.vehicle_type,
            campus=(r.here_campus or r.campus) if r.located else r.campus,
            status=r.status,
            battery_pct=None if r.vehicle_type == VehicleType.BIKE else r.battery_pct,
            speed_kmh=r.speed_kmh,
            station_name=r.here_name if r.located else r.station_name,
            in_trip=r.trip_id is not None,
            destination=r.destination,
            active=active.get(r.code, []),
            pace=pace_of(r.code),
            trip_started_at=r.trip_started_at,
        )
        for r in rows
    ]
    out.sort(key=lambda v: v.code)
    out.sort(key=lambda v: v.trip_started_at.timestamp() if v.trip_started_at else 0, reverse=True)
    out.sort(key=lambda v: not v.in_trip)
    return out


# --- Trạng thái Trình giả lập (sim/status) -------------------------------------------------------

_last_status: tuple[datetime, dict[str, Any]] | None = None


def record_status(payload: dict[str, Any], at: datetime | None = None) -> None:
    global _last_status
    _last_status = (at or clock.now(), payload)


def clear_status() -> None:
    global _last_status
    _last_status = None
    _pace.clear()


@dataclass(frozen=True, slots=True)
class SimStatus:
    online: bool
    mqtt_connected: bool
    last_seen_at: datetime | None
    vehicles: int
    connected: int
    moving: int
    active: dict[str, list[str]]


def current_status() -> SimStatus:
    now = clock.now()
    mqtt_ok = mqtt_port.connected()
    if _last_status is None:
        return SimStatus(False, mqtt_ok, None, 0, 0, 0, {})
    at, p = _last_status

    def num(key: str) -> int:
        value = p.get(key)
        return value if isinstance(value, int) else 0

    active = p.get("active") if isinstance(p.get("active"), dict) else {}
    return SimStatus(
        online=mqtt_ok and now - at <= STATUS_STALE,
        mqtt_connected=mqtt_ok,
        last_seen_at=at,
        vehicles=num("vehicles"),
        connected=num("connected"),
        moving=num("moving"),
        active={str(k): [str(t) for t in v] for k, v in active.items() if isinstance(v, list)},
    )
