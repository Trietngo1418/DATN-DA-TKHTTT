"""Báo hỏng (D8; story 7.1 gộp 7.2, 7.3 gộp 7.4; FR-19, FR-26, UC31–UC33, AD-21, AD-24).

- Người thuê gửi phiếu: loại lỗi, mô tả, 1–3 ảnh. Mức để trống tới khi nhân viên đặt; cột `ai_*`
  để trống ("chưa phân loại", story 9.3 điền).
- Nhân viên nhận việc rồi mới sửa loại, mức, trạng thái, ghi chú; mỗi lần sửa ghi một dòng
  `damage_report_change` (người, thời điểm, giá trị cũ và mới). Trạng thái chỉ đi tới.
- Phiếu thành "nặng, chưa xong": Xe vào bảo trì (FR-26, AD-7) và Người thuê đang đi Xe đó nhận
  yêu cầu trả xe (`trips.rides.request_return`, ghi một lần mỗi Chuyến). Xe ra bảo trì bằng tay
  (story 5.3) và bị chặn khi còn phiếu nặng chưa xong.
- Phiếu xong: người báo nhận đúng một thông báo `damage_resolved` (khóa `damage:<id>`).
- Đăng ký với mô-đun khác: chủ ảnh (`GET /media`), mục "Báo hỏng" của Người thuê (support),
  ghi chú lỗi nhẹ trên thẻ xe (fleet).

Thứ tự khóa: phiếu → Xe → Chuyến, cùng chiều với bản tin và ack (Xe trước Chuyến).
"""

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from fastapi import UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, events, media_api
from app.core.enums import (
    DamageCategory,
    DamageSeverity,
    DamageStatus,
    NotificationKind,
    VehicleType,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.core.sse_events import DamageReportEvent
from app.integrations import media
from app.modules.fleet import periods
from app.modules.fleet import service as fleet
from app.modules.fleet.models import Vehicle
from app.modules.maintenance import service
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.modules.support import cases
from app.modules.support import service as support
from app.modules.trips import rides
from app.modules.trips.models import Trip

log = logging.getLogger(__name__)

MAX_PHOTOS = 3
LIST_MAX = 50
_STATUS_ORDER = {s.value: i for i, s in enumerate(DamageStatus)}
due_at = service.due_at


def _major_open(severity: str | None, status: str) -> bool:
    return severity == DamageSeverity.MAJOR.value and status != DamageStatus.RESOLVED.value


async def _vehicle_code(session: AsyncSession, vehicle_id: uuid.UUID) -> str:
    return await fleet.vehicle_code(session, vehicle_id)


def _emit(session: AsyncSession, name: str, r: DamageReport, code: str) -> None:
    events.emit(
        session,
        events.Event(
            name,
            DamageReportEvent(
                id=r.id,
                at=r.updated_at,
                vehicle_id=r.vehicle_id,
                code=code,
                category=DamageCategory(r.category),
                severity=DamageSeverity(r.severity) if r.severity else None,
                status=DamageStatus(r.status),
            ),
            staff=True,
        ),
    )


# --- Người thuê gửi phiếu --------------------------------------------------------------------


async def submit(
    session: AsyncSession,
    user: CurrentUser,
    *,
    vehicle_code: str,
    category: DamageCategory,
    description: str,
    photos: list[UploadFile],
    trip_id: uuid.UUID | None = None,
) -> tuple[DamageReport, str]:
    """Tạo phiếu mới kèm ảnh; trả (phiếu, mã xe). Lỗi giữa chừng thì xóa ảnh đã lưu."""
    if not photos:
        raise AppError("DAMAGE_PHOTO_REQUIRED", "at least one photo", status_code=422)
    if len(photos) > MAX_PHOTOS:
        raise AppError(
            "DAMAGE_TOO_MANY_PHOTOS",
            "too many photos",
            status_code=422,
            details={"max": MAX_PHOTOS},
        )
    keys: list[str] = []
    try:
        async with session.begin():
            v = (
                await session.execute(
                    select(Vehicle.id, Vehicle.code).where(
                        Vehicle.code == vehicle_code.strip().upper()
                    )
                )
            ).first()
            if v is None:
                raise AppError(
                    "VEHICLE_NOT_FOUND",
                    "vehicle not found",
                    status_code=404,
                    details={"code": vehicle_code},
                )
            vehicle_id, code = v
            trip_id = await _trip_for(session, user.id, vehicle_id, trip_id)
            for f in photos:
                keys.append(await media.save_upload(f))
            now = clock.now()
            r = DamageReport(
                vehicle_id=vehicle_id,
                trip_id=trip_id,
                reporter_id=user.id,
                description=description.strip(),
                media_keys=keys,
                reported_category=category.value,
                category=category.value,
                status=DamageStatus.NEW.value,
                created_at=now,
                updated_at=now,
            )
            session.add(r)
            await session.flush()
            _emit(session, "maintenance.damage_report_created", r, code)
    except BaseException:
        for key in keys:
            await media.delete_media(key)
        raise
    return r, code


async def file_by_staff(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    *,
    category: DamageCategory,
    severity: DamageSeverity,
    note: str,
) -> uuid.UUID:
    """Nhân viên kiểm Xe thấy hỏng: phiếu do chính người đó báo, giữ và đang xử lý; không ảnh nên
    AI không phân loại (chỉ `damage_report_created` mới gọi AI). Giao dịch của người gọi."""
    now = clock.now()
    r = DamageReport(
        vehicle_id=vehicle_id,
        reporter_id=user.id,
        description=note.strip(),
        reported_category=category.value,
        category=category.value,
        severity=severity.value,
        status=DamageStatus.IN_PROGRESS.value,
        assignee_id=user.id,
        claimed_at=now,
        created_at=now,
        updated_at=now,
    )
    session.add(r)
    await session.flush()
    _emit(session, "maintenance.damage_report_changed", r, await _vehicle_code(session, vehicle_id))
    return r.id


async def _trip_for(
    session: AsyncSession, renter_id: uuid.UUID, vehicle_id: uuid.UUID, trip_id: uuid.UUID | None
) -> uuid.UUID | None:
    """Chuyến gắn với phiếu: Chuyến người gửi chỉ ra (phải của chính họ, đúng Xe), không thì
    Chuyến đang mở của họ trên Xe đó."""
    q = select(Trip.id).where(Trip.renter_id == renter_id, Trip.vehicle_id == vehicle_id)
    if trip_id is not None:
        found = (await session.execute(q.where(Trip.id == trip_id))).scalar_one_or_none()
        if found is None:
            raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
        return found
    return (await session.execute(q.where(Trip.ended_at.is_(None)))).scalar_one_or_none()


# --- Nhân viên: danh sách, chi tiết, sửa -----------------------------------------------------


@dataclass(frozen=True, slots=True)
class Listed:
    report: DamageReport
    code: str
    vehicle_type: VehicleType


async def search(
    session: AsyncSession,
    *,
    statuses: list[DamageStatus] | None = None,
    severities: list[DamageSeverity] | None = None,
    unclassified: bool = False,
    vehicle_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[Listed], int]:
    """Mới nhất trước. `severities` và `unclassified` (chưa đặt mức) gộp bằng HOẶC."""
    conds: list[Any] = []
    if statuses:
        conds.append(DamageReport.status.in_([s.value for s in statuses]))
    sev: list[Any] = []
    if severities:
        sev.append(DamageReport.severity.in_([s.value for s in severities]))
    if unclassified:
        sev.append(DamageReport.severity.is_(None))
    if sev:
        conds.append(or_(*sev))
    if vehicle_id is not None:
        conds.append(DamageReport.vehicle_id == vehicle_id)
    total = (
        await session.execute(select(func.count()).select_from(DamageReport).where(*conds))
    ).scalar_one()
    rows = (
        await session.execute(
            select(DamageReport, Vehicle.code, Vehicle.vehicle_type)
            .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
            .where(*conds)
            .order_by(DamageReport.created_at.desc(), DamageReport.id)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    return [Listed(r, code, VehicleType(vt)) for r, code, vt in rows], total


async def get(session: AsyncSession, report_id: uuid.UUID) -> Listed:
    row = (
        await session.execute(
            select(DamageReport, Vehicle.code, Vehicle.vehicle_type)
            .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
            .where(DamageReport.id == report_id)
        )
    ).first()
    if row is None:
        raise _not_found()
    return Listed(row[0], row[1], VehicleType(row[2]))


async def history(session: AsyncSession, report_id: uuid.UUID) -> list[DamageReportChange]:
    q = (
        select(DamageReportChange)
        .where(DamageReportChange.report_id == report_id)
        .order_by(DamageReportChange.at, DamageReportChange.id)
    )
    return list((await session.execute(q)).scalars().all())


def _not_found() -> AppError:
    return AppError("DAMAGE_REPORT_NOT_FOUND", "damage report not found", status_code=404)


@dataclass(frozen=True, slots=True)
class Patch:
    claim: bool = False
    category: DamageCategory | None = None
    severity: DamageSeverity | None = None
    status: DamageStatus | None = None
    internal_note: str | None = None

    def edits(self) -> bool:
        return any(
            x is not None for x in (self.category, self.severity, self.status, self.internal_note)
        )


def _val(x: Any) -> Any:
    return str(x) if isinstance(x, uuid.UUID | datetime) else x


async def update(
    session: AsyncSession,
    report_id: uuid.UUID,
    user: CurrentUser,
    patch: Patch,
    *,
    any_staff: bool = False,
    at: datetime | None = None,
) -> DamageReport:
    """Nhận việc, sửa loại, mức, trạng thái, ghi chú trong giao dịch của người gọi.

    `any_staff`: bước của danh sách việc (`jobs`) làm được trên phiếu người khác đã nhận, vì ai sửa
    xong xe thì người đó báo xong; phiếu vẫn giữ người nhận, lịch sử ghi người làm.
    `at`: giờ ghi vào phiếu, để một bước trên nhiều phiếu mang cùng một mốc."""
    r = (
        await session.execute(
            select(DamageReport)
            .where(DamageReport.id == report_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
    ).scalar_one_or_none()
    if r is None:
        raise _not_found()
    if r.status == DamageStatus.RESOLVED.value and (patch.claim or patch.edits()):
        raise AppError("DAMAGE_REPORT_CLOSED", "damage report already resolved", status_code=409)
    now = at or clock.now()
    changes: dict[str, dict[str, Any]] = {}

    def setf(field: str, new: Any) -> None:
        old = getattr(r, field)
        if old != new:
            changes[field] = {"from": _val(old), "to": _val(new)}
            setattr(r, field, new)

    if patch.claim and r.assignee_id != user.id:
        if r.assignee_id is not None:
            raise _taken(r)
        setf("assignee_id", user.id)
        setf("claimed_at", now)
    if patch.edits():
        if r.assignee_id is None:
            raise AppError("DAMAGE_REPORT_NOT_CLAIMED", "claim the report first", status_code=409)
        if r.assignee_id != user.id and not any_staff:
            raise _taken(r)
    was_major_open = _major_open(r.severity, r.status)
    if patch.category is not None:
        setf("category", patch.category.value)
    if patch.severity is not None:
        setf("severity", patch.severity.value)
    if patch.internal_note is not None:
        setf("internal_note", patch.internal_note.strip() or None)
    if patch.status is not None and patch.status.value != r.status:
        if _STATUS_ORDER[patch.status.value] < _STATUS_ORDER[r.status]:
            raise AppError(
                "DAMAGE_STATUS_BACKWARD",
                "status can only move forward",
                status_code=409,
                details={"from": r.status, "to": patch.status.value},
            )
        if patch.status == DamageStatus.RESOLVED and r.severity is None:
            raise AppError(
                "DAMAGE_SEVERITY_REQUIRED", "set severity before resolving", status_code=422
            )
        setf("status", patch.status.value)
        if patch.status == DamageStatus.RESOLVED:
            setf("closed_at", now)
    if not changes:
        return r
    r.updated_at = now
    session.add(DamageReportChange(report_id=r.id, actor_id=user.id, at=now, changes=changes))
    await session.flush()
    code = await _vehicle_code(session, r.vehicle_id)
    if _major_open(r.severity, r.status) and not was_major_open:
        await on_major(session, r, by=user.id)
    # Nhân viên tự đóng phiếu mình ghi lúc kiểm thì không cần báo lại cho chính mình.
    if "status" in changes and r.status == DamageStatus.RESOLVED.value and r.reporter_id != user.id:
        await support.notify(
            session,
            NotificationKind.DAMAGE_RESOLVED,
            r.reporter_id,
            f"damage:{r.id}",
            {"report_id": str(r.id), "code": code, "category": r.reported_category},
        )
    _emit(session, "maintenance.damage_report_changed", r, code)
    return r


def emit_changed(session: AsyncSession, r: DamageReport, code: str) -> None:
    _emit(session, "maintenance.damage_report_changed", r, code)


async def on_major(session: AsyncSession, r: DamageReport, *, by: uuid.UUID | None) -> None:
    """Phiếu vừa thành nặng, chưa xong: Xe vào bảo trì, Người thuê đang đi Xe đó được yêu cầu
    trả xe (một lần mỗi Chuyến, Chuyến vẫn tiếp tục)."""
    await periods.open_period(session, r.vehicle_id, by=by, note=f"damage:{r.id}")
    asked = await rides.request_return(session, r.vehicle_id, "major_damage")
    if asked:
        log.info("return requested", extra={"report_id": str(r.id)})


def _taken(r: DamageReport) -> AppError:
    return AppError(
        "DAMAGE_REPORT_TAKEN",
        "report is assigned to someone else",
        status_code=409,
        details={"assignee_id": str(r.assignee_id)},
    )


# --- Đăng ký với mô-đun khác -----------------------------------------------------------------


def _case(r: DamageReport, code: str) -> cases.Case:
    # Loại Người thuê tự chọn, không phải cột chính thức mà AI hay nhân viên có thể đã đổi (AD-21).
    result: dict[str, Any] = {
        "category": r.reported_category,
        "photos": [media_api.media_url(k) for k in r.media_keys],
    }
    if r.closed_at is not None:
        result["closed_at"] = r.closed_at.isoformat()
    return cases.Case(
        kind="damage",
        id=r.id,
        created_at=r.created_at,
        status=r.status,
        vehicle_code=code,
        content=r.description,
        result=result,
        trip_id=r.trip_id,
    )


async def _list_cases(session: AsyncSession, renter_id: uuid.UUID) -> list[cases.Case]:
    rows = await session.execute(
        select(DamageReport, Vehicle.code)
        .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
        .where(DamageReport.reporter_id == renter_id)
        .order_by(DamageReport.created_at.desc())
        .limit(LIST_MAX)
    )
    return [_case(r, code) for r, code in rows.all()]


async def _get_case(
    session: AsyncSession, case_id: uuid.UUID
) -> tuple[uuid.UUID, cases.Case] | None:
    row = (
        await session.execute(
            select(DamageReport, Vehicle.code)
            .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
            .where(DamageReport.id == case_id)
        )
    ).first()
    return None if row is None else (row[0].reporter_id, _case(row[0], row[1]))


async def _media_owner(session: AsyncSession, key: str) -> uuid.UUID | None:
    q = select(DamageReport.reporter_id).where(DamageReport.media_keys.contains([key])).limit(1)
    return (await session.execute(q)).scalar_one_or_none()


async def _notes(session: AsyncSession, codes: list[str]) -> dict[str, list[str]]:
    rows = await session.execute(select(Vehicle.id, Vehicle.code).where(Vehicle.code.in_(codes)))
    ids = {vid: code for vid, code in rows.all()}
    by_id = await service.open_minor_categories(session, list(ids))
    return {ids[vid]: kinds for vid, kinds in by_id.items()}


async def _blocked(session: AsyncSession, codes: list[str]) -> set[str]:
    rows = await session.execute(select(Vehicle.id, Vehicle.code).where(Vehicle.code.in_(codes)))
    ids = {vid: code for vid, code in rows.all()}
    return {ids[vid] for vid in await service.open_major_vehicles(session, list(ids))}


cases.register_case_source("damage", _list_cases, _get_case)
media_api.register_media_access(_media_owner)
fleet.register_damage_notes(_notes)
fleet.register_damage_block(_blocked)
