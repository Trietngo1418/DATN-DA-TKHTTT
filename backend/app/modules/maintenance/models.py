"""Bảng do maintenance sở hữu (D8, AD-2): `damage_report` và lịch sử đổi `damage_report_change`."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.engine.default import DefaultExecutionContext
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import DamageCategory, DamageSeverity, DamageStatus, check_sql


def _reported_default(ctx: DefaultExecutionContext) -> str:
    """Không ghi `reported_category` thì lấy đúng loại lúc tạo (dữ liệu mẫu, kiểm thử).

    Chạy với `session.add` và `insert(DamageReport)` kèm danh sách dict; dạng multi-VALUES
    (`.values([...])`) không có tham số `category` theo tên này nên phải ghi rõ cột.
    """
    return ctx.get_current_parameters()["category"]


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )


class DamageReport(Base):
    """Phiếu Báo hỏng (D8). Người thuê chọn loại lỗi, giữ nguyên ở `reported_category` và chép
    sang cột chính thức `category`; AI (story 9.3) ghi `ai_*` một lần rồi chép sang cột chính thức
    trường nào nhân viên chưa sửa; nhân viên sửa thì chỉ cột chính thức đổi (AD-21). Người thuê chỉ
    thấy `reported_category`."""

    __tablename__ = "damage_report"
    __table_args__ = (
        CheckConstraint(check_sql("category", DamageCategory), name="ck_damage_report_category"),
        CheckConstraint(
            check_sql("reported_category", DamageCategory),
            name="ck_damage_report_reported_category",
        ),
        CheckConstraint(
            check_sql("severity", DamageSeverity, nullable=True), name="ck_damage_report_severity"
        ),
        CheckConstraint(
            check_sql("ai_category", DamageCategory, nullable=True),
            name="ck_damage_report_ai_category",
        ),
        CheckConstraint(
            check_sql("ai_severity", DamageSeverity, nullable=True),
            name="ck_damage_report_ai_severity",
        ),
        CheckConstraint(check_sql("status", DamageStatus), name="ck_damage_report_status"),
        CheckConstraint(
            "(status = 'resolved') = (closed_at IS NOT NULL)", name="ck_damage_report_closed"
        ),
        CheckConstraint(
            "(assignee_id IS NULL) = (claimed_at IS NULL)", name="ck_damage_report_claimed"
        ),
        CheckConstraint("cardinality(media_keys) <= 3", name="ck_damage_report_media_count"),
        # `maintenance.has_open_major`: phiếu nặng chưa xong của một Xe.
        Index(
            "ix_damage_report_open_major",
            "vehicle_id",
            postgresql_where=text("severity = 'major' AND status <> 'resolved'"),
        ),
        Index("ix_damage_report_vehicle_created", "vehicle_id", "created_at"),
        Index("ix_damage_report_reporter_created", "reporter_id", "created_at"),
        Index("ix_damage_report_status_created", "status", "created_at"),
        # Tìm chủ của một khóa ảnh (GET /media/<khóa>).
        Index("ix_damage_report_media_keys", "media_keys", postgresql_using="gin"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    trip_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("trip.id"))
    reporter_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("user_account.id"), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("''"))
    media_keys: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'::text[]")
    )
    ai_category: Mapped[str | None] = mapped_column(Text)
    ai_severity: Mapped[str | None] = mapped_column(Text)
    reported_category: Mapped[str] = mapped_column(Text, nullable=False, default=_reported_default)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("user_account.id"))
    internal_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class DamageReportChange(Base):
    """Mỗi lần nhân viên sửa phiếu một dòng: ai, lúc nào, trường nào từ giá trị nào sang giá trị
    nào (`changes = {trường: {"from": …, "to": …}}`). Chỉ thêm, không sửa. Dòng `actor_id` NULL
    là AI chép gợi ý sang cột chính thức (story 9.3)."""

    __tablename__ = "damage_report_change"
    __table_args__ = (Index("ix_damage_report_change_report_at", "report_id", "at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    report_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("damage_report.id"), nullable=False)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("user_account.id"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    changes: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
