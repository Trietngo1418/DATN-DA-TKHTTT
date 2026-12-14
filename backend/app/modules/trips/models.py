"""Bảng của trips: `reservation` (D11). Bảng `trip` đến ở story 4.8."""

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import ReservationStatus, check_sql


class Reservation(Base):
    """Đặt giữ. `expires_at` chép từ cấu hình lúc tạo (AD-18), không đọc lại về sau."""

    __tablename__ = "reservation"
    __table_args__ = (
        CheckConstraint(check_sql("status", ReservationStatus), name="ck_reservation_status"),
        # AD-8: mỗi Xe tối đa một Đặt giữ còn hạn; mỗi Người thuê giữ một Xe một lúc.
        Index(
            "uq_reservation_vehicle_active",
            "vehicle_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index(
            "uq_reservation_renter_active",
            "renter_id",
            unique=True,
            postgresql_where=text("status = 'active'"),
        ),
        Index(
            "ix_reservation_active_expires",
            "expires_at",
            postgresql_where=text("status = 'active'"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    renter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id"), nullable=False
    )
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
