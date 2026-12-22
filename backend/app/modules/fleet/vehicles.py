"""Danh sách, chi tiết, thêm, sửa, xóa Xe bên quản trị (story 5.8, FR-23, FR-28; AD-2, AD-6, AD-17).

- Lọc theo Loại xe, trạng thái, khoảng pin (lọc pin thì bỏ xe đạp: xe đạp không có pin), Cơ sở,
  Bãi xe, mã xe; phân trang 20, tối đa 50 (NFR-11).
- Thêm Xe sinh `qr_token` 20 ký tự, Mã thiết bị `dev-` + 12 ký tự và khóa bí mật. Xe thật: khóa
  ngẫu nhiên, trả về đúng một lần. Xe giả lập: khóa = HMAC(SIM_PROVISION_KEY, mã thiết bị) để
  Trình giả lập tự suy ra. CSDL chỉ lưu bản băm (AD-6).
- Xe đang có Chuyến thì sửa, xóa bị chặn (409 `VEHICLE_IN_TRIP`). Xe đã có Chuyến hoặc Đặt giữ thì
  không xóa được để giữ lịch sử (409 `VEHICLE_HAS_HISTORY`).
- Thêm, sửa, xóa Xe giả lập phát `fleet.catalog_changed`: Trình giả lập nhận lại danh sách.
- Ghi vị trí mới (22/12, `move_vehicle`): nhân viên vừa dời Xe thật ngoài bãi thì kéo Xe tới đúng
  chỗ. Xe thật: bản tin GPS kế tiếp vẫn thắng. Xe giả lập: `fleet.vehicle_placed` đưa Xe ảo tới đó.
- Mọi thay đổi ghi nhật ký thao tác trong cùng giao dịch (AD-17). Người gọi mở giao dịch.
"""

import io
import math
import secrets
import string
import uuid
from dataclasses import dataclass
from typing import Any

import segno
from geoalchemy2 import WKTElement
from sqlalchemy import Select, delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit
from app.core.config import get_settings
from app.core.enums import CampusCode, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.integrations import mqtt as mqtt_port
from app.modules.catalog import service as catalog
from app.modules.fleet import events, parking, service, status
from app.modules.fleet.models import (
    Alert,
    MaintenancePeriod,
    Telemetry,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)
from app.modules.fleet.vehicle_schemas import (
    TelemetryOut,
    VehicleCreatedOut,
    VehicleDetailOut,
    VehicleIn,
    VehicleMove,
    VehicleMoveOut,
    VehiclePage,
    VehiclePatch,
    VehicleRowOut,
    VehicleSpot,
)

ENTITY = "vehicle"
_ALPHABET = string.ascii_lowercase + string.digits


@dataclass(frozen=True, slots=True)
class VehicleFilter:
    vehicle_type: VehicleType | None = None
    status: VehicleStatus | None = None
    # Pin từ `battery_gte` (gồm) tới dưới `battery_lt` (không gồm); có một trong hai thì bỏ xe đạp.
    battery_gte: int | None = None
    battery_lt: int | None = None
    campus: CampusCode | None = None
    station_id: uuid.UUID | None = None
    q: str | None = None
    simulated: bool | None = None


def _field(field: str, kind: str, code: str, status_code: int) -> AppError:
    return AppError(
        code,
        f"{field}: {kind}",
        status_code=status_code,
        details={"fields": [{"loc": ["body", field], "type": kind}]},
    )


def _not_found() -> AppError:
    return AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)


def _token(n: int) -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(n))


def qr_url(qr_token: str) -> str:
    return f"{get_settings().public_base_url.rstrip('/')}/app/x/{qr_token}"


async def _places(session: AsyncSession) -> tuple[dict[uuid.UUID, str], dict[uuid.UUID, Any]]:
    campuses = await catalog.campus_codes(session)
    stations = {s.id: s for s in await catalog.stations(session)}
    return campuses, stations


def _filtered(stmt: Select, f: VehicleFilter, campus_ids: dict[str, uuid.UUID]) -> Select:
    if f.vehicle_type is not None:
        stmt = stmt.where(Vehicle.vehicle_type == f.vehicle_type.value)
    if f.status is not None:
        stmt = stmt.where(Vehicle.status == f.status.value)
    if f.battery_gte is not None or f.battery_lt is not None:
        stmt = stmt.where(Vehicle.vehicle_type != VehicleType.BIKE.value)
        if f.battery_gte is not None:
            stmt = stmt.where(Vehicle.battery_pct >= f.battery_gte)
        if f.battery_lt is not None:
            stmt = stmt.where(Vehicle.battery_pct < f.battery_lt)
    if f.campus is not None:
        stmt = stmt.where(Vehicle.campus_id == campus_ids.get(f.campus.value))
    if f.station_id is not None:
        stmt = stmt.where(Vehicle.station_id == f.station_id)
    if f.q:
        stmt = stmt.where(Vehicle.code.icontains(f.q.strip(), autoescape=True))
    if f.simulated is not None:
        stmt = stmt.where(Vehicle.is_simulated.is_(f.simulated))
    return stmt


def _row_out(v: Vehicle, campuses: dict[uuid.UUID, str], stations: dict) -> VehicleRowOut:
    st = stations.get(v.station_id) if v.station_id else None
    return VehicleRowOut(
        id=v.id,
        code=v.code,
        vehicle_type=v.vehicle_type,
        status=v.status,
        battery_pct=v.battery_pct,
        campus=campuses[v.campus_id],
        station_id=v.station_id,
        station_name=st.name if st else None,
        is_simulated=v.is_simulated,
        last_seen_at=v.last_seen_at,
    )


async def list_vehicles(
    session: AsyncSession, f: VehicleFilter, *, page: int, page_size: int
) -> VehiclePage:
    campuses, stations = await _places(session)
    campus_ids = {code: cid for cid, code in campuses.items()}
    total = (
        await session.execute(_filtered(select(func.count()).select_from(Vehicle), f, campus_ids))
    ).scalar_one()
    rows = (
        await session.execute(
            _filtered(select(Vehicle), f, campus_ids)
            .order_by(Vehicle.code)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).scalars()
    return VehiclePage(
        items=[_row_out(v, campuses, stations) for v in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


async def _latest_telemetry(session: AsyncSession, vehicle_id: uuid.UUID) -> TelemetryOut | None:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))
    row = (
        await session.execute(
            select(
                Telemetry.device_ts,
                Telemetry.received_at,
                func.ST_X(geom),
                func.ST_Y(geom),
                Telemetry.speed_kmh,
                Telemetry.lock_state,
                Telemetry.battery_pct,
                Telemetry.tilt_deg,
            )
            .where(Telemetry.vehicle_id == vehicle_id)
            .order_by(Telemetry.device_ts.desc())
            .limit(1)
        )
    ).first()
    if row is None:
        return None
    ts, received, lon, lat, speed, lock, battery, tilt = row
    return TelemetryOut(
        device_ts=ts,
        received_at=received,
        lon=lon,
        lat=lat,
        speed_kmh=speed,
        lock_state=lock,
        battery_pct=battery,
        tilt_deg=tilt,
    )


async def _get(session: AsyncSession, vehicle_id: uuid.UUID, *, lock: bool = False) -> Vehicle:
    v = await session.get(Vehicle, vehicle_id, with_for_update=lock)
    if v is None:
        raise _not_found()
    return v


async def _detail(session: AsyncSession, v: Vehicle) -> VehicleDetailOut:
    campuses, stations = await _places(session)
    row = _row_out(v, campuses, stations)
    return VehicleDetailOut(
        **row.model_dump(),
        device_code=v.device_code,
        qr_url=qr_url(v.qr_token),
        added_at=v.added_at,
        lock_state=v.lock_state,
        in_maintenance=await status.in_maintenance(session, v.id),
        in_trip=await status.has_trip(session, v.id),
        telemetry=await _latest_telemetry(session, v.id),
    )


async def vehicle_detail(session: AsyncSession, vehicle_id: uuid.UUID) -> VehicleDetailOut:
    return await _detail(session, await _get(session, vehicle_id))


async def qr_svg(session: AsyncSession, vehicle_id: uuid.UUID) -> tuple[str, bytes]:
    """(mã xe, SVG mã QR của `PUBLIC_BASE_URL/app/x/<qr_token>`) để tải về hoặc in."""
    v = await _get(session, vehicle_id)
    buf = io.BytesIO()
    segno.make(qr_url(v.qr_token), error="m").save(
        buf, kind="svg", scale=8, border=2, title=v.code, dark="#111111"
    )
    return v.code, buf.getvalue()


def _snapshot(v: Vehicle) -> dict[str, Any]:
    # Không bao giờ ghi khóa hay bản băm khóa vào nhật ký.
    return {
        "code": v.code,
        "vehicle_type": v.vehicle_type,
        "station_id": v.station_id,
        "is_simulated": v.is_simulated,
        "device_code": v.device_code,
    }


async def _station(session: AsyncSession, station_id: uuid.UUID) -> tuple[uuid.UUID, Any]:
    """(campus_id, Bãi xe); bãi không có thì báo lỗi tại ô `station_id`."""
    campuses, stations = await _places(session)
    st = stations.get(station_id)
    if st is None:
        raise _field("station_id", "not_found", "STATION_NOT_FOUND", 422)
    campus_id = next(cid for cid, code in campuses.items() if code == st.campus_code)
    return campus_id, st


async def _code_taken(session: AsyncSession, code: str, *, other_than: uuid.UUID | None) -> bool:
    stmt = select(Vehicle.id).where(Vehicle.code == code)
    if other_than is not None:
        stmt = stmt.where(Vehicle.id != other_than)
    return (await session.execute(stmt)).first() is not None


def _taken() -> AppError:
    return _field("code", "taken", "VEHICLE_CODE_TAKEN", 409)


async def create_vehicle(
    session: AsyncSession, actor: uuid.UUID | None, data: VehicleIn
) -> VehicleCreatedOut:
    if await _code_taken(session, data.code, other_than=None):
        raise _taken()
    campus_id, st = await _station(session, data.station_id)
    device_code = "dev-" + _token(12)
    if data.is_simulated:
        try:
            key = get_settings().require_sim_provision_key()
        except RuntimeError as exc:
            raise _field("is_simulated", "sim_key_missing", "SIM_KEY_MISSING", 409) from exc
        secret = service.device_secret(key, device_code)
    else:
        secret = secrets.token_hex(32)
    v = Vehicle(
        code=data.code,
        vehicle_type=data.vehicle_type.value,
        campus_id=campus_id,
        station_id=st.id,
        qr_token=_token(20),
        device_code=device_code,
        device_secret_hash=service.hash_secret(secret),
        is_simulated=data.is_simulated,
        status=VehicleStatus.AVAILABLE.value,
        # Xe mới coi như đầy pin cho tới bản tin đầu tiên.
        battery_pct=100,
        last_location=WKTElement(f"POINT({st.lon} {st.lat})", srid=4326),
    )
    try:
        async with session.begin_nested():
            session.add(v)
            await session.flush()
    except IntegrityError as exc:
        # Hai người thêm cùng mã một lúc (mã thiết bị, mã QR trùng gần như không thể xảy ra).
        raise _taken() from exc
    await session.refresh(v)
    await status.recompute_status(session, v.id)
    await audit.record(session, actor, "vehicle.create", ENTITY, v.id, None, _snapshot(v))
    if v.is_simulated:
        service.catalog_changed(session)
    out = await _detail(session, v)
    return VehicleCreatedOut(
        **out.model_dump(), device_secret=None if data.is_simulated else secret
    )


async def _block_in_trip(session: AsyncSession, vehicle_id: uuid.UUID) -> None:
    if await status.has_trip(session, vehicle_id) or await status.pending_trip_start(
        session, vehicle_id
    ):
        raise AppError(
            "VEHICLE_IN_TRIP",
            "vehicle has an open trip",
            status_code=409,
            details={"reason": "in_trip"},
        )


async def update_vehicle(
    session: AsyncSession, actor: uuid.UUID | None, vehicle_id: uuid.UUID, data: VehiclePatch
) -> VehicleDetailOut:
    v = await _get(session, vehicle_id, lock=True)
    await _block_in_trip(session, v.id)
    before = _snapshot(v)
    if data.code is not None and data.code != v.code:
        if await _code_taken(session, data.code, other_than=v.id):
            raise _taken()
        v.code = data.code
    if data.vehicle_type is not None and data.vehicle_type.value != v.vehicle_type:
        v.vehicle_type = data.vehicle_type.value
        if data.vehicle_type is VehicleType.BIKE:
            v.battery_pct = 100
    if data.station_id is not None and data.station_id != v.station_id:
        campus_id, st = await _station(session, data.station_id)
        v.station_id = st.id
        v.campus_id = campus_id
        if v.last_seen_at is None:
            # Xe chưa gửi bản tin nào: đặt vị trí ở bãi mới.
            v.last_location = WKTElement(f"POINT({st.lon} {st.lat})", srid=4326)
    after = _snapshot(v)
    if after == before:
        return await _detail(session, v)
    try:
        async with session.begin_nested():
            await session.flush()
    except IntegrityError as exc:
        raise _taken() from exc
    await status.recompute_status(session, v.id)
    await audit.record(session, actor, "vehicle.update", ENTITY, v.id, before, after)
    if v.is_simulated:
        service.catalog_changed(session)
    await session.refresh(v)
    return await _detail(session, v)


# Chỗ đứng thử trong một Bãi: xoắn ốc đều quanh tâm, tới 60% bán kính.
SPOTS = 24
SPOT_SPREAD = 0.6


async def _free_spot(session: AsyncSession, v: Vehicle, st: Any) -> tuple[float, float]:
    """Chỗ xa các Xe khác nhất trong Bãi, còn nằm trong Vùng hoạt động của Loại xe."""
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    others = (
        await session.execute(
            select(func.ST_X(geom), func.ST_Y(geom)).where(
                Vehicle.id != v.id,
                Vehicle.station_id == st.id,
                Vehicle.last_location.is_not(None),
            )
        )
    ).all()
    m_lat = 111_195.0
    m_lon = m_lat * math.cos(math.radians(st.lat))

    def room(p: tuple[float, float]) -> float:
        return min(
            (math.hypot((x - p[0]) * m_lon, (y - p[1]) * m_lat) for x, y in others),
            default=math.inf,
        )

    spots = []
    for i in range(SPOTS):
        r = st.radius_m * SPOT_SPREAD * math.sqrt(i / SPOTS)
        a = i * math.pi * (3 - math.sqrt(5))
        spots.append((st.lon + r * math.cos(a) / m_lon, st.lat + r * math.sin(a) / m_lat))
    for p in sorted(spots, key=room, reverse=True):
        if await catalog.in_operating_zone(session, VehicleType(v.vehicle_type), *p):
            return p
    return st.lon, st.lat


async def _spot(session: AsyncSession, v: Vehicle) -> VehicleSpot | None:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    x, y = (
        await session.execute(select(func.ST_X(geom), func.ST_Y(geom)).where(Vehicle.id == v.id))
    ).one()
    if x is None:
        return None
    _, stations = await _places(session)
    st = stations.get(v.station_id) if v.station_id else None
    return VehicleSpot(lon=x, lat=y, station_id=v.station_id, station_name=st.name if st else None)


async def move_vehicle(
    session: AsyncSession, actor: uuid.UUID | None, vehicle_id: uuid.UUID, to: VehicleMove
) -> VehicleMoveOut:
    """Ghi chỗ Xe đang đứng thật. Xe có Chuyến hoặc đang được giữ chỗ thì chặn (409)."""
    v = await _get(session, vehicle_id, lock=True)
    await _block_in_trip(session, v.id)
    if v.status == VehicleStatus.RESERVED.value:
        raise AppError("VEHICLE_RESERVED", "vehicle is held for a renter", status_code=409)
    if v.is_simulated and not mqtt_port.connected():
        # Tin tới Xe ảo mất thì bản tin kế tiếp của nó kéo Xe về chỗ cũ: thà báo lỗi ngay.
        raise AppError(
            "MQTT_UNAVAILABLE", "backend is not connected to the broker", status_code=503
        )
    before = await _spot(session, v)
    if to.station_id is not None:
        campus_id, st = await _station(session, to.station_id)
        lon, lat = await _free_spot(session, v, st)
        await parking.park_at(session, v, st.id, campus_id)
    else:
        assert to.lon is not None and to.lat is not None
        lon, lat = to.lon, to.lat
        hit = await catalog.station_at(session, lon, lat)
        v.station_id, v.campus_id = hit or (None, await catalog.nearest_campus(session, lon, lat))
    v.last_location = WKTElement(f"POINT({lon} {lat})", srid=4326)
    v.speed_kmh = 0.0
    await session.flush()
    now = await _spot(session, v)
    assert now is not None
    same = before is not None and before.station_id == now.station_id
    keep = {"lon", "lat"} if same or before is None else {"station_name"}
    await audit.record(
        session,
        actor,
        "vehicle.move",
        ENTITY,
        v.id,
        before.model_dump(include=keep) if before else None,
        now.model_dump(include=keep),
    )
    if v.is_simulated:
        events.emit(
            session,
            events.Event(
                "fleet.vehicle_placed",
                events.VehiclePlaced(code=v.code, device_code=v.device_code, lon=lon, lat=lat),
            ),
        )
    return VehicleMoveOut(code=v.code, now=now, before=before)


async def delete_vehicle(
    session: AsyncSession, actor: uuid.UUID | None, vehicle_id: uuid.UUID
) -> VehicleDetailOut:
    """Xóa Xe chưa từng có Chuyến, Đặt giữ: xóa luôn bản tin, lịch sử trạng thái, lệnh, Cảnh báo
    của Xe. Còn bảng khác trỏ tới Xe thì trả 409 `VEHICLE_HAS_HISTORY`."""
    v = await _get(session, vehicle_id, lock=True)
    await _block_in_trip(session, v.id)
    out = await _detail(session, v)
    before = _snapshot(v)
    simulated = v.is_simulated
    try:
        async with session.begin_nested():
            for model in (Telemetry, VehicleStatusHistory, MaintenancePeriod, Alert):
                await session.execute(delete(model).where(model.vehicle_id == v.id))
            await session.execute(delete(VehicleCommand).where(VehicleCommand.vehicle_id == v.id))
            await session.execute(delete(Vehicle).where(Vehicle.id == v.id))
    except IntegrityError as exc:
        raise AppError(
            "VEHICLE_HAS_HISTORY",
            "vehicle has trips or reservations",
            status_code=409,
            details={"reason": "history"},
        ) from exc
    session.expunge(v)
    await audit.record(session, actor, "vehicle.delete", ENTITY, vehicle_id, before, None)
    if simulated:
        service.catalog_changed(session)
    return out
