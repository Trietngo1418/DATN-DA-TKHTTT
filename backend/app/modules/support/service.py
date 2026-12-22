"""Thông báo trong app (FR-20, AD-33). `notify` là nơi duy nhất ghi thông báo.

Gọi trong giao dịch của nghiệp vụ phát thông báo, cùng khóa gộp đã chốt ở AD-33:

    await support.notify(session, NotificationKind.TRIP_ENDED, trip.renter_id,
                         f"trip:{trip.id}", {"code": "N-05", "fare": 13800})

Trùng `dedupe_key` thì bỏ qua và trả None. Thông báo mới phát `support.notification_created`
sau commit, chỉ tới đúng người nhận qua SSE.
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, events
from app.core.enums import NotificationKind
from app.core.errors import AppError
from app.core.sse_events import NotificationCreated
from app.modules.support.models import Notification

LIST_MAX = 50


async def notify(
    session: AsyncSession,
    kind: NotificationKind,
    recipient_id: uuid.UUID,
    dedupe_key: str,
    payload: dict[str, Any] | None = None,
) -> Notification | None:
    now = clock.now()
    stmt = (
        insert(Notification)
        .values(
            recipient_id=recipient_id,
            kind=kind.value,
            dedupe_key=dedupe_key,
            payload=payload or {},
            created_at=now,
        )
        .on_conflict_do_nothing(index_elements=["dedupe_key"])
        .returning(Notification.id)
    )
    new_id = (await session.execute(stmt)).scalar_one_or_none()
    if new_id is None:
        return None
    n = await session.get(Notification, new_id)
    assert n is not None
    unread = await unread_count(session, recipient_id)
    events.emit(
        session,
        events.Event(
            "support.notification_created",
            NotificationCreated(id=new_id, at=now, kind=kind, unread=unread),
            renter_id=recipient_id,
        ),
    )
    return n


async def withdraw(session: AsyncSession, dedupe_key: str, since: datetime) -> None:
    """Rút thông báo gửi từ `since` (nhân viên hoàn tác ngay việc vừa bấm)."""
    await session.execute(
        delete(Notification).where(
            Notification.dedupe_key == dedupe_key, Notification.created_at >= since
        )
    )


async def unread_count(session: AsyncSession, recipient_id: uuid.UUID) -> int:
    q = select(func.count()).where(
        Notification.recipient_id == recipient_id, Notification.read_at.is_(None)
    )
    return int((await session.execute(q)).scalar_one())


async def my_notifications(
    session: AsyncSession, recipient_id: uuid.UUID
) -> tuple[list[Notification], int]:
    """50 thông báo mới nhất trước, kèm số chưa đọc."""
    async with session.begin():
        q = (
            select(Notification)
            .where(Notification.recipient_id == recipient_id)
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .limit(LIST_MAX)
        )
        items = list((await session.execute(q)).scalars())
        return items, await unread_count(session, recipient_id)


async def mark_read(
    session: AsyncSession, recipient_id: uuid.UUID, notification_id: uuid.UUID
) -> tuple[Notification, int]:
    """Đánh dấu đã đọc. Thông báo của người khác trả 403, không có thì 404."""
    async with session.begin():
        n = await session.get(Notification, notification_id)
        if n is None:
            raise AppError("NOTIFICATION_NOT_FOUND", "notification not found", status_code=404)
        if n.recipient_id != recipient_id:
            raise AppError("FORBIDDEN", "not your notification", status_code=403)
        if n.read_at is None:
            await session.execute(
                update(Notification)
                .where(Notification.id == n.id, Notification.read_at.is_(None))
                .values(read_at=clock.now())
            )
            await session.refresh(n)
        return n, await unread_count(session, recipient_id)
