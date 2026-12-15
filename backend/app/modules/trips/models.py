"""Bảng của trips: `reservation` (D11), `trip` (D6), `unlock_plan` (điểm đến chọn trước mở khóa)."""

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Text,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import (
    PhotoKind,
    PhotoVerdict,
    ReservationStatus,
    ViolationStatus,
    check_sql,
)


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


class Trip(Base):
    """Chuyến (D6). Chỉ tạo trong callback xác nhận của lệnh mở chuyến (AD-9); đang mở khi
    `ended_at` trống. Km, Cước là số nguyên (mét, đồng)."""

    __tablename__ = "trip"
    __table_args__ = (
        CheckConstraint(check_sql("violation_status", ViolationStatus), name="ck_trip_violation"),
        CheckConstraint("actual_m >= 0", name="ck_trip_actual_m"),
        CheckConstraint("rating IS NULL OR rating BETWEEN 1 AND 5", name="ck_trip_rating"),
        # AD-8: mỗi Xe và mỗi Người thuê tối đa một Chuyến đang mở.
        Index(
            "uq_trip_vehicle_open",
            "vehicle_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
        Index(
            "uq_trip_renter_open",
            "renter_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
        Index("ix_trip_renter_started", "renter_id", "started_at"),
        Index("ix_trip_started", "started_at"),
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
    tariff_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("tariff.id"), nullable=False
    )
    unlock_command_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle_command.id"), unique=True
    )
    lock_command_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle_command.id"), unique=True
    )
    helmet_check_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("helmet_check.id")
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    fare_warned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    return_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    destination_station_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("station.id")
    )
    end_station_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("station.id")
    )
    suggested_route_m: Mapped[int | None] = mapped_column(Integer)
    # Tuyến gợi ý tới Bãi điểm đến (FR-11, FR-14): đo Lệch tuyến bằng ST_Distance tới tuyến.
    suggested_route: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="LINESTRING", srid=4326, spatial_index=False)
    )
    # Cước ước tính theo Tuyến gợi ý lúc mở khóa (FR-11), dữ liệu cho tóm tắt khiếu nại (FR-50).
    estimated_fare: Mapped[int | None] = mapped_column(BigInteger)
    # Đổi hay chọn điểm đến giữa Chuyến: km tính theo thực tế (FR-14).
    destination_changed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    # Mốc bắt đầu cách tuyến > 100 m; quá 60 giây liên tục thì `off_route` (AD-11).
    off_route_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    actual_m: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    off_route: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    # Điểm bản tin gần nhất đã cộng vào `actual_m` (AD-11).
    last_lon: Mapped[float | None] = mapped_column(Float)
    last_lat: Mapped[float | None] = mapped_column(Float)
    last_fix_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    billed_m: Mapped[int | None] = mapped_column(Integer)
    billed_minutes: Mapped[int | None] = mapped_column(Integer)
    # Km tính cước lấy theo Tuyến gợi ý (đúng tuyến, trả đúng Bãi điểm đến) hay theo thực tế.
    billed_by_route: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    fare: Mapped[int | None] = mapped_column(BigInteger)
    driving_score: Mapped[int | None] = mapped_column(Integer)
    score_weights: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    rating: Mapped[int | None] = mapped_column(Integer)
    comment: Mapped[str | None] = mapped_column(Text)
    violation_status: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'none'")
    )
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_seed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))


class UnlockPlan(Base):
    """Điểm đến chọn trước hoặc lúc mở khóa, giữ từ lúc gửi lệnh tới lúc Xe xác nhận mở.

    Khi Chuyến tạo ra, điểm đến và Tuyến gợi ý được chép lên `trip` (FR-11).
    """

    __tablename__ = "unlock_plan"

    command_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle_command.id", ondelete="CASCADE"), primary_key=True
    )
    destination_station_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("station.id")
    )
    # Ảnh đội mũ đã đạt dùng cho lệnh mở này (FR-48); đánh dấu đã dùng khi Chuyến tạo ra.
    helmet_check_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("helmet_check.id")
    )
    route: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="LINESTRING", srid=4326, spatial_index=False)
    )
    route_m: Mapped[int | None] = mapped_column(Integer)
    estimated_fare: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class TripPhoto(Base):
    """Ảnh đội mũ và Ảnh trả xe (AD-24). Ảnh nằm ở kho `integrations/media`, dòng này giữ khóa.

    Ảnh đội mũ có trước Chuyến nên `trip_id` gắn khi Chuyến tạo ra. Job `media.retention` xóa ảnh
    khỏi kho và ghi `deleted_at`, dòng vẫn giữ cho lịch sử.
    """

    __tablename__ = "trip_photo"
    __table_args__ = (
        CheckConstraint(check_sql("kind", PhotoKind), name="ck_trip_photo_kind"),
        CheckConstraint(check_sql("verdict", PhotoVerdict), name="ck_trip_photo_verdict"),
        Index("ix_trip_photo_trip", "trip_id", "kind"),
        Index("ix_trip_photo_created", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    media_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    renter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id"), nullable=False
    )
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("vehicle.id"), nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("trip.id"))
    attempt: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("1"))
    verdict: Mapped[str] = mapped_column(Text, nullable=False)
    reason: Mapped[str | None] = mapped_column(Text)
    ai_meta: Mapped[dict[str, Any] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class HelmetCheck(Base):
    """Lượt kiểm Ảnh đội mũ trước mở khóa xe đạp điện (FR-48): hạn 5 phút, dùng một lần."""

    __tablename__ = "helmet_check"
    __table_args__ = (
        CheckConstraint(check_sql("verdict", PhotoVerdict), name="ck_helmet_check_verdict"),
        Index("ix_helmet_check_renter_at", "renter_id", "created_at"),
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
    photo_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("trip_photo.id"), nullable=False
    )
    verdict: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
