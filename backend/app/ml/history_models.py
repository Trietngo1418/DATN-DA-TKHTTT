"""Bảng dữ liệu lịch sử cho học máy (story 11.1), do `ml` sở hữu, nạp bằng `seed-history`.

Lúc build song song, bảng Người thuê (Epic 2) và Chuyến (Epic 4) chưa có, nên lịch sử nằm ở các
bảng `hist_*` riêng, chỉ trỏ tới bảng danh mục đã có (`vehicle`, `station`, `tariff`). Học máy
và báo cáo đọc qua `app/ml/data.py`; khi gộp, chỗ nối duy nhất là `data.py` (xem docstring ở đó).
Mọi dòng là dữ liệu giả lập (`is_seed`), mốc thời gian đều trước lúc chạy lệnh.
"""

import uuid
from datetime import datetime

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
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import (
    CampusCode,
    DamageCategory,
    DamageSeverity,
    DrivingEventKind,
    RenterKind,
    VehicleType,
    check_sql,
)

PERSONAS = ("inter_campus_peak", "short_on_campus", "weekend", "night_owl", "casual")
ANOMALIES = ("fall", "odd_route", "odd_battery_drain")
MAINTENANCE_REASONS = ("damage",)


def _in(column: str, values: tuple[str, ...], *, nullable: bool = False) -> str:
    expr = f"{column} IN (" + ", ".join(f"'{v}'" for v in values) + ")"
    return f"{column} IS NULL OR {expr}" if nullable else expr


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True)


class HistRenter(Base):
    """Người thuê giả lập. Không có tên, email: chỉ mã và kiểu đã gài (persona)."""

    __tablename__ = "hist_renter"
    __table_args__ = (
        CheckConstraint(check_sql("renter_kind", RenterKind), name="ck_hist_renter_kind"),
        CheckConstraint(_in("persona", PERSONAS), name="ck_hist_renter_persona"),
        CheckConstraint(check_sql("home_campus", CampusCode), name="ck_hist_renter_campus"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    renter_kind: Mapped[str] = mapped_column(Text, nullable=False)
    # Kiểu gài sẵn, chỉ để chấm mô hình phân cụm (FR-51); mô hình không được đọc cột này.
    persona: Mapped[str] = mapped_column(Text, nullable=False)
    home_campus: Mapped[str] = mapped_column(Text, nullable=False)


class HistVehicle(Base):
    """Ngày Xe vào hệ thống theo lịch sử giả lập (đặc trưng "số ngày từ khi thêm Xe", FR-49)."""

    __tablename__ = "hist_vehicle"

    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id", ondelete="CASCADE"), primary_key=True
    )
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class HistTrip(Base):
    __tablename__ = "hist_trip"
    __table_args__ = (
        CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_hist_trip_type"),
        CheckConstraint(check_sql("start_campus", CampusCode), name="ck_hist_trip_start_campus"),
        CheckConstraint(check_sql("end_campus", CampusCode), name="ck_hist_trip_end_campus"),
        CheckConstraint(_in("anomaly", ANOMALIES, nullable=True), name="ck_hist_trip_anomaly"),
        CheckConstraint("ended_at > started_at", name="ck_hist_trip_time"),
        CheckConstraint("distance_m >= 0 AND fare >= 0", name="ck_hist_trip_non_negative"),
        CheckConstraint(
            "(vehicle_type = 'bike') = (battery_start IS NULL AND battery_end IS NULL)",
            name="ck_hist_trip_battery",
        ),
        Index("ix_hist_trip_started", "started_at"),
        Index("ix_hist_trip_vehicle_started", "vehicle_id", "started_at"),
        Index("ix_hist_trip_renter_started", "renter_id", "started_at"),
        Index("ix_hist_trip_station_started", "start_station_id", "started_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    renter_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("hist_renter.id", ondelete="CASCADE"), nullable=False
    )
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id", ondelete="CASCADE"), nullable=False
    )
    vehicle_type: Mapped[str] = mapped_column(Text, nullable=False)
    tariff_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tariff.id"), nullable=False)
    start_station_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("station.id"), nullable=False)
    end_station_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("station.id"), nullable=False)
    start_campus: Mapped[str] = mapped_column(Text, nullable=False)
    end_campus: Mapped[str] = mapped_column(Text, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    distance_m: Mapped[int] = mapped_column(Integer, nullable=False)
    # Tính bằng hàm Cước duy nhất `catalog.pricing.compute_fare` (AD-13).
    fare: Mapped[int] = mapped_column(BigInteger, nullable=False)
    battery_start: Mapped[int | None] = mapped_column(Integer)
    battery_end: Mapped[int | None] = mapped_column(Integer)
    # Góc nghiêng lớn nhất và tỉ số quãng đường thực / quãng đường tuyến giữa hai bãi (FR-44).
    max_tilt_deg: Mapped[float] = mapped_column(Float, nullable=False)
    route_ratio: Mapped[float] = mapped_column(Float, nullable=False)
    driving_score: Mapped[int] = mapped_column(Integer, nullable=False)
    # Tình huống bất thường gài sẵn (nhãn để chấm FR-44); mô hình không được đọc cột này.
    anomaly: Mapped[str | None] = mapped_column(Text)
    # Số thứ tự 1–10 của tình huống bất thường gài sẵn ở tuần cuối (bộ chấm FR-44, NFR-22).
    scenario: Mapped[int | None] = mapped_column(Integer)
    is_seed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))


class HistDrivingEvent(Base):
    """Sự kiện lái; `trip_id` rỗng là đổ xe khi đang đỗ (FR-49 tính cả)."""

    __tablename__ = "hist_driving_event"
    __table_args__ = (
        CheckConstraint(check_sql("kind", DrivingEventKind), name="ck_hist_event_kind"),
        Index("ix_hist_event_vehicle_ts", "vehicle_id", "ts"),
        Index("ix_hist_event_trip", "trip_id"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id", ondelete="CASCADE"), nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("hist_trip.id", ondelete="CASCADE")
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class HistDamageReport(Base):
    __tablename__ = "hist_damage_report"
    __table_args__ = (
        CheckConstraint(check_sql("category", DamageCategory), name="ck_hist_damage_category"),
        CheckConstraint(check_sql("severity", DamageSeverity), name="ck_hist_damage_severity"),
        Index("ix_hist_damage_vehicle_at", "vehicle_id", "reported_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id", ondelete="CASCADE"), nullable=False
    )
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("hist_trip.id", ondelete="CASCADE")
    )
    reported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(Text, nullable=False)


class HistMaintenance(Base):
    """Một lần Xe vào bảo trì sau Báo hỏng; ra bảo trì thì bộ đếm hao mòn về 0."""

    __tablename__ = "hist_maintenance"
    __table_args__ = (
        CheckConstraint(_in("reason", MAINTENANCE_REASONS), name="ck_hist_maintenance_reason"),
        CheckConstraint("ended_at > started_at", name="ck_hist_maintenance_time"),
        Index("ix_hist_maintenance_vehicle", "vehicle_id", "started_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id", ondelete="CASCADE"), nullable=False
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
