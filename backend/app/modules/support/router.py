"""Thông báo của chính Người thuê (FR-20, màn NT-25): chuông và danh sách."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends

from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.support import cases, service
from app.modules.support.models import Notification
from app.modules.support.schemas import (
    CaseOut,
    NotificationList,
    NotificationOut,
    NotificationReadOut,
)

me = APIRouter(prefix="/me", tags=["support"])
Tracker = Annotated[CurrentUser, Depends(require(Perm.SUPPORT_TRACK))]


def out(n: Notification) -> NotificationOut:
    return NotificationOut(
        id=n.id, kind=n.kind, payload=n.payload, created_at=n.created_at, read_at=n.read_at
    )


@me.get("/notifications", response_model=NotificationList, summary="Thông báo của tôi")
async def my_notifications(session: SessionDep, user: Tracker) -> NotificationList:
    items, unread = await service.my_notifications(session, user.id)
    return NotificationList(items=[out(n) for n in items], unread=unread)


@me.post(
    "/notifications/{notification_id}/read",
    response_model=NotificationReadOut,
    summary="Đánh dấu một thông báo đã đọc",
)
async def read_notification(
    notification_id: uuid.UUID, session: SessionDep, user: Tracker
) -> NotificationReadOut:
    n, unread = await service.mark_read(session, user.id, notification_id)
    return NotificationReadOut(notification=out(n), unread=unread)


def _case(c: cases.Case) -> CaseOut:
    return CaseOut(
        kind=c.kind,
        id=c.id,
        created_at=c.created_at,
        status=c.status,
        vehicle_code=c.vehicle_code,
        content=c.content,
        result=c.result,
        trip_id=c.trip_id,
    )


@me.get(
    "/cases",
    response_model=list[CaseOut],
    summary="Khiếu nại và Báo hỏng của tôi, mới nhất trước",
)
async def my_cases(session: SessionDep, user: Tracker) -> list[CaseOut]:
    return [_case(c) for c in await cases.my_cases(session, user.id)]


@me.get(
    "/cases/{kind}/{case_id}",
    response_model=CaseOut,
    summary="Một khiếu nại hoặc Báo hỏng của tôi",
)
async def my_case(
    kind: Literal["complaint", "damage"], case_id: uuid.UUID, session: SessionDep, user: Tracker
) -> CaseOut:
    return _case(await cases.my_case(session, user.id, kind, case_id))
