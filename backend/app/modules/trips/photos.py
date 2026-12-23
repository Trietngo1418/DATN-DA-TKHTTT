"""Ảnh đội mũ, Ảnh trả xe, Cờ vi phạm, hạn lưu ảnh (FR-47, FR-48, NFR-24; AD-21, AD-24).

- Ảnh đội mũ: bắt buộc với xe đạp điện, tùy chọn với xe đạp; chỉ "đạt" mới mở khóa, AI lỗi
  vẫn mời chụp lại. Mỗi lượt kiểm có hạn 5 phút, dùng cho một lệnh mở của đúng Người thuê, Xe.
- Ảnh trả xe: tối đa 3 lần. AI lỗi coi như đạt. Lần 3 vẫn không đạt thì Chuyến đi tiếp tới
  khóa và mang Cờ vi phạm chờ xét. Cờ không tự dẫn tới phạt tiền hay Khóa tài khoản.
- Lời gọi AI (≤ 10 giây) nằm ngoài giao dịch CSDL.
- Ảnh chỉ phát qua `GET /media/<khóa>`: chủ ảnh và nhân viên xem được.
- Job `media.retention` xóa ảnh quá 30 ngày, giữ Ảnh trả xe của Chuyến có cờ hoặc khiếu nại.
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from fastapi import UploadFile
from sqlalchemy import exists, func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import audit, clock
from app.core.enums import PhotoKind, PhotoVerdict, VehicleType, ViolationStatus
from app.core.errors import AppError
from app.core.media_api import register_media_access
from app.core.permissions import CurrentUser
from app.core.undo import check_window, gone
from app.integrations import media
from app.integrations.ai import get_llm
from app.integrations.ai.port import Photo
from app.integrations.ai.port import PhotoVerdict as AiVerdict
from app.modules.fleet.models import Vehicle
from app.modules.trips import repo, service
from app.modules.trips.models import HelmetCheck, Trip, TripPhoto
from app.modules.wallet.models import Complaint

log = logging.getLogger(__name__)

HELMET_TTL = timedelta(minutes=5)
RETURN_MAX_ATTEMPTS = 3
RETENTION = timedelta(days=30)
# Cờ còn hiệu lực giữ ảnh; bỏ cờ thì ảnh xóa theo hạn thường.
KEEP_FLAGS = (ViolationStatus.PENDING.value, ViolationStatus.CONFIRMED.value)


def _photo_of(file: UploadFile, data: bytes) -> Photo:
    return Photo(filename=file.filename or "anh.jpg", media_type=media.CONTENT_TYPE, data=data)


async def _store_and_check(
    file: UploadFile, kind: PhotoKind, simulated: bool = False
) -> tuple[str, AiVerdict]:
    key = await media.save_upload(file)
    data = await media.read_media(key)
    assert data is not None
    llm = get_llm()
    photo = _photo_of(file, data)
    if kind == PhotoKind.HELMET:
        verdict = await llm.check_helmet_photo(photo)
    else:
        verdict = await llm.check_return_photo(photo, simulated=simulated)
    return key, verdict


def _row(
    key: str, kind: PhotoKind, renter: uuid.UUID, vehicle: uuid.UUID, v: AiVerdict, **kw: object
) -> TripPhoto:
    return TripPhoto(
        media_key=key,
        kind=kind.value,
        renter_id=renter,
        vehicle_id=vehicle,
        verdict=v.verdict,
        reason=v.reason,
        ai_meta=v.meta.model_dump(mode="json"),
        created_at=clock.now(),
        **kw,
    )


# --- Ảnh đội mũ (FR-48) ----------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class HelmetResult:
    check: HelmetCheck
    vehicle_code: str


async def helmet_check(
    session: AsyncSession, user: CurrentUser, vehicle_code: str, file: UploadFile
) -> HelmetResult:
    async with session.begin():
        v = await service._vehicle(session, vehicle_code, None)
        if v.vehicle_type == VehicleType.E_SCOOTER.value:
            raise AppError("HELMET_NOT_NEEDED", "scooter needs no helmet photo", status_code=409)
    key, verdict = await _store_and_check(file, PhotoKind.HELMET)
    async with session.begin():
        photo = _row(key, PhotoKind.HELMET, user.id, v.id, verdict)
        session.add(photo)
        await session.flush()
        now = clock.now()
        check = HelmetCheck(
            renter_id=user.id,
            vehicle_id=v.id,
            photo_id=photo.id,
            verdict=verdict.verdict,
            expires_at=now + HELMET_TTL,
            created_at=now,
        )
        session.add(check)
        await session.flush()
        return HelmetResult(check, v.code)


async def require_helmet(
    session: AsyncSession,
    user: CurrentUser,
    vehicle_id: uuid.UUID,
    vehicle_type: str,
    helmet_check_id: uuid.UUID | None,
) -> uuid.UUID | None:
    """Kiểm lượt Ảnh đội mũ trước khi gửi lệnh mở. Trả id lượt kiểm dùng cho lệnh này.

    Xe đạp điện bắt buộc lượt đạt, còn hạn, đúng Người thuê và Xe, chưa dùng. Xe đạp: gửi kèm
    thì kiểm như trên, không gửi thì bỏ qua. Scooter điện: không xét.
    """
    if vehicle_type == VehicleType.E_SCOOTER.value:
        return None
    if helmet_check_id is None:
        if vehicle_type == VehicleType.E_BIKE.value:
            raise AppError("HELMET_CHECK_REQUIRED", "helmet photo required", status_code=409)
        return None
    c = await session.get(HelmetCheck, helmet_check_id, with_for_update=True)
    ok = (
        c is not None
        and c.renter_id == user.id
        and c.vehicle_id == vehicle_id
        and c.verdict == PhotoVerdict.PASS.value
        and c.used_at is None
        and c.expires_at > clock.now()
    )
    if not ok:
        raise AppError("HELMET_CHECK_INVALID", "helmet check not usable", status_code=409)
    return helmet_check_id


async def attach_helmet(session: AsyncSession, trip: Trip, helmet_check_id: uuid.UUID) -> None:
    """Chuyến vừa tạo từ lệnh mở có Ảnh đội mũ: đánh dấu lượt kiểm đã dùng, gắn ảnh vào Chuyến."""
    c = await session.get(HelmetCheck, helmet_check_id, with_for_update=True)
    if c is None:
        return
    c.used_at = trip.started_at
    trip.helmet_check_id = c.id
    photo = await session.get(TripPhoto, c.photo_id)
    if photo is not None:
        photo.trip_id = trip.id
    await session.flush()


# --- Ảnh trả xe (FR-47) ----------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class ReturnResult:
    attempt: int
    passed: bool  # AI lỗi cũng tính là đạt
    can_retry: bool
    proceed: bool  # được sang bước khóa xe
    flagged: bool
    reason: str | None = None


async def return_photo(
    session: AsyncSession, user: CurrentUser, file: UploadFile, virtual: bool = False
) -> ReturnResult:
    """`virtual`: ảnh chụp trong cảnh 3D của màn lái xe; chỉ nhận cho Xe ảo."""
    from app.modules.trips import rides  # tránh vòng import: rides dùng module này

    async with session.begin():
        trip = await repo.open_trip_for_renter(session, user.id)
        if trip is None:
            raise rides.no_open_trip()
        if virtual and not await session.scalar(
            select(Vehicle.is_simulated).where(Vehicle.id == trip.vehicle_id)
        ):
            raise AppError("PHOTO_NOT_VIRTUAL", "not a simulated vehicle", status_code=422)
        # Vị trí cũ quá 60 giây (hoặc chưa có) thì không biết Xe đang ở đâu: app mời thử lại.
        fix = await rides._fresh_fix(session, trip.vehicle_id)
        if fix is None:
            raise AppError("LOCATION_STALE", "no fresh vehicle position", status_code=409)
        spot = await rides.station_spot(session, fix.lon, fix.lat)
        if spot is None or not spot.inside:
            # Cùng chi tiết với lỗi của bước kết thúc: app chỉ Bãi gần nhất và khoảng cách.
            details: dict[str, object] = {}
            if spot is not None:
                details = {
                    "station_id": str(spot.station_id),
                    "station_name": spot.station_name,
                    "distance_m": round(spot.distance_m),
                }
            raise AppError(
                "OUTSIDE_STATION",
                "vehicle is outside every station",
                status_code=409,
                details=details,
            )
        # Lái chung: ảnh chỉ có xe của mình, nên hai xe chồng trong một ô phải do máy chủ chặn.
        if virtual:
            from app.modules.simcontrol import drive  # tránh vòng import như trên

            code = await session.scalar(select(Vehicle.code).where(Vehicle.id == trip.vehicle_id))
            if other := await drive.clash(session, code or ""):
                raise AppError(
                    "PARKING_SPOT_TAKEN",
                    "another scooter is in this spot",
                    status_code=409,
                    details={"vehicle_code": other},
                )
        done = await session.scalar(
            select(func.count())
            .select_from(TripPhoto)
            .where(TripPhoto.trip_id == trip.id, TripPhoto.kind == PhotoKind.RETURN.value)
        )
        attempt = int(done or 0) + 1
        if attempt > RETURN_MAX_ATTEMPTS:
            raise AppError("RETURN_PHOTO_LIMIT", "return photo attempts used up", status_code=409)
        trip_id, vehicle_id = trip.id, trip.vehicle_id
    key, verdict = await _store_and_check(file, PhotoKind.RETURN, simulated=virtual)
    async with session.begin():
        trip = await session.get(Trip, trip_id, with_for_update={"key_share": True})
        assert trip is not None
        session.add(
            _row(
                key,
                PhotoKind.RETURN,
                user.id,
                vehicle_id,
                verdict,
                trip_id=trip_id,
                attempt=attempt,
            )
        )
        passed = verdict.return_counts_as_pass
        flagged = not passed and attempt >= RETURN_MAX_ATTEMPTS
        if flagged and trip.violation_status == ViolationStatus.NONE.value:
            trip.violation_status = ViolationStatus.PENDING.value
        await session.flush()
    return ReturnResult(
        attempt=attempt,
        passed=passed,
        can_retry=not passed and attempt < RETURN_MAX_ATTEMPTS,
        proceed=passed or attempt >= RETURN_MAX_ATTEMPTS,
        flagged=flagged,
        reason=verdict.reason,
    )


# --- Xét Cờ vi phạm (UC34; AD-2 `trips.review_violation`) -----------------------------------


async def review_violation(
    session: AsyncSession, trip_id: uuid.UUID, confirm: bool, actor: uuid.UUID
) -> Trip:
    trip = await session.get(Trip, trip_id, with_for_update=True)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
    if trip.violation_status != ViolationStatus.PENDING.value:
        raise AppError("VIOLATION_NOT_PENDING", "trip has no pending flag", status_code=409)
    old = trip.violation_status
    trip.violation_status = (
        ViolationStatus.CONFIRMED if confirm else ViolationStatus.DISMISSED
    ).value
    trip.reviewed_by = actor
    trip.reviewed_at = clock.now()
    await audit.record(
        session,
        actor,
        "trip.violation_review",
        "trip",
        trip.id,
        old={"violation_status": old},
        new={"violation_status": trip.violation_status},
    )
    await session.flush()
    return trip


async def undo_review(
    session: AsyncSession, trip_id: uuid.UUID, actor: uuid.UUID, since: datetime
) -> Trip:
    """Trả Cờ vi phạm về chờ xét: đúng lần xét `actor` vừa làm lúc `since`, trong 2 phút."""
    check_window(since)
    trip = await session.get(Trip, trip_id, with_for_update=True)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
    old = trip.violation_status
    if trip.reviewed_by != actor or trip.reviewed_at != since:
        raise gone()
    trip.violation_status = ViolationStatus.PENDING.value
    trip.reviewed_by = None
    trip.reviewed_at = None
    await audit.record(
        session,
        actor,
        "trip.violation_review",
        "trip",
        trip.id,
        old={"violation_status": old},
        new={"violation_status": trip.violation_status},
    )
    await session.flush()
    return trip


async def confirmed_violations(
    session: AsyncSession, renter_id: uuid.UUID, *, besides: uuid.UUID | None = None
) -> int:
    """Số vi phạm đã xác nhận của Người thuê (FR-31), có thể trừ ra Chuyến đang xem."""
    n = await session.scalar(
        select(func.count())
        .select_from(Trip)
        .where(
            Trip.renter_id == renter_id,
            Trip.violation_status == ViolationStatus.CONFIRMED.value,
            *([] if besides is None else [Trip.id != besides]),
        )
    )
    return int(n or 0)


async def trip_photos(session: AsyncSession, trip_id: uuid.UUID) -> list[TripPhoto]:
    """Ảnh của Chuyến cho Chi tiết chuyến bên quản trị (FR-53), cũ trước."""
    rows = await session.execute(
        select(TripPhoto).where(TripPhoto.trip_id == trip_id).order_by(TripPhoto.created_at)
    )
    return list(rows.scalars())


# --- Quyền xem ảnh và hạn lưu (NFR-24) -------------------------------------------------------


async def _owner(session: AsyncSession, key: str) -> uuid.UUID | None:
    return await session.scalar(select(TripPhoto.renter_id).where(TripPhoto.media_key == key))


register_media_access(_owner)


async def expired_photos(session: AsyncSession, now: datetime) -> list[TripPhoto]:
    cutoff = now - RETENTION
    has_complaint = exists().where(Complaint.trip_id == TripPhoto.trip_id)
    flagged = exists().where(Trip.id == TripPhoto.trip_id, Trip.violation_status.in_(KEEP_FLAGS))
    keep_return = (TripPhoto.kind == PhotoKind.RETURN.value) & (has_complaint | flagged)
    rows = await session.execute(
        select(TripPhoto)
        .where(TripPhoto.deleted_at.is_(None), TripPhoto.created_at < cutoff, ~keep_return)
        .with_for_update(skip_locked=True)
    )
    return list(rows.scalars())


async def run_retention(sm: async_sessionmaker[AsyncSession]) -> int:
    """Job `media.retention` (AD-23): chạy lại cùng ngày không đổi gì vì chỉ xét ảnh chưa xóa."""
    async with sm() as s, s.begin():
        now = clock.now()
        photos = await expired_photos(s, now)
        for p in photos:
            await media.delete_media(p.media_key)
            p.deleted_at = now
        await s.flush()
    if photos:
        log.info("media retention", extra={"deleted": len(photos)})
    return len(photos)
