"""Màn Cảnh báo bên quản trị (story 5.5 phần 5.6, FR-27, UC30, QT-03).

`GET /staff/alerts` lọc theo trạng thái, loại, Xe, mới nhất trước; `POST …/claim` nhận việc,
`POST …/resolve` đóng. Danh sách hiện người nhận việc và thời điểm từng lần đổi. Cảnh báo mới và
mỗi lần đổi tới giao diện qua SSE `fleet.alert_opened`, `fleet.alert_changed` (nhân viên).
"""

import uuid
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import SessionDep
from app.core.enums import AlertKind, AlertSeverity, AlertSource, AlertStatus, VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts import repo as accounts_repo
from app.modules.fleet import alerts
from app.modules.fleet.models import Alert, Vehicle

PAGE_SIZE = 50

staff = APIRouter(prefix="/staff", tags=["fleet"])
AlertViewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
AlertHandler = Annotated[CurrentUser, Depends(require(Perm.ALERT_HANDLE))]


class AlertOut(BaseModel):
    id: uuid.UUID
    vehicle_id: uuid.UUID
    vehicle_code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    kind: AlertKind
    source: AlertSource
    severity: AlertSeverity
    status: AlertStatus
    assignee_id: uuid.UUID | None
    assignee_name: str | None = Field(description="Họ tên người nhận việc, chưa có thì email")
    opened_at: datetime
    claimed_at: datetime | None
    resolved_at: datetime | None
    last_seen_at: datetime = Field(description="Lần gần nhất điều kiện còn được phát hiện")
    cleared_at: datetime | None = Field(
        description="Lúc điều kiện của luật ngưỡng hết; Cảnh báo vẫn chờ nhân viên đóng"
    )
    detail: dict[str, Any] = Field(description="Số liệu lúc phát hiện gần nhất")


class AlertPage(BaseModel):
    items: list[AlertOut]
    total: int
    page: int
    page_size: int


def _out(a: Alert, v: tuple[str, str], names: dict[uuid.UUID, str]) -> AlertOut:
    return AlertOut(
        id=a.id,
        vehicle_id=a.vehicle_id,
        vehicle_code=v[0],
        vehicle_type=VehicleType(v[1]),
        kind=AlertKind(a.kind),
        source=AlertSource(a.source),
        severity=AlertSeverity(a.severity),
        status=AlertStatus(a.status),
        assignee_id=a.assignee_id,
        assignee_name=names.get(a.assignee_id) if a.assignee_id else None,
        opened_at=a.opened_at,
        claimed_at=a.claimed_at,
        resolved_at=a.resolved_at,
        last_seen_at=a.last_seen_at,
        cleared_at=a.cleared_at,
        detail=a.detail,
    )


async def _one(session: AsyncSession, a: Alert) -> AlertOut:
    v = (
        await session.execute(
            select(Vehicle.code, Vehicle.vehicle_type).where(Vehicle.id == a.vehicle_id)
        )
    ).one()
    names = await accounts_repo.names_by_id(session, {a.assignee_id} if a.assignee_id else set())
    return _out(a, (v[0], v[1]), names)


async def search(
    session: AsyncSession,
    *,
    statuses: list[AlertStatus] | None = None,
    kinds: list[AlertKind] | None = None,
    vehicle_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = PAGE_SIZE,
) -> AlertPage:
    conds = []
    if statuses:
        conds.append(Alert.status.in_([s.value for s in statuses]))
    if kinds:
        conds.append(Alert.kind.in_([k.value for k in kinds]))
    if vehicle_id is not None:
        conds.append(Alert.vehicle_id == vehicle_id)
    async with session.begin():
        total = (
            await session.execute(select(func.count()).select_from(Alert).where(*conds))
        ).scalar_one()
        rows = (
            await session.execute(
                select(Alert, Vehicle.code, Vehicle.vehicle_type)
                .join(Vehicle, Vehicle.id == Alert.vehicle_id)
                .where(*conds)
                .order_by(Alert.opened_at.desc(), Alert.id)
                .offset((page - 1) * page_size)
                .limit(page_size)
            )
        ).all()
        names = await accounts_repo.names_by_id(
            session, {a.assignee_id for a, _, _ in rows if a.assignee_id}
        )
    return AlertPage(
        items=[_out(a, (code, vtype), names) for a, code, vtype in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


@staff.get(
    "/alerts",
    response_model=AlertPage,
    summary="Danh sách Cảnh báo, lọc theo trạng thái, loại, Xe; mới nhất trước",
)
async def list_alerts(
    session: SessionDep,
    _: AlertViewer,
    status: Annotated[list[AlertStatus] | None, Query()] = None,
    kind: Annotated[list[AlertKind] | None, Query()] = None,
    vehicle_id: uuid.UUID | None = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = PAGE_SIZE,
) -> AlertPage:
    return await search(
        session,
        statuses=status,
        kinds=kind,
        vehicle_id=vehicle_id,
        page=page,
        page_size=page_size,
    )


@staff.post(
    "/alerts/{alert_id}/claim",
    response_model=AlertOut,
    summary="Nhận việc: mới → đang xử lý; người khác đã nhận thì 409 ALERT_TAKEN",
)
async def claim_alert(alert_id: uuid.UUID, session: SessionDep, user: AlertHandler) -> AlertOut:
    async with session.begin():
        a = await alerts.claim(session, alert_id, user.id)
        return await _one(session, a)


@staff.post(
    "/alerts/{alert_id}/resolve",
    response_model=AlertOut,
    summary="Đã xử lý: chỉ người đã nhận việc; chưa nhận thì 409 ALERT_NOT_CLAIMED",
)
async def resolve_alert(alert_id: uuid.UUID, session: SessionDep, user: AlertHandler) -> AlertOut:
    async with session.begin():
        a = await alerts.resolve(session, alert_id, user.id)
        return await _one(session, a)
