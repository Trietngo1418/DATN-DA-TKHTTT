"""Thông báo của chính Người thuê (FR-20, màn NT-25): chuông và danh sách."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.support import service
from app.modules.support.models import Notification
from app.modules.support.schemas import NotificationList, NotificationOut, NotificationReadOut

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
