"""Nghiệp vụ trips. Story 4.6: Đặt giữ Xe (FR-08) và kiểm điều kiện mở khóa (FR-10).
Chuyến (mở khóa, bản tin, trả xe, Cước) ở `rides.py`.

Trạng thái Xe "đã đặt giữ" do fleet suy ra (AD-7): trips đăng ký nguồn
`has_active_reservation` rồi gọi `fleet.status.recompute_status` sau mỗi thay đổi.
Hàm ghép được dùng giao dịch của người gọi; các hàm cho endpoint tự mở giao dịch.
"""

import uuid
from dataclasses import dataclass, replace
from datetime import datetime, timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import get_settings
from app.core.enums import ReservationStatus, UnlockRefusal, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet import service as fleet
from app.modules.fleet import status as fleet_status
from app.modules.fleet.repo import RentVehicle
from app.modules.maintenance import service as maintenance
from app.modules.trips import repo
from app.modules.trips.models import Reservation
from app.modules.wallet import service as wallet

ELECTRIC = frozenset({VehicleType.E_SCOOTER.value, VehicleType.E_BIKE.value})
# Xe đã đặt giữ cho chính người hỏi vẫn mở khóa được; pin yếu xét riêng bằng BATTERY_LOW.
_RENTABLE = frozenset(
    {VehicleStatus.AVAILABLE.value, VehicleStatus.LOW_BATTERY.value, VehicleStatus.RESERVED.value}
)


async def has_active_reservation(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    return await repo.active_for_vehicle(session, vehicle_id) is not None


fleet_status.register_reservation_source(has_active_reservation)


async def has_open_trip(session: AsyncSession, renter_id: uuid.UUID) -> bool:
    """Người thuê có Chuyến đang mở không (FR-10 `HAS_ACTIVE_TRIP`)."""
    return await repo.open_trip_for_renter(session, renter_id) is not None


async def _vehicle(session: AsyncSession, code: str | None, qr_token: str | None) -> RentVehicle:
    v = await fleet.rent_vehicle(session, code=code, qr_token=qr_token)
    if v is None:
        raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
    return v


async def expire_due(session: AsyncSession, now: datetime | None = None, **scope) -> int:
    """Hủy các Đặt giữ quá hạn (job `reservations.expire`) và tính lại trạng thái Xe."""
    vehicle_ids = await repo.close_due(session, now or clock.now(), **scope)
    for vid in vehicle_ids:
        await fleet_status.recompute_status(session, vid)
    return len(vehicle_ids)


async def reserve(session: AsyncSession, renter_id: uuid.UUID, vehicle_code: str) -> Reservation:
    now = clock.now()
    v = await _vehicle(session, vehicle_code, None)
    # Dọn lượt quá hạn của chính Xe và Người thuê này, không chờ job 15 giây.
    await expire_due(session, now, vehicle_id=v.id)
    await expire_due(session, now, renter_id=renter_id)
    if await repo.active_for_renter(session, renter_id) is not None:
        raise AppError("RESERVATION_EXISTS", "renter already holds a vehicle", status_code=409)
    if v.status != VehicleStatus.AVAILABLE.value:
        raise AppError(
            "VEHICLE_UNAVAILABLE",
            "vehicle cannot be reserved",
            status_code=409,
            details={"status": v.status},
        )
    minutes = await catalog_settings.get(session, "reservation_hold_minutes")
    row = Reservation(
        renter_id=renter_id,
        vehicle_id=v.id,
        status=ReservationStatus.ACTIVE.value,
        created_at=now,
        expires_at=now + timedelta(minutes=minutes),
    )
    try:
        async with session.begin_nested():
            session.add(row)
            await session.flush()
    except IntegrityError as exc:
        # Hai người bấm giữ cùng lúc: partial unique index chặn người sau (AD-8).
        raise AppError("VEHICLE_UNAVAILABLE", "vehicle just got reserved", status_code=409) from exc
    await fleet_status.recompute_status(session, v.id)
    return row


async def cancel_current(session: AsyncSession, renter_id: uuid.UUID) -> Reservation:
    row = await repo.active_for_renter(session, renter_id, for_update=True)
    if row is None:
        raise AppError("RESERVATION_NOT_FOUND", "no active reservation", status_code=404)
    row.status = ReservationStatus.CANCELLED.value
    row.ended_at = clock.now()
    await session.flush()
    await fleet_status.recompute_status(session, row.vehicle_id)
    return row


@dataclass(frozen=True, slots=True)
class UnlockCheck:
    vehicle_code: str
    vehicle_type: str
    helmet_required: bool


async def unlock_refusals(
    session: AsyncSession, user: CurrentUser, v: RentVehicle
) -> list[UnlockRefusal]:
    """Các lý do trượt FR-10, theo thứ tự nhóm Người thuê rồi Xe."""
    reasons: list[UnlockRefusal] = []
    bal = await wallet.balance_of(session, user.id)
    if user.account_locked:
        reasons.append(UnlockRefusal.ACCOUNT_LOCKED)
    if await has_open_trip(session, user.id):
        reasons.append(UnlockRefusal.HAS_ACTIVE_TRIP)
    if bal.debt > 0:
        # Có Nợ cước thì số dư luôn bằng 0 (khoản cộng trả nợ trước): chỉ báo nợ, một cách gỡ.
        reasons.append(UnlockRefusal.HAS_DEBT)
    elif bal.balance < get_settings().min_unlock_balance:
        reasons.append(UnlockRefusal.BALANCE_LOW)
    if v.vehicle_type in ELECTRIC and v.battery_pct < get_settings().low_battery_pct:
        reasons.append(UnlockRefusal.BATTERY_LOW)
    if await maintenance.has_open_major(session, v.id):
        reasons.append(UnlockRefusal.MAJOR_DAMAGE_OPEN)
    return reasons


async def check_unlock(
    session: AsyncSession, user: CurrentUser, *, code: str | None, qr_token: str | None
) -> UnlockCheck:
    v = await _vehicle(session, code, qr_token)
    held = await repo.active_for_vehicle(session, v.id)
    if v.status not in _RENTABLE or (held is not None and held.renter_id != user.id):
        # Báo hỏng nặng chưa xong đưa Xe vào bảo trì (story 7.3): nói đúng lý do FR-10.
        if await maintenance.has_open_major(session, v.id):
            raise AppError(
                "UNLOCK_REFUSED",
                "unlock conditions not met",
                status_code=409,
                details={"reasons": [UnlockRefusal.MAJOR_DAMAGE_OPEN.value]},
            )
        raise AppError(
            "VEHICLE_UNAVAILABLE",
            "vehicle cannot be unlocked now",
            status_code=409,
            details={"status": v.status},
        )
    reasons = await unlock_refusals(session, user, v)
    if reasons:
        raise AppError(
            "UNLOCK_REFUSED",
            "unlock conditions not met",
            status_code=409,
            details={"reasons": [r.value for r in reasons]},
        )
    return UnlockCheck(
        vehicle_code=v.code,
        vehicle_type=v.vehicle_type,
        # Ảnh đội mũ trước khi mở khóa xe đạp điện (story 9.4).
        helmet_required=v.vehicle_type == VehicleType.E_BIKE.value,
    )


# Lời gọi của endpoint và job: mỗi lời gọi một giao dịch.


@dataclass(frozen=True, slots=True)
class ReservationView:
    id: uuid.UUID
    vehicle_code: str
    expires_at: datetime
    seconds_left: int
    station_id: uuid.UUID | None


async def _view(session: AsyncSession, row: Reservation) -> ReservationView:
    code, station_id = await fleet.vehicle_code_station(session, row.vehicle_id)
    left = max(0, int((row.expires_at - clock.now()).total_seconds()))
    return ReservationView(row.id, code, row.expires_at, left, station_id)


async def create_reservation(
    session: AsyncSession, user: CurrentUser, vehicle_code: str
) -> ReservationView:
    # FR-31: tài khoản bị Quản trị viên khóa không giữ xe được (mở khóa đã chặn ở FR-10).
    if user.account_locked:
        raise AppError("ACCOUNT_LOCKED", "account is locked", status_code=403)
    async with session.begin():
        return await _view(session, await reserve(session, user.id, vehicle_code))


async def current_reservation(session: AsyncSession, user: CurrentUser) -> ReservationView:
    async with session.begin():
        await expire_due(session, renter_id=user.id)
        row = await repo.active_for_renter(session, user.id)
        if row is None:
            raise AppError("RESERVATION_NOT_FOUND", "no active reservation", status_code=404)
        return await _view(session, row)


async def cancel_reservation(session: AsyncSession, user: CurrentUser) -> ReservationView:
    async with session.begin():
        row = await cancel_current(session, user.id)
        view = await _view(session, row)
    return replace(view, seconds_left=0)


async def unlock_check(
    session: AsyncSession, user: CurrentUser, *, code: str | None, qr_token: str | None
) -> UnlockCheck:
    async with session.begin():
        return await check_unlock(session, user, code=code, qr_token=qr_token)
