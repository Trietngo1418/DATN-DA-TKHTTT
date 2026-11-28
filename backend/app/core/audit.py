"""Nhật ký thao tác chỉ thêm (D10, AD-17, NFR-10).

Thao tác nhạy cảm (đổi giá, đổi tiền, Khóa tài khoản, đổi vai trò nhân viên, đổi cấu hình,
đổi danh mục) gọi `record` trong cùng phiên CSDL với thao tác. Giao dịch rollback thì dòng
nhật ký cũng mất; commit thì có đúng một dòng. Trigger ở migration 0002 chặn UPDATE, DELETE
và TRUNCATE trên bảng.
"""

import uuid
from datetime import datetime
from typing import Any

from fastapi.encoders import jsonable_encoder
from sqlalchemy import DateTime, Index, Text, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core import clock
from app.core.db import Base


class AuditLog(Base):
    __tablename__ = "audit_log"
    __table_args__ = (
        Index("ix_audit_log_entity", "entity", "entity_id"),
        Index("ix_audit_log_at", "at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # NULL nghĩa là hệ thống tự làm. FK tới user_account thêm ở Epic 2.
    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    action: Mapped[str] = mapped_column(Text, nullable=False)
    entity: Mapped[str] = mapped_column(Text, nullable=False)
    # text vì có thực thể khóa bằng chuỗi (system_setting.key), không chỉ uuid.
    entity_id: Mapped[str] = mapped_column(Text, nullable=False)
    old_value: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))
    new_value: Mapped[Any | None] = mapped_column(JSONB(none_as_null=True))


async def record(
    session: AsyncSession,
    actor: uuid.UUID | None,
    action: str,
    entity: str,
    entity_id: str | uuid.UUID,
    old: Any = None,
    new: Any = None,
) -> AuditLog:
    """Thêm một dòng nhật ký vào giao dịch đang mở của người gọi. Không commit.

    `old`, `new` được đổi sang dạng JSON (uuid, datetime, Decimal, model Pydantic thành chuỗi
    hoặc số) trước khi ghi, để thao tác không hỏng vì lỗi tuần tự hóa.
    """
    row = AuditLog(
        at=clock.now(),
        actor_id=actor,
        action=action,
        entity=entity,
        entity_id=str(entity_id),
        old_value=jsonable_encoder(old),
        new_value=jsonable_encoder(new),
    )
    session.add(row)
    await session.flush()
    return row
