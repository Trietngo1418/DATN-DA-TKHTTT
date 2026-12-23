"""Trạng thái xe là giá trị suy ra (AD-7). `recompute_status` là nơi duy nhất ghi `vehicle.status`.

Sự kiện gốc và nơi lấy:
- bảo trì: `maintenance_period` còn mở (fleet);
- đang chạy: có Chuyến đang mở (nguồn do `trips` đăng ký) hoặc lệnh mở chuyến đang chờ
  (`vehicle_command`, fleet);
- mất kết nối: không nghe Xe quá mốc FR-55 (đỗ: `offline_parked_minutes`, đang chạy:
  `offline_moving_seconds`);
- đã đặt giữ: có Đặt giữ còn hạn (nguồn do `trips` đăng ký);
- pin yếu: Xe điện pin dưới `LOW_BATTERY_PCT` (mặc định 20%).

Ưu tiên: bảo trì > đang chạy > mất kết nối > đã đặt giữ > pin yếu > sẵn sàng.
"""

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import get_settings
from app.core.enums import (
    CommandKind,
    CommandPurpose,
    CommandStatus,
    LockState,
    VehicleStatus,
    VehicleType,
)
from app.core.sse_events import VehicleStatusChanged
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet import events
from app.modules.fleet.models import (
    MaintenancePeriod,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)

# Ngưỡng coi là đang chuyển động (km/h) khi chọn mốc mất kết nối.
MOVING_KMH = 2.0

FactSource = Callable[[AsyncSession, uuid.UUID], Awaitable[bool]]

# Mô-đun khác đăng ký nguồn sự kiện gốc ở đây (AD-3: fleet không import trips).
# TODO(story 4.6, 4.8): trips đăng ký `has_active_reservation` và `has_open_trip`.
_trip_sources: list[FactSource] = []
_reservation_sources: list[FactSource] = []
# Xe đang đi đúng Tuyến gợi ý của Chuyến: (phiên, Xe, kinh độ, vĩ độ) → có/không.
RouteSource = Callable[[AsyncSession, uuid.UUID, float, float], Awaitable[bool]]
_route_sources: list[RouteSource] = []

# Lúc backend bắt đầu nghe MQTT. Trước mốc này backend không nghe nên không kết luận Xe im lặng;
# None (CLI, kiểm thử) thì chỉ xét mốc thời gian của Xe.
_listening_since: datetime | None = None


def register_trip_source(fn: FactSource) -> None:
    if fn not in _trip_sources:
        _trip_sources.append(fn)


def register_route_source(fn: RouteSource) -> None:
    if fn not in _route_sources:
        _route_sources.append(fn)


async def on_trip_route(
    session: AsyncSession, vehicle_id: uuid.UUID, lon: float, lat: float
) -> bool:
    for fn in _route_sources:
        if await fn(session, vehicle_id, lon, lat):
            return True
    return False


def register_reservation_source(fn: FactSource) -> None:
    if fn not in _reservation_sources:
        _reservation_sources.append(fn)


def set_listening_since(at: datetime | None) -> None:
    global _listening_since
    _listening_since = at


def listening_since() -> datetime | None:
    return _listening_since


@dataclass(frozen=True, slots=True)
class StatusFacts:
    in_maintenance: bool = False
    in_trip: bool = False
    offline: bool = False
    reserved: bool = False
    low_battery: bool = False


def derive_status(f: StatusFacts) -> VehicleStatus:
    """Hàm thuần: chọn trạng thái theo thứ tự ưu tiên của AD-7."""
    if f.in_maintenance:
        return VehicleStatus.MAINTENANCE
    if f.in_trip:
        return VehicleStatus.IN_TRIP
    if f.offline:
        return VehicleStatus.OFFLINE
    if f.reserved:
        return VehicleStatus.RESERVED
    if f.low_battery:
        return VehicleStatus.LOW_BATTERY
    return VehicleStatus.AVAILABLE


@dataclass(frozen=True, slots=True)
class OfflineLimits:
    parked: timedelta
    moving: timedelta


async def offline_limits(session: AsyncSession) -> OfflineLimits:
    return OfflineLimits(
        parked=timedelta(minutes=await catalog_settings.get(session, "offline_parked_minutes")),
        moving=timedelta(seconds=await catalog_settings.get(session, "offline_moving_seconds")),
    )


def is_moving(v: Vehicle, in_trip: bool) -> bool:
    """ "Đang chạy" theo FR-39: đang mở khóa hoặc đang chuyển động, hoặc đang có Chuyến."""
    return in_trip or v.lock_state == LockState.UNLOCKED or (v.speed_kmh or 0.0) > MOVING_KMH


def reports_often(v: Vehicle, in_trip: bool) -> bool:
    """Xe đang gửi bản tin theo chu kỳ ngắn (FR-39: mở khóa hay chuyển động 10 giây, đỗ 5 phút).

    Chọn mốc mất kết nối theo chu kỳ Xe thật sự gửi: Xe đang có Chuyến mà đã khóa và đứng yên vẫn
    chỉ gửi 5 phút một lần, dùng mốc "đang chạy" 1 phút thì báo nhầm mất kết nối cứ mỗi 5 phút.
    Có Chuyến mà chưa rõ khóa hay mở thì coi như đang chạy.
    """
    if v.lock_state == LockState.LOCKED:
        return (v.speed_kmh or 0.0) > MOVING_KMH
    return is_moving(v, in_trip)


def is_offline(
    v: Vehicle, *, moving: bool, limits: OfflineLimits, now: datetime, since: datetime | None
) -> bool:
    """Quá mốc mất kết nối. Xe chưa từng gửi bản tin tính từ lúc thêm Xe."""
    heard = v.last_seen_at or v.added_at
    if since is not None and since > heard:
        heard = since
    return now - heard > (limits.moving if moving else limits.parked)


async def _any(sources: list[FactSource], session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    for fn in sources:
        if await fn(session, vehicle_id):
            return True
    return False


async def in_maintenance(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    q = select(MaintenancePeriod.id).where(
        MaintenancePeriod.vehicle_id == vehicle_id, MaintenancePeriod.ended_at.is_(None)
    )
    return (await session.execute(q)).first() is not None


async def pending_trip_start(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    """Có lệnh mở chuyến đang chờ: Xe đã giữ cho Người thuê, tính là đang chạy (AD-7)."""
    q = select(VehicleCommand.id).where(
        VehicleCommand.vehicle_id == vehicle_id,
        VehicleCommand.status == CommandStatus.PENDING.value,
        VehicleCommand.kind == CommandKind.UNLOCK.value,
        VehicleCommand.purpose == CommandPurpose.TRIP_START.value,
    )
    return (await session.execute(q)).first() is not None


async def has_trip(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    """Có Chuyến đang mở (theo nguồn `trips` đăng ký)."""
    return await _any(_trip_sources, session, vehicle_id)


async def gather_facts(
    session: AsyncSession, v: Vehicle, *, now: datetime, limits: OfflineLimits
) -> StatusFacts:
    in_trip = await pending_trip_start(session, v.id) or await has_trip(session, v.id)
    return StatusFacts(
        in_maintenance=await in_maintenance(session, v.id),
        in_trip=in_trip,
        offline=is_offline(
            v,
            moving=reports_often(v, in_trip),
            limits=limits,
            now=now,
            since=_listening_since,
        ),
        reserved=await _any(_reservation_sources, session, v.id),
        low_battery=v.vehicle_type != VehicleType.BIKE
        and v.battery_pct < get_settings().low_battery_pct,
    )


async def recompute_status(session: AsyncSession, vehicle_id: uuid.UUID) -> VehicleStatus:
    """Tính lại và ghi trạng thái của một Xe trong giao dịch đang mở của người gọi.

    Khóa dòng Xe (`FOR UPDATE`) để bản tin và job quét không ghi chồng. Trạng thái đổi thì ghi
    một dòng `vehicle_status_history` và phát `fleet.vehicle_status_changed` sau commit.
    """
    v = (
        await session.execute(
            select(Vehicle).where(Vehicle.id == vehicle_id).with_for_update(key_share=True)
        )
    ).scalar_one()
    now = clock.now()
    facts = await gather_facts(session, v, now=now, limits=await offline_limits(session))
    new = derive_status(facts)
    prev = v.status
    if new.value == prev:
        return new
    v.status = new.value
    session.add(
        VehicleStatusHistory(vehicle_id=v.id, status=new.value, prev_status=prev, changed_at=now)
    )
    await session.flush()
    events.emit(
        session,
        events.Event(
            "fleet.vehicle_status_changed",
            VehicleStatusChanged(id=v.id, at=now, code=v.code, status=new, prev_status=prev),
            staff=True,
        ),
    )
    return new


async def scan_offline(session: AsyncSession) -> int:
    """Tính lại các Xe có thể đã quá mốc mất kết nối (job `fleet.status_scan`). Trả số Xe đổi."""
    now = clock.now()
    limits = await offline_limits(session)
    floor = now - min(limits.parked, limits.moving)
    heard = func.coalesce(Vehicle.last_seen_at, Vehicle.added_at)
    if _listening_since is not None:
        heard = func.greatest(heard, _listening_since)
    q = select(Vehicle.id, Vehicle.status).where(
        Vehicle.status != VehicleStatus.OFFLINE.value, heard < floor
    )
    changed = 0
    for vid, before in (await session.execute(q)).all():
        if (await recompute_status(session, vid)).value != before:
            changed += 1
    return changed
