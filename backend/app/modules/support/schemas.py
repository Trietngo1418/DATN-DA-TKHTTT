import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel

from app.core.enums import NotificationKind


class NotificationOut(BaseModel):
    id: uuid.UUID
    kind: NotificationKind
    # Số liệu để app dựng câu (mã xe, Cước, số dư…); chữ tiếng Việt do app ánh xạ theo `kind`.
    payload: dict[str, Any]
    created_at: datetime
    read_at: datetime | None


class NotificationList(BaseModel):
    items: list[NotificationOut]
    unread: int


class NotificationReadOut(BaseModel):
    notification: NotificationOut
    unread: int
