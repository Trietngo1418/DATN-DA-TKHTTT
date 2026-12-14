"""Xem Nhật ký thao tác bên quản trị (story 6.5, FR-38, QT-28, AD-17).

Chỉ đọc: không có endpoint sửa hay xóa, nên `PUT`/`DELETE /staff/audit-logs/<id>` trả 405
(bảng còn có trigger chặn UPDATE, DELETE ở CSDL). Chỉ Quản trị viên xem (`AUDIT_VIEW`).
"""

import uuid
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditLog
from app.core.deps import SessionDep
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require

PAGE_SIZE = 50

staff = APIRouter(prefix="/staff", tags=["audit"])
Auditor = Annotated[CurrentUser, Depends(require(Perm.AUDIT_VIEW))]


class AuditLogOut(BaseModel):
    id: str
    at: datetime
    actor_id: str | None = Field(description="None: hệ thống tự làm")
    actor_email: str | None
    action: str
    entity: str
    entity_id: str
    old_value: Any | None
    new_value: Any | None


class AuditLogPage(BaseModel):
    items: list[AuditLogOut]
    total: int
    page: int
    page_size: int


class AuditActorOut(BaseModel):
    id: str
    email: str | None


class AuditFacetsOut(BaseModel):
    """Giá trị cho bộ lọc của màn Nhật ký: người đã có thao tác, loại đối tượng đã ghi."""

    actors: list[AuditActorOut]
    entities: list[str]


async def _emails(session: AsyncSession, ids: set[uuid.UUID]) -> dict[uuid.UUID, str]:
    if not ids:
        return {}
    # Import muộn như permissions.current_user: core không phụ thuộc mô-đun lúc nạp.
    from app.modules.accounts.models import UserAccount

    rows = await session.execute(
        select(UserAccount.id, UserAccount.email).where(UserAccount.id.in_(ids))
    )
    return {uid: email for uid, email in rows.all()}


def _out(row: AuditLog, emails: dict[uuid.UUID, str]) -> AuditLogOut:
    return AuditLogOut(
        id=str(row.id),
        at=row.at,
        actor_id=str(row.actor_id) if row.actor_id else None,
        actor_email=emails.get(row.actor_id) if row.actor_id else None,
        action=row.action,
        entity=row.entity,
        entity_id=row.entity_id,
        old_value=row.old_value,
        new_value=row.new_value,
    )


async def search(
    session: AsyncSession,
    *,
    actor_id: uuid.UUID | None = None,
    entity: str | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    page: int = 1,
    page_size: int = PAGE_SIZE,
) -> AuditLogPage:
    """Mới nhất trước; `since` tính cả mốc, `until` không tính mốc."""
    if since and until and since >= until:
        raise AppError(
            "VALIDATION_FAILED",
            "since must be before until",
            status_code=422,
            details={"fields": [{"loc": ["query", "until"], "type": "before_since"}]},
        )
    conds = []
    if actor_id is not None:
        conds.append(AuditLog.actor_id == actor_id)
    if entity is not None:
        conds.append(AuditLog.entity == entity)
    if since is not None:
        conds.append(AuditLog.at >= since)
    if until is not None:
        conds.append(AuditLog.at < until)
    async with session.begin():
        total = (
            await session.execute(select(func.count()).select_from(AuditLog).where(*conds))
        ).scalar_one()
        rows = (
            (
                await session.execute(
                    select(AuditLog)
                    .where(*conds)
                    .order_by(AuditLog.at.desc(), AuditLog.id)
                    .offset((page - 1) * page_size)
                    .limit(page_size)
                )
            )
            .scalars()
            .all()
        )
        emails = await _emails(session, {r.actor_id for r in rows if r.actor_id})
    return AuditLogPage(
        items=[_out(r, emails) for r in rows], total=total, page=page, page_size=page_size
    )


@staff.get(
    "/audit-logs", response_model=AuditLogPage, summary="Nhật ký thao tác, lọc và phân trang"
)
async def list_audit_logs(
    session: SessionDep,
    _: Auditor,
    actor_id: uuid.UUID | None = None,
    entity: Annotated[str | None, Query(max_length=64)] = None,
    since: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    until: Annotated[AwareDatetime | None, Query(alias="to")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=200)] = PAGE_SIZE,
) -> AuditLogPage:
    return await search(
        session,
        actor_id=actor_id,
        entity=entity,
        since=since,
        until=until,
        page=page,
        page_size=page_size,
    )


@staff.get("/audit-facets", response_model=AuditFacetsOut, summary="Người và loại đối tượng để lọc")
async def audit_facets(session: SessionDep, _: Auditor) -> AuditFacetsOut:
    async with session.begin():
        actor_ids = set(
            (
                await session.execute(
                    select(AuditLog.actor_id).where(AuditLog.actor_id.is_not(None)).distinct()
                )
            )
            .scalars()
            .all()
        )
        entities = (
            (await session.execute(select(AuditLog.entity).distinct().order_by(AuditLog.entity)))
            .scalars()
            .all()
        )
        emails = await _emails(session, actor_ids)
    actors = sorted(
        (AuditActorOut(id=str(a), email=emails.get(a)) for a in actor_ids),
        key=lambda a: (a.email is None, a.email or "", a.id),
    )
    return AuditFacetsOut(actors=actors, entities=list(entities))


@staff.get("/audit-logs/{log_id}", response_model=AuditLogOut, summary="Một dòng nhật ký")
async def get_audit_log(session: SessionDep, _: Auditor, log_id: uuid.UUID) -> AuditLogOut:
    async with session.begin():
        row = await session.get(AuditLog, log_id)
        if row is None:
            raise AppError("AUDIT_LOG_NOT_FOUND", "audit log not found", status_code=404)
        emails = await _emails(session, {row.actor_id} if row.actor_id else set())
    return _out(row, emails)
