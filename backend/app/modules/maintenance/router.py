"""Endpoint Báo hỏng (spine: `POST /me/damage-reports`; `GET`, `PATCH /staff/damage-reports`).

`/me`: Người thuê gửi phiếu kèm ảnh (form multipart); phản hồi không có trường `ai_*`, ghi chú
nội bộ hay người xử lý (AD-21). Người thuê theo dõi phiếu qua `GET /me/cases` (support).
`/staff`: danh sách lọc theo trạng thái, mức, Xe; chi tiết kèm lịch sử đổi; sửa phiếu.
"""

import uuid
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import SessionDep
from app.core.enums import DamageCategory, DamageSeverity, DamageStatus, VehicleType
from app.core.media_api import media_url
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts import repo as accounts_repo
from app.modules.maintenance import damage

PAGE_SIZE = 50

me = APIRouter(prefix="/me", tags=["maintenance"])
staff = APIRouter(prefix="/staff", tags=["maintenance"])
Reporter = Annotated[CurrentUser, Depends(require(Perm.DAMAGE_REPORT))]
Handler = Annotated[CurrentUser, Depends(require(Perm.DAMAGE_HANDLE))]


# --- Schema ----------------------------------------------------------------------------------


class MyDamageReportOut(BaseModel):
    """Phiếu của chính Người thuê: không có `ai_*`, ghi chú nội bộ, người xử lý (AD-21)."""

    id: uuid.UUID
    vehicle_code: str
    trip_id: uuid.UUID | None
    category: DamageCategory
    description: str
    photos: list[str] = Field(description="Đường dẫn `GET /api/v1/media/<khóa>`")
    status: DamageStatus
    created_at: datetime
    closed_at: datetime | None


class DamageReportOut(BaseModel):
    id: uuid.UUID
    vehicle_id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    trip_id: uuid.UUID | None
    reporter_id: uuid.UUID
    reporter_name: str | None
    description: str
    photos: list[str] = Field(description="Đường dẫn `GET /api/v1/media/<khóa>`")
    category: DamageCategory = Field(
        description="Loại lỗi chính thức: lúc gửi bằng loại Người thuê chọn; AI chép gợi ý vào "
        "nếu phiếu chưa xong và chưa nhân viên nào sửa loại; nhân viên sửa thì giữ theo nhân viên"
    )
    reported_category: DamageCategory = Field(
        description="Loại Người thuê chọn lúc gửi; không đổi khi AI, nhân viên đổi loại (AD-21)"
    )
    severity: DamageSeverity | None = Field(description="Mức do nhân viên đặt; null là chưa đặt")
    ai_category: DamageCategory | None = Field(description="Gợi ý AI; null là chưa phân loại")
    ai_severity: DamageSeverity | None
    status: DamageStatus
    assignee_id: uuid.UUID | None
    assignee_name: str | None
    internal_note: str | None
    created_at: datetime
    claimed_at: datetime | None
    updated_at: datetime
    closed_at: datetime | None
    due_at: datetime = Field(description="Hạn xử lý: nặng 48 giờ, còn lại 7 ngày từ lúc gửi")


class DamageReportPage(BaseModel):
    items: list[DamageReportOut]
    total: int
    page: int
    page_size: int


class DamageChangeOut(BaseModel):
    at: datetime
    actor_id: uuid.UUID | None
    actor_name: str | None
    changes: dict[str, Any] = Field(description='{trường: {"from": cũ, "to": mới}}')


class DamageReportDetailOut(DamageReportOut):
    changes: list[DamageChangeOut]


class DamageReportPatchIn(BaseModel):
    """Mọi trường đều tùy chọn. Sửa loại, mức, trạng thái, ghi chú cần đã nhận việc (gửi kèm
    `claim: true` trong cùng yêu cầu được)."""

    model_config = ConfigDict(extra="forbid")

    claim: bool = Field(False, description="Nhận việc: người gọi thành người xử lý")
    category: DamageCategory | None = None
    severity: DamageSeverity | None = None
    status: DamageStatus | None = Field(None, description="Chỉ đi tới: mới → đang xử lý → đã xong")
    internal_note: str | None = Field(None, max_length=2000)


# --- Chuyển đổi ------------------------------------------------------------------------------


def _out(item: damage.Listed, names: dict[uuid.UUID, str]) -> dict[str, Any]:
    r = item.report
    return {
        "id": r.id,
        "vehicle_id": r.vehicle_id,
        "vehicle_code": item.code,
        "vehicle_type": item.vehicle_type,
        "trip_id": r.trip_id,
        "reporter_id": r.reporter_id,
        "reporter_name": names.get(r.reporter_id),
        "description": r.description,
        "photos": [media_url(k) for k in r.media_keys],
        "category": r.category,
        "reported_category": r.reported_category,
        "severity": r.severity,
        "ai_category": r.ai_category,
        "ai_severity": r.ai_severity,
        "status": r.status,
        "assignee_id": r.assignee_id,
        "assignee_name": names.get(r.assignee_id) if r.assignee_id else None,
        "internal_note": r.internal_note,
        "created_at": r.created_at,
        "claimed_at": r.claimed_at,
        "updated_at": r.updated_at,
        "closed_at": r.closed_at,
        "due_at": damage.due_at(r),
    }


async def _names(session: AsyncSession, ids: set[uuid.UUID | None]) -> dict[uuid.UUID, str]:
    return await accounts_repo.names_by_id(session, {i for i in ids if i is not None})


async def _detail(session: AsyncSession, report_id: uuid.UUID) -> DamageReportDetailOut:
    item = await damage.get(session, report_id)
    changes = await damage.history(session, report_id)
    names = await _names(
        session,
        {item.report.reporter_id, item.report.assignee_id} | {c.actor_id for c in changes},
    )
    return DamageReportDetailOut(
        **_out(item, names),
        changes=[
            DamageChangeOut(
                at=c.at,
                actor_id=c.actor_id,
                actor_name=names.get(c.actor_id) if c.actor_id else None,
                changes=c.changes,
            )
            for c in changes
        ],
    )


# --- Người thuê ------------------------------------------------------------------------------


@me.post(
    "/damage-reports",
    response_model=MyDamageReportOut,
    status_code=201,
    summary="Gửi Báo hỏng: loại lỗi, mô tả, 1–3 ảnh (form multipart)",
)
async def create_damage_report(
    session: SessionDep,
    user: Reporter,
    vehicle_code: Annotated[str, Form(min_length=1, max_length=20, examples=["N-05"])],
    category: Annotated[DamageCategory, Form()],
    photos: Annotated[list[UploadFile], File(description="1–3 ảnh JPEG, PNG hoặc WebP")],
    description: Annotated[str, Form(max_length=1000)] = "",
    trip_id: Annotated[uuid.UUID | None, Form()] = None,
) -> MyDamageReportOut:
    r, code = await damage.submit(
        session,
        user,
        vehicle_code=vehicle_code,
        category=category,
        description=description,
        photos=photos,
        trip_id=trip_id,
    )
    return MyDamageReportOut(
        id=r.id,
        vehicle_code=code,
        trip_id=r.trip_id,
        category=DamageCategory(r.reported_category),
        description=r.description,
        photos=[media_url(k) for k in r.media_keys],
        status=DamageStatus(r.status),
        created_at=r.created_at,
        closed_at=r.closed_at,
    )


# --- Nhân viên -------------------------------------------------------------------------------


@staff.get(
    "/damage-reports",
    response_model=DamageReportPage,
    summary="Danh sách Báo hỏng, lọc theo trạng thái, mức, Xe; mới nhất trước",
)
async def list_damage_reports(
    session: SessionDep,
    _: Handler,
    status: Annotated[list[DamageStatus] | None, Query()] = None,
    severity: Annotated[list[DamageSeverity] | None, Query()] = None,
    unclassified: Annotated[bool, Query(description="Gồm cả phiếu chưa đặt mức")] = False,
    vehicle_id: uuid.UUID | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = PAGE_SIZE,
) -> DamageReportPage:
    async with session.begin():
        items, total = await damage.search(
            session,
            statuses=status,
            severities=severity,
            unclassified=unclassified,
            vehicle_id=vehicle_id,
            page=page,
            page_size=page_size,
        )
        names = await _names(
            session,
            {i.report.reporter_id for i in items} | {i.report.assignee_id for i in items},
        )
    return DamageReportPage(
        items=[DamageReportOut(**_out(i, names)) for i in items],
        total=total,
        page=page,
        page_size=page_size,
    )


@staff.get(
    "/damage-reports/{report_id}",
    response_model=DamageReportDetailOut,
    summary="Chi tiết phiếu Báo hỏng kèm lịch sử đổi (người, thời điểm)",
)
async def get_damage_report(
    report_id: uuid.UUID, session: SessionDep, _: Handler
) -> DamageReportDetailOut:
    async with session.begin():
        return await _detail(session, report_id)


@staff.patch(
    "/damage-reports/{report_id}",
    response_model=DamageReportDetailOut,
    summary="Nhận việc, sửa loại lỗi, mức, trạng thái, ghi chú; mức nặng đưa Xe vào bảo trì",
)
async def patch_damage_report(
    report_id: uuid.UUID, body: DamageReportPatchIn, session: SessionDep, user: Handler
) -> DamageReportDetailOut:
    async with session.begin():
        await damage.update(
            session,
            report_id,
            user,
            damage.Patch(
                claim=body.claim,
                category=body.category,
                severity=body.severity,
                status=body.status,
                internal_note=body.internal_note,
            ),
        )
        return await _detail(session, report_id)
