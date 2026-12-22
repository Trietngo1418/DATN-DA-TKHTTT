"""Endpoint của "Việc cần làm" (22/12): danh sách, việc đã xong, các bước, hoàn tác.

Bước của Cảnh báo (nhận việc, đã xử lý) vẫn là `POST /staff/alerts/{id}/claim|resolve` ở fleet.
"""

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field

from app.core import clock
from app.core.deps import SessionDep
from app.core.enums import (
    AlertKind,
    CampusCode,
    DamageCategory,
    DamageSeverity,
    VehicleStatus,
    VehicleType,
)
from app.core.permissions import CurrentUser, Perm, require
from app.modules.fleet import alerts
from app.modules.maintenance import jobs

staff = APIRouter(prefix="/staff", tags=["maintenance"])
Watcher = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
Repairer = Annotated[CurrentUser, Depends(require(Perm.DAMAGE_HANDLE, Perm.FLEET_COMMAND))]
AlertHandler = Annotated[CurrentUser, Depends(require(Perm.ALERT_HANDLE))]

PAGE_SIZE = 50
JobAction = Literal["send_repair", "finish_repair", "charge", "remind_return", "check", "done"]
DoneKind = Literal["damage", "inspection"] | AlertKind


class JobReportOut(BaseModel):
    id: uuid.UUID
    category: DamageCategory
    severity: DamageSeverity | None
    reporter_name: str | None
    created_at: datetime
    assignee_id: uuid.UUID | None = Field(description="Người đang giữ phiếu")
    assignee_name: str | None


class JobTripOut(BaseModel):
    id: uuid.UUID
    renter_name: str | None
    started_at: datetime
    actual_m: int


class JobOut(BaseModel):
    key: str = Field(description="Khóa ổn định của dòng: repair:<xe> hoặc alert:<id>")
    kind: Literal["repair", "alert"]
    todo: bool = Field(description="Chưa ai làm; false là đang làm")
    action: JobAction = Field(
        description="Bước kế tiếp; `done` chỉ người đã nhận Cảnh báo bấm được"
    )
    vehicle_id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    vehicle_status: VehicleStatus
    battery_pct: int
    campus: CampusCode
    station_name: str | None
    since: datetime = Field(description="Chưa làm: lúc phát sinh; đang làm: lúc nhận")
    assignee_id: uuid.UUID | None
    assignee_name: str | None
    due_at: datetime | None = Field(description="Hạn sửa xong, chỉ có ở xe đang sửa")
    reports: list[JobReportOut] = Field(description="Báo hỏng chưa xong của Xe, cũ trước")
    alert_id: uuid.UUID | None
    alert_kind: AlertKind | None
    alert_detail: dict[str, Any]
    trip: JobTripOut | None = Field(description="Chuyến đang mở của Xe, chỉ với việc từ Cảnh báo")
    checking: bool = Field(
        description="Nhân viên đưa Xe đi kiểm, chưa có Báo hỏng nào trong lần ngừng thuê này"
    )


class ChargeOut(BaseModel):
    at: datetime = Field(description="Mốc gửi lại khi hoàn tác")
    alert_id: uuid.UUID


class DoneJobOut(BaseModel):
    id: uuid.UUID
    kind: DoneKind = Field(
        description='Loại Cảnh báo; "damage" với Báo hỏng; "inspection" với lần kiểm Xe'
    )
    vehicle_id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    category: DamageCategory | None
    detail: dict[str, Any]
    opened_at: datetime
    closed_at: datetime
    assignee_name: str | None = Field(description="Người đã nhận; tự hết khi chưa ai nhận thì null")


class DoneJobPage(BaseModel):
    items: list[DoneJobOut]
    total: int
    page: int
    page_size: int


class ReportEditIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: uuid.UUID
    category: DamageCategory | None = None
    severity: DamageSeverity | None = None
    internal_note: Annotated[str | None, Field(max_length=2000)] = None


class StepIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["send", "finish"] = Field(
        description="send: đưa đi sửa, ngừng cho thuê; finish: đã sửa xong, cho thuê lại"
    )
    report_ids: list[uuid.UUID] | None = Field(
        default=None,
        max_length=200,
        description="Các Báo hỏng người bấm đang thấy; khác với hiện tại thì 409 JOB_CHANGED",
    )
    edit: ReportEditIn | None = Field(
        default=None, description="Phần vừa sửa trên một phiếu, ghi và hoàn tác cùng bước"
    )
    takeover: bool = Field(
        default=False,
        description="finish: đã xác nhận làm thay người đang giữ việc; thiếu thì 409 JOB_HELD",
    )
    note: Annotated[str | None, Field(max_length=2000)] = Field(
        default=None, description="finish: kết quả của lần kiểm Xe"
    )


class FaultIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category: DamageCategory
    severity: DamageSeverity
    note: Annotated[str, Field(max_length=2000)] = ""


class FaultOut(BaseModel):
    report_id: uuid.UUID


class StepOut(BaseModel):
    at: datetime = Field(description="Mốc của bước, gửi lại để hoàn tác")


class UndoIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    since: datetime = Field(description="Mốc `at` của bước vừa làm (Cảnh báo: claimed_at)")


@staff.get(
    "/jobs",
    response_model=list[JobOut],
    summary="Việc cần làm: xe hỏng, xe đang sửa, Cảnh báo; mỗi việc một bước kế tiếp",
)
async def list_jobs(session: SessionDep, _: Watcher) -> list[JobOut]:
    async with session.begin():
        rows = await jobs.list_jobs(session)
        return [
            JobOut(
                key=f"alert:{j.alert.id}" if j.alert else f"repair:{j.vehicle.id}",
                kind="alert" if j.alert else "repair",
                todo=j.todo,
                action=j.action,
                vehicle_id=j.vehicle.id,
                vehicle_code=j.vehicle.code,
                vehicle_type=VehicleType(j.vehicle.vehicle_type),
                vehicle_status=VehicleStatus(j.vehicle.status),
                battery_pct=j.vehicle.battery_pct,
                campus=CampusCode(j.campus),
                station_name=j.station_name,
                since=j.since,
                assignee_id=j.assignee_id,
                assignee_name=j.assignee_name,
                due_at=j.due_at,
                reports=[
                    JobReportOut(
                        id=r.id,
                        category=DamageCategory(r.category),
                        severity=DamageSeverity(r.severity) if r.severity else None,
                        reporter_name=r.reporter_name,
                        created_at=r.created_at,
                        assignee_id=r.assignee_id,
                        assignee_name=r.assignee_name,
                    )
                    for r in j.reports
                ],
                alert_id=j.alert.id if j.alert else None,
                alert_kind=AlertKind(j.alert.kind) if j.alert else None,
                alert_detail=j.alert.detail if j.alert else {},
                trip=JobTripOut(
                    id=j.trip.id,
                    renter_name=j.trip.renter_name,
                    started_at=j.trip.started_at,
                    actual_m=j.trip.actual_m,
                )
                if j.trip
                else None,
                checking=j.checking,
            )
            for j in rows
        ]


@staff.get(
    "/jobs/done",
    response_model=DoneJobPage,
    summary="Việc đã xong: Cảnh báo đã xử lý, Báo hỏng đã đóng; lọc theo loại, Xe",
)
async def list_done_jobs(
    session: SessionDep,
    _: Watcher,
    kind: DoneKind | None = None,
    vehicle_id: uuid.UUID | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = PAGE_SIZE,
) -> DoneJobPage:
    async with session.begin():
        items, total = await jobs.list_done(
            session,
            kind=str(kind) if kind else None,
            vehicle_id=vehicle_id,
            page=page,
            page_size=page_size,
        )
    return DoneJobPage(
        items=[
            DoneJobOut(
                id=i.id,
                kind=i.kind if i.kind in ("damage", "inspection") else AlertKind(i.kind),
                vehicle_id=i.vehicle_id,
                vehicle_code=i.vehicle_code,
                vehicle_type=VehicleType(i.vehicle_type),
                category=DamageCategory(i.category) if i.category else None,
                detail=i.detail,
                opened_at=i.opened_at,
                closed_at=i.closed_at,
                assignee_name=i.assignee_name,
            )
            for i in items
        ],
        total=total,
        page=page,
        page_size=page_size,
    )


@staff.post(
    "/vehicles/{vehicle_id}/repair",
    response_model=StepOut,
    summary="Đưa đi sửa hoặc Đã sửa xong: ghi trọn phiếu và bảo trì trong một bước",
)
async def repair_step(
    vehicle_id: uuid.UUID, body: StepIn, session: SessionDep, user: Repairer
) -> StepOut:
    async with session.begin():
        edit = jobs.ReportEdit(**body.edit.model_dump()) if body.edit else None
        if body.action == "send":
            at = await jobs.send_repair(session, vehicle_id, user, seen=body.report_ids, edit=edit)
        else:
            at = await jobs.finish_repair(
                session,
                vehicle_id,
                user,
                seen=body.report_ids,
                edit=edit,
                takeover=body.takeover,
                note=body.note,
            )
        return StepOut(at=at)


@staff.post(
    "/vehicles/{vehicle_id}/check/fault",
    response_model=FaultOut,
    summary="Kiểm Xe thấy hỏng: ghi phiếu Báo hỏng cho người kiểm, Xe vẫn ngừng cho thuê",
)
async def report_check_fault(
    vehicle_id: uuid.UUID, body: FaultIn, session: SessionDep, user: Repairer
) -> FaultOut:
    async with session.begin():
        report_id = await jobs.report_fault(
            session,
            vehicle_id,
            user,
            category=body.category,
            severity=body.severity,
            note=body.note,
        )
    return FaultOut(report_id=report_id)


@staff.post(
    "/vehicles/{vehicle_id}/repair/undo",
    response_model=StepOut,
    summary="Hoàn tác bước sửa xe vừa bấm (trong 2 phút); hết đường lùi thì 409 UNDO_EXPIRED",
)
async def undo_repair_step(
    vehicle_id: uuid.UUID, body: UndoIn, session: SessionDep, user: Repairer
) -> StepOut:
    async with session.begin():
        await jobs.undo_repair(session, vehicle_id, user, body.since)
    return StepOut(at=clock.now())


@staff.post(
    "/vehicles/{vehicle_id}/charge",
    response_model=ChargeOut,
    summary="Mang Xe pin yếu đi sạc: nhận Cảnh báo pin yếu, đã đóng khi pin còn yếu thì mở lại",
)
async def charge_vehicle(
    vehicle_id: uuid.UUID, session: SessionDep, user: AlertHandler
) -> ChargeOut:
    async with session.begin():
        a = await alerts.take_charge(session, vehicle_id, user.id)
        return ChargeOut(at=a.claimed_at or a.opened_at, alert_id=a.id)


@staff.post(
    "/alerts/{alert_id}/remind-return",
    response_model=StepOut,
    summary="Nhắc Người thuê của Chuyến quá lâu trả xe, đồng thời nhận Cảnh báo",
)
async def remind_return(alert_id: uuid.UUID, session: SessionDep, user: AlertHandler) -> StepOut:
    async with session.begin():
        a = await jobs.remind_return(session, alert_id, user)
        return StepOut(at=a.claimed_at or a.opened_at)


@staff.post(
    "/alerts/{alert_id}/undo",
    response_model=StepOut,
    summary="Hoàn tác nhận việc hoặc đã xử lý vừa bấm; hết đường lùi thì 409 UNDO_EXPIRED",
)
async def undo_alert_step(
    alert_id: uuid.UUID, body: UndoIn, session: SessionDep, user: AlertHandler
) -> StepOut:
    async with session.begin():
        await jobs.undo_alert(session, alert_id, user, body.since)
    return StepOut(at=clock.now())
