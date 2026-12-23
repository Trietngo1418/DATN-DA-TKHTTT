"""Chuyến từ lúc mở khóa tới lúc trừ Cước (story 4.8–4.13; AD-9, AD-11, AD-13).

Thứ tự (UC11, UC14):
- `request_unlock`: kiểm lại FR-10 rồi gửi lệnh mở chuyến; trả lệnh (202). Chuyến chỉ tạo trong
  `on_unlock_confirmed`, chạy trong giao dịch đổi trạng thái lệnh (AD-3), `started_at` là lúc xe
  xác nhận. `trip.unlock_command_id` UNIQUE nên ack trùng không tạo hai Chuyến.
- Mỗi bản tin của Xe đang có Chuyến: `on_telemetry` cộng dồn `actual_m` trong giao dịch nhận bản
  tin, bỏ bước nhảy quá tốc độ tối đa; Cước tạm tính chạm 80% số dư thì nhắc một lần.
- `request_end`: kiểm vị trí bằng bản tin của Xe (không dùng tọa độ client), cũ hơn 60 giây thì
  gửi lệnh còi và chờ tối đa 15 giây; ngoài mọi Bãi xe thì `OUTSIDE_STATION`; đạt thì gửi lệnh
  khóa. Gọi lại khi lệnh khóa đang chờ thì trả đúng lệnh đó.
- `on_lock_confirmed`: đóng Chuyến, Cước bằng `compute_fare`, trừ Ví khóa `trip:<id>`, thông
  báo `trip_ended` và `balance_low`. Lệnh khóa thất bại thì Chuyến vẫn mở, Cước vẫn tính.
"""

import asyncio
import logging
import math
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, events
from app.core.config import get_settings
from app.core.enums import (
    CommandKind,
    CommandPurpose,
    CommandStatus,
    NotificationKind,
    RenterKind,
    ReservationStatus,
    VehicleType,
    WalletTxnKind,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.core.sse_events import TripCommandFailed, TripEnded, TripProgress, TripStarted
from app.modules.accounts import repo as accounts_repo
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import service as catalog_service
from app.modules.catalog.models import Tariff
from app.modules.catalog.pricing import Fare, compute_fare, select_tariff
from app.modules.fleet import alerts, commands, device, parking, positions
from app.modules.fleet import status as fleet_status
from app.modules.fleet.models import Vehicle, VehicleCommand
from app.modules.support import service as support
from app.modules.trips import photos, plan, repo, service
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet

log = logging.getLogger(__name__)


# Bước giữa hai bản tin nhanh hơn mức này là GPS nhảy, không cộng vào km (AD-11).
def _no_scale(_v: Vehicle) -> int:
    return 1


# Hệ số nới ngưỡng nhảy GPS theo Xe. Mặc định 1; màn giả lập (simcontrol) gắn hệ số tua nhanh của
# Xe ảo khi cài, để Chuyến không phụ thuộc vào công cụ demo.
_jump_scale: Callable[[Vehicle], int] = _no_scale


def set_jump_scale(fn: Callable[[Vehicle], int] | None) -> None:
    global _jump_scale
    _jump_scale = fn or _no_scale


JUMP_MAX_KMH = {
    VehicleType.E_SCOOTER.value: 40.0,
    VehicleType.E_BIKE.value: 50.0,
    VehicleType.BIKE.value: 50.0,
}
STALE_AFTER = timedelta(seconds=60)
STALE_WAIT_SECONDS = 15
EARTH_M = 6_371_008.8
# Lệch Tuyến gợi ý chừng này vẫn là đi đúng tuyến (m): bề ngang đường cộng sai số GPS.
ROUTE_NEAR_M = 60.0


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * EARTH_M * math.asin(math.sqrt(a))


def elapsed_seconds(trip: Trip, at: datetime) -> int:
    return max(0, int((at - trip.started_at).total_seconds()))


async def _tariff(session: AsyncSession, trip: Trip) -> Tariff:
    t = await session.get(Tariff, trip.tariff_id)
    assert t is not None
    return t


async def running_fare(session: AsyncSession, trip: Trip, at: datetime) -> Fare:
    return compute_fare(await _tariff(session, trip), elapsed_seconds(trip, at), trip.actual_m)


async def _code(session: AsyncSession, vehicle_id: uuid.UUID) -> str:
    return await session.scalar(select(Vehicle.code).where(Vehicle.id == vehicle_id)) or ""


# --- Nguồn trạng thái cho fleet (AD-7) -------------------------------------------------------


async def vehicle_has_open_trip(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    return await repo.open_trip_for_vehicle(session, vehicle_id) is not None


async def vehicle_on_route(
    session: AsyncSession, vehicle_id: uuid.UUID, lon: float, lat: float
) -> bool:
    return await repo.near_suggested_route(session, vehicle_id, lon, lat, ROUTE_NEAR_M)


async def renter_has_open_trip(session: AsyncSession, renter_id: uuid.UUID) -> bool:
    return await repo.open_trip_for_renter(session, renter_id) is not None


# --- Mở khóa ---------------------------------------------------------------------------------


async def _pending_command(
    session: AsyncSession, *, purpose: CommandPurpose, kind: CommandKind, **where: uuid.UUID
) -> VehicleCommand | None:
    stmt = select(VehicleCommand).where(
        VehicleCommand.purpose == purpose.value,
        VehicleCommand.kind == kind.value,
        VehicleCommand.status == CommandStatus.PENDING.value,
    )
    for col, value in where.items():
        stmt = stmt.where(getattr(VehicleCommand, col) == value)
    return (await session.execute(stmt.limit(1))).scalar_one_or_none()


async def request_unlock(
    session: AsyncSession,
    user: CurrentUser,
    *,
    code: str | None,
    qr_token: str | None,
    destination_station_id: uuid.UUID | None = None,
    helmet_check_id: uuid.UUID | None = None,
) -> tuple[VehicleCommand, str]:
    """Gửi lệnh mở chuyến (trong giao dịch của người gọi). Đang có lệnh mở chờ thì trả lệnh đó."""
    pending = await _pending_command(
        session,
        purpose=CommandPurpose.TRIP_START,
        kind=CommandKind.UNLOCK,
        requested_by=user.id,
    )
    if pending is not None:
        return pending, await _code(session, pending.vehicle_id)
    # Dọn Đặt giữ quá hạn trước khi xét (Xe giữ cho người khác vẫn bị chặn).
    await service.expire_due(session, renter_id=user.id)
    check = await service.check_unlock(session, user, code=code, qr_token=qr_token)
    v = await service._vehicle(session, check.vehicle_code, None)
    # FR-48: xe đạp điện cần lượt Ảnh đội mũ đạt, còn hạn, đúng người và xe.
    helmet = await photos.require_helmet(session, user, v.id, v.vehicle_type, helmet_check_id)
    if destination_station_id is not None:
        await plan.destination(session, v.id, v.vehicle_type, destination_station_id)
    c = await commands.send_command(
        session, v.id, CommandKind.UNLOCK, CommandPurpose.TRIP_START, requested_by=user.id
    )
    await plan.save_plan(session, user, c.id, v, destination_station_id, helmet)
    return c, v.code


async def on_unlock_confirmed(session: AsyncSession, r: commands.CommandResult) -> None:
    """Callback của lệnh mở chuyến (AD-3): tạo Chuyến khi xe xác nhận mở."""
    if r.kind != CommandKind.UNLOCK or r.requested_by is None:
        return
    code = await _code(session, r.vehicle_id)
    if r.status != CommandStatus.SUCCEEDED:
        events.emit(
            session,
            events.Event(
                "trips.unlock_failed",
                TripCommandFailed(id=r.id, at=r.at, vehicle_code=code),
                renter_id=r.requested_by,
            ),
        )
        return
    renter = await accounts_repo.get(session, r.requested_by)
    v = await session.get(Vehicle, r.vehicle_id)
    if renter is None or renter.renter_kind is None or v is None:
        log.error("unlock confirmed without renter or vehicle", extra={"command_id": str(r.id)})
        return
    tariff = await select_tariff(
        session, RenterKind(renter.renter_kind), VehicleType(v.vehicle_type), r.at
    )
    pos = await positions.vehicle_position(session, v.id)
    trip = Trip(
        renter_id=renter.id,
        vehicle_id=v.id,
        tariff_id=tariff.id,
        unlock_command_id=r.id,
        started_at=r.at,
        last_lon=pos[0] if pos else None,
        last_lat=pos[1] if pos else None,
        last_fix_at=r.at if pos else None,
    )
    try:
        async with session.begin_nested():
            session.add(trip)
            await session.flush()
    except IntegrityError:
        # Ack trùng đã có Chuyến, hoặc Người thuê đã có Chuyến khác (không nên xảy ra).
        log.error("trip not created on unlock ack", extra={"command_id": str(r.id)})
        return
    helmet = await plan.apply_plan(session, trip, r.id)
    if helmet is not None:
        await photos.attach_helmet(session, trip, helmet)
    held = await repo.active_for_renter(session, renter.id, for_update=True)
    if held is not None and held.vehicle_id == v.id:
        held.status = ReservationStatus.USED.value
        held.ended_at = r.at
        await session.flush()
    events.emit(
        session,
        events.Event(
            "trips.trip_started",
            TripStarted(id=trip.id, at=r.at, vehicle_code=v.code, command_id=r.id),
            renter_id=renter.id,
        ),
    )


async def route_estimate(
    session: AsyncSession, user: CurrentUser, vehicle_code: str, station_id: uuid.UUID
) -> plan.Plan:
    async with session.begin():
        return await plan.estimate(session, user, vehicle_code, station_id)


async def change_destination(
    session: AsyncSession, user: CurrentUser, station_id: uuid.UUID
) -> plan.Plan:
    async with session.begin():
        _, p = await plan.change_destination(session, user, station_id)
        return p


async def guide(session: AsyncSession, user: CurrentUser, station_id: uuid.UUID) -> plan.Plan:
    async with session.begin():
        return await plan.guide(session, user, station_id)


# --- Bản tin trong Chuyến (AD-11) ------------------------------------------------------------


async def on_telemetry(
    session: AsyncSession, v: Vehicle, lon: float, lat: float, at: datetime
) -> None:
    trip = await repo.open_trip_for_vehicle(session, v.id, for_update=True)
    if trip is None:
        return
    if trip.last_fix_at is not None and trip.last_lon is not None and trip.last_lat is not None:
        dt = (at - trip.last_fix_at).total_seconds()
        if dt > 0:
            d = haversine_m(trip.last_lon, trip.last_lat, lon, lat)
            jump_max = JUMP_MAX_KMH.get(v.vehicle_type, 50.0) * _jump_scale(v)
            if d / dt * 3.6 <= jump_max:
                trip.actual_m += round(d)
            else:
                log.info("gps jump skipped", extra={"trip_id": str(trip.id), "m": round(d)})
    if trip.last_fix_at is None or at >= trip.last_fix_at:
        trip.last_lon, trip.last_lat, trip.last_fix_at = lon, lat, at
    await plan.check_off_route(session, trip, lon, lat, at)
    fare = await running_fare(session, trip, at)
    if trip.fare_warned_at is None:
        bal = await wallet.balance_of(session, trip.renter_id)
        # Cước tạm tính chạm `fare_warn_pct` (80%) số dư: nhắc một lần mỗi Chuyến (FR-12, AD-33).
        if bal.balance > 0 and fare.total * 100 >= bal.balance * get_settings().fare_warn_pct:
            trip.fare_warned_at = at
            await support.notify(
                session,
                NotificationKind.FARE_80,
                trip.renter_id,
                f"fare80:{trip.id}",
                {
                    "trip_id": str(trip.id),
                    "code": v.code,
                    "fare": fare.total,
                    "balance": bal.balance,
                },
            )
    await session.flush()
    events.emit(
        session,
        events.Event(
            "trips.trip_updated",
            TripProgress(
                id=trip.id,
                at=at,
                seconds=elapsed_seconds(trip, at),
                actual_m=trip.actual_m,
                fare=fare.total,
            ),
            renter_id=trip.renter_id,
        ),
    )


# --- Trả xe ----------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class Spot:
    station_id: uuid.UUID
    station_name: str
    distance_m: float
    inside: bool


async def station_spot(session: AsyncSession, lon: float, lat: float) -> Spot | None:
    near = await catalog_repo.nearest_station(session, lon, lat)
    if near is None:
        return None
    inside = await catalog_repo.within_station(session, near.id, lon, lat)
    return Spot(near.id, near.name, near.distance_m, inside)


def no_open_trip() -> AppError:
    return AppError("TRIP_NOT_FOUND", "no open trip", status_code=404)


async def _fresh_fix(session: AsyncSession, vehicle_id: uuid.UUID) -> positions.Fix | None:
    fix = await positions.last_fix(session, vehicle_id)
    if fix is None or clock.now() - fix.received_at > STALE_AFTER:
        return None
    return fix


async def _send_lock(
    session: AsyncSession, trip: Trip, fix: positions.Fix
) -> tuple[VehicleCommand, str]:
    # FR-13: trong Vùng cấm đỗ thì từ chối trước, chỉ tới Bãi gần nhất đỗ được.
    if await catalog_service.in_no_parking_zone(session, fix.lon, fix.lat):
        near = await catalog_service.nearest_parkable_station(session, fix.lon, fix.lat)
        raise AppError(
            "IN_NO_PARKING_ZONE",
            "vehicle is inside a no-parking zone",
            status_code=409,
            details={
                "nearest_parkable_station": None
                if near is None
                else {
                    "station_id": str(near.id),
                    "station_name": near.name,
                    "distance_m": round(near.distance_m),
                }
            },
        )
    spot = await station_spot(session, fix.lon, fix.lat)
    if spot is None or not spot.inside:
        details: dict[str, object] = {}
        if spot is not None:
            details = {
                "station_id": str(spot.station_id),
                "station_name": spot.station_name,
                "distance_m": round(spot.distance_m),
            }
        raise AppError(
            "OUTSIDE_STATION", "vehicle is outside every station", status_code=409, details=details
        )
    c = await commands.send_command(
        session,
        trip.vehicle_id,
        CommandKind.LOCK,
        CommandPurpose.TRIP_END,
        requested_by=trip.renter_id,
    )
    return c, await _code(session, trip.vehicle_id)


Waiter = Callable[[AsyncSession, uuid.UUID, datetime], Awaitable[bool]]


async def wait_for_fix(session: AsyncSession, vehicle_id: uuid.UUID, since: datetime) -> bool:
    """Chờ bản tin mới hơn `since`, tối đa 15 giây (AD-9). Mỗi lần hỏi một giao dịch ngắn."""
    for _ in range(STALE_WAIT_SECONDS * 2):
        await asyncio.sleep(0.5)
        async with session.begin():
            fix = await positions.last_fix(session, vehicle_id)
        if fix is not None and fix.received_at > since:
            return True
    return False


async def request_end(
    session: AsyncSession, user: CurrentUser, *, waiter: Waiter = wait_for_fix
) -> tuple[VehicleCommand, str]:
    """Kết thúc Chuyến: kiểm vị trí rồi gửi lệnh khóa. Mỗi bước một giao dịch ngắn."""
    async with session.begin():
        trip = await repo.open_trip_for_renter(session, user.id)
        if trip is None:
            raise no_open_trip()
        pending = await _pending_command(
            session,
            purpose=CommandPurpose.TRIP_END,
            kind=CommandKind.LOCK,
            vehicle_id=trip.vehicle_id,
        )
        if pending is not None:
            return pending, await _code(session, trip.vehicle_id)
        fix = await _fresh_fix(session, trip.vehicle_id)
        if fix is not None:
            return await _send_lock(session, trip, fix)
        vehicle_id, asked_at = trip.vehicle_id, clock.now()
        # Bản tin cũ: còi để Xe gửi bản tin mới (Trình giả lập gửi ngay sau mỗi lệnh).
        await commands.send_command(
            session, vehicle_id, CommandKind.BEEP, CommandPurpose.TRIP_END, requested_by=user.id
        )
    if not await waiter(session, vehicle_id, asked_at):
        raise AppError("LOCATION_STALE", "no fresh vehicle position", status_code=409)
    async with session.begin():
        trip = await repo.open_trip_for_renter(session, user.id)
        if trip is None:
            raise no_open_trip()
        fix = await positions.last_fix(session, trip.vehicle_id)
        if fix is None:
            raise AppError("LOCATION_STALE", "no fresh vehicle position", status_code=409)
        return await _send_lock(session, trip, fix)


async def on_lock_confirmed(session: AsyncSession, r: commands.CommandResult) -> None:
    """Callback của lệnh đóng chuyến (AD-3): đóng Chuyến, trừ Ví đúng một lần."""
    if r.kind != CommandKind.LOCK:
        return
    trip = await repo.open_trip_for_vehicle(session, r.vehicle_id, for_update=True)
    if trip is None:
        return
    code = await _code(session, r.vehicle_id)
    if r.status != CommandStatus.SUCCEEDED:
        events.emit(
            session,
            events.Event(
                "trips.lock_failed",
                TripCommandFailed(id=r.id, at=r.at, vehicle_code=code, trip_id=trip.id),
                renter_id=trip.renter_id,
            ),
        )
        return
    seconds = elapsed_seconds(trip, r.at)
    fix = await positions.last_fix(session, r.vehicle_id)
    spot = await station_spot(session, fix.lon, fix.lat) if fix else None
    trip.end_station_id = spot.station_id if spot and spot.inside else None
    if trip.end_station_id is not None:  # Xe trả trong Bãi nào thì thuộc Bãi đó
        await parking.park_after_trip(session, r.vehicle_id, trip.end_station_id)
    # FR-14: đúng tuyến, trả đúng Bãi điểm đến thì km theo Tuyến gợi ý; còn lại theo thực tế.
    trip.billed_by_route = plan.bills_by_route(trip)
    billed_m = trip.suggested_route_m if trip.billed_by_route else trip.actual_m
    assert billed_m is not None
    fare = compute_fare(await _tariff(session, trip), seconds, billed_m)
    trip.ended_at = r.at
    trip.lock_command_id = r.id
    trip.billed_m = billed_m
    trip.billed_minutes = fare.minutes
    trip.fare = fare.total
    for hook in list(_end_hooks):
        await hook(session, trip)
    await session.flush()
    txn = None
    if fare.total > 0:
        txn = await wallet.apply_txn(
            session,
            trip.renter_id,
            WalletTxnKind.TRIP_CHARGE,
            fare.total,
            f"trip:{trip.id}",
            trip_id=trip.id,
        )
    await support.notify(
        session,
        NotificationKind.TRIP_ENDED,
        trip.renter_id,
        f"trip:{trip.id}",
        {
            "trip_id": str(trip.id),
            "code": code,
            "fare": fare.total,
            "minutes": fare.minutes,
            "billed_m": billed_m,
            "by_route": trip.billed_by_route,
        },
    )
    if txn is not None and txn.balance_after < get_settings().min_unlock_balance:
        await support.notify(
            session,
            NotificationKind.BALANCE_LOW,
            trip.renter_id,
            f"low:{txn.id}",
            {"balance": txn.balance_after, "debt": txn.debt_after},
        )
    events.emit(
        session,
        events.Event(
            "trips.trip_ended",
            TripEnded(
                id=trip.id,
                at=r.at,
                vehicle_code=code,
                fare=fare.total,
                billed_m=billed_m,
                billed_minutes=fare.minutes,
            ),
            renter_id=trip.renter_id,
        ),
    )


# Việc thêm khi Chuyến đóng, trong cùng giao dịch (story 10.4 đặt Điểm lái).
EndHook = Callable[[AsyncSession, Trip], Awaitable[None]]
_end_hooks: list[EndHook] = []


def register_end_hook(fn: EndHook) -> None:
    if fn not in _end_hooks:
        _end_hooks.append(fn)


# --- Yêu cầu trả xe vì Báo hỏng nặng (FR-26) -------------------------------------------------


async def request_return(session: AsyncSession, vehicle_id: uuid.UUID, reason: str) -> bool:
    """Ghi `return_requested_at` một lần và báo Người thuê đang đi Xe đó. Chuyến tiếp tục."""
    trip = await repo.open_trip_for_vehicle(session, vehicle_id, for_update=True)
    if trip is None or trip.return_requested_at is not None:
        return False
    trip.return_requested_at = clock.now()
    await session.flush()
    await support.notify(
        session,
        NotificationKind.RETURN_REQUESTED,
        trip.renter_id,
        f"return:{trip.id}",
        {"trip_id": str(trip.id), "code": await _code(session, vehicle_id), "reason": reason},
    )
    return True


# --- Đăng ký với fleet -----------------------------------------------------------------------

fleet_status.register_trip_source(vehicle_has_open_trip)
fleet_status.register_route_source(vehicle_on_route)
commands.register_callback(CommandPurpose.TRIP_START, on_unlock_confirmed)
commands.register_callback(CommandPurpose.TRIP_END, on_lock_confirmed)
device.register_telemetry_hook(on_telemetry)


# --- Lời gọi của endpoint: mỗi lời gọi tự mở giao dịch ---------------------------------------


@dataclass(frozen=True, slots=True)
class CommandView:
    command_id: uuid.UUID
    vehicle_code: str
    status: str
    deadline_at: datetime
    trip_id: uuid.UUID | None


def _cmd_view(c: VehicleCommand, code: str, trip_id: uuid.UUID | None = None) -> CommandView:
    return CommandView(c.id, code, c.status, c.deadline_at, trip_id)


async def unlock(
    session: AsyncSession,
    user: CurrentUser,
    *,
    code: str | None,
    qr_token: str | None,
    destination_station_id: uuid.UUID | None = None,
    helmet_check_id: uuid.UUID | None = None,
) -> CommandView:
    async with session.begin():
        c, vcode = await request_unlock(
            session,
            user,
            code=code,
            qr_token=qr_token,
            destination_station_id=destination_station_id,
            helmet_check_id=helmet_check_id,
        )
        return _cmd_view(c, vcode)


async def _own_command(
    session: AsyncSession, user: CurrentUser, command_id: uuid.UUID, purpose: CommandPurpose
) -> tuple[VehicleCommand, str]:
    found = await commands.command_with_code(session, command_id)
    if found is None or found[0].requested_by != user.id or found[0].purpose != purpose.value:
        raise AppError("COMMAND_NOT_FOUND", "command not found", status_code=404)
    return found


async def unlock_status(
    session: AsyncSession, user: CurrentUser, command_id: uuid.UUID
) -> CommandView:
    async with session.begin():
        c, vcode = await _own_command(session, user, command_id, CommandPurpose.TRIP_START)
        trip = await repo.trip_by_unlock_command(session, c.id)
        return _cmd_view(c, vcode, trip.id if trip else None)


async def end(
    session: AsyncSession, user: CurrentUser, *, waiter: Waiter = wait_for_fix
) -> CommandView:
    c, vcode = await request_end(session, user, waiter=waiter)
    async with session.begin():
        trip = await repo.open_trip_for_renter(session, user.id)
        return _cmd_view(c, vcode, trip.id if trip else None)


async def end_status(
    session: AsyncSession, user: CurrentUser, command_id: uuid.UUID
) -> CommandView:
    async with session.begin():
        c, vcode = await _own_command(session, user, command_id, CommandPurpose.TRIP_END)
        trip = await repo.trip_by_lock_command(session, c.id)
        if trip is None:
            open_trip = await repo.open_trip_for_renter(session, user.id)
            trip = open_trip
        return _cmd_view(c, vcode, trip.id if trip else None)


@dataclass(frozen=True, slots=True)
class CurrentTrip:
    trip: Trip
    vehicle_code: str
    vehicle_type: str
    battery_pct: int | None
    lon: float | None
    lat: float | None
    seconds: int
    fare: Fare
    balance: int
    end_command_id: uuid.UUID | None
    destination_name: str | None
    route: list[tuple[float, float]] | None
    spot: Spot | None
    out_of_zone: bool


async def current(session: AsyncSession, user: CurrentUser) -> CurrentTrip:
    async with session.begin():
        trip = await repo.open_trip_for_renter(session, user.id)
        if trip is None:
            raise no_open_trip()
        v = await session.get(Vehicle, trip.vehicle_id)
        assert v is not None
        now = clock.now()
        pos = await positions.vehicle_position(session, v.id)
        pending = await _pending_command(
            session, purpose=CommandPurpose.TRIP_END, kind=CommandKind.LOCK, vehicle_id=v.id
        )
        bal = await wallet.balance_of(session, user.id)
        dest = None
        if trip.destination_station_id is not None:
            dest = (await catalog_service.station_names(session)).get(
                str(trip.destination_station_id)
            )
        return CurrentTrip(
            trip=trip,
            vehicle_code=v.code,
            vehicle_type=v.vehicle_type,
            battery_pct=None if v.vehicle_type == VehicleType.BIKE.value else v.battery_pct,
            lon=pos[0] if pos else None,
            lat=pos[1] if pos else None,
            seconds=elapsed_seconds(trip, now),
            fare=await running_fare(session, trip, now),
            balance=bal.balance,
            end_command_id=pending.id if pending else None,
            destination_name=dest,
            route=await plan.route_line(session, trip),
            spot=await station_spot(session, pos[0], pos[1]) if pos else None,
            out_of_zone=pos is not None
            and await alerts.out_of_zone(
                session, v.id, VehicleType(v.vehicle_type), pos[0], pos[1]
            ),
        )


@dataclass(frozen=True, slots=True)
class TripDetail:
    trip: Trip
    vehicle_code: str
    vehicle_type: str
    fare: Fare | None
    end_station_name: str | None


async def _detail(session: AsyncSession, trip: Trip) -> TripDetail:
    v = await session.get(Vehicle, trip.vehicle_id)
    assert v is not None
    fare = None
    if trip.ended_at is not None and trip.billed_m is not None:
        fare = compute_fare(
            await _tariff(session, trip), elapsed_seconds(trip, trip.ended_at), trip.billed_m
        )
    station = None
    if trip.end_station_id is not None:
        station = (await catalog_service.station_names(session)).get(str(trip.end_station_id))
    return TripDetail(trip, v.code, v.vehicle_type, fare, station)


async def my_trip(session: AsyncSession, user: CurrentUser, trip_id: uuid.UUID) -> TripDetail:
    async with session.begin():
        trip = await session.get(Trip, trip_id)
        if trip is None or trip.renter_id != user.id:
            raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
        return await _detail(session, trip)


TRACK_MAX = 1000


async def my_track(
    session: AsyncSession, user: CurrentUser, trip_id: uuid.UUID
) -> list[tuple[float, float]]:
    """Lộ trình một Chuyến của chính mình dựng từ bản tin của Xe (FR-18, NFR-05).

    Chuyến đang chạy thì tới bây giờ. Quá `TRACK_MAX` điểm thì lấy cách quãng, giữ điểm cuối.
    """
    async with session.begin():
        trip = await session.get(Trip, trip_id)
        if trip is None or trip.renter_id != user.id:
            raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
        end = trip.ended_at or clock.now()
        pts = await positions.track(
            session, trip.vehicle_id, trip.started_at, end, seeded=trip.is_seed
        )
    if len(pts) > TRACK_MAX:
        step = math.ceil(len(pts) / TRACK_MAX)
        pts = pts[::step] if (len(pts) - 1) % step == 0 else [*pts[::step], pts[-1]]
    return pts


PAGE_MAX = 50


async def my_trips(
    session: AsyncSession, user: CurrentUser, *, page: int, page_size: int
) -> tuple[list[TripDetail], int]:
    size = min(page_size, PAGE_MAX)
    async with session.begin():
        rows, total = await repo.list_trips(session, user.id, offset=(page - 1) * size, limit=size)
        return [await _detail(session, t) for t in rows], total


async def rate(
    session: AsyncSession, user: CurrentUser, trip_id: uuid.UUID, rating: int, comment: str | None
) -> TripDetail:
    """Đánh giá một Chuyến đã kết thúc của chính mình (story 4.14); đánh giá lại thì ghi đè."""
    async with session.begin():
        trip = await session.get(Trip, trip_id, with_for_update=True)
        if trip is None or trip.renter_id != user.id:
            raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
        if trip.ended_at is None:
            raise AppError("TRIP_NOT_ENDED", "trip is still open", status_code=409)
        trip.rating = rating
        trip.comment = comment or None
        await session.flush()
        return await _detail(session, trip)
