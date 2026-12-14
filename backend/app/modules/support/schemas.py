import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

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


class CaseOut(BaseModel):
    """Một khiếu nại hoặc Báo hỏng của chính Người thuê (FR-54). Không có trường AI hay nội bộ."""

    kind: Literal["complaint", "damage"]
    id: uuid.UUID
    created_at: datetime
    status: str = Field(description="Mã trạng thái theo loại; app ánh xạ sang chữ")
    vehicle_code: str
    content: str
    result: dict[str, Any]
    trip_id: uuid.UUID | None
