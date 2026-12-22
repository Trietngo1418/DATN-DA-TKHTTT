"""Bảng do fleet sở hữu (AD-2): `vehicle`, `vehicle_status_history`, `maintenance_period` (D2),
`telemetry`, `driving_event` (D4), `vehicle_command` (D13), `alert` (D14)."""

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import (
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
    AlertKind,
    AlertSeverity,
    AlertSource,
    AlertStatus,
    CommandKind,
    CommandPurpose,
    CommandStatus,
    DrivingEventKind,
    DrivingEventSource,
    LockState,
    VehicleStatus,
    VehicleType,
    check_sql,
)

DEVICE_CODE_SQL = "device_code ~ '^dev-[a-z0-9]{12}$'"


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )


class Vehicle(Base):
    __tablename__ = "vehicle"
    __table_args__ = (
        CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_vehicle_type"),
        CheckConstraint(check_sql("status", VehicleStatus), name="ck_vehicle_status"),
        CheckConstraint("battery_pct BETWEEN 0 AND 100", name="ck_vehicle_battery"),
        CheckConstraint(DEVICE_CODE_SQL, name="ck_vehicle_device_code"),
        CheckConstraint(
            check_sql("lock_state", LockState, nullable=True), name="ck_vehicle_lock_state"
        ),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    # Mã xe in trên thân, ví dụ "N-05".
    code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    vehicle_type: Mapped[str] = mapped_column(Text, nullable=False)
    campus_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campus.id"), nullable=False, index=True
    )
    station_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("station.id"), index=True)
    qr_token: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    device_code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    # Chỉ lưu bản băm của khóa bí mật thiết bị (AD-6).
    device_secret_hash: Mapped[str] = mapped_column(Text, nullable=False)
    is_simulated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    # Chỉ `fleet.status.recompute_status` ghi cột này (AD-7); riêng bộ nạp đặt giá trị ban đầu.
    status: Mapped[str] = mapped_column(Text, nullable=False)
    battery_pct: Mapped[int] = mapped_column(Integer, nullable=False)
    last_location: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True)
    )
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Trạng thái khóa và tốc độ trong bản tin gần nhất (story 3.2).
    lock_state: Mapped[str | None] = mapped_column(Text)
    speed_kmh: Mapped[float | None] = mapped_column(Float)
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class Telemetry(Base):
    """Bản tin thiết bị (D4), một dòng mỗi bản tin hợp lệ."""

    __tablename__ = "telemetry"
    __table_args__ = (
        CheckConstraint(check_sql("lock_state", LockState), name="ck_telemetry_lock_state"),
        CheckConstraint(
            "battery_pct IS NULL OR battery_pct BETWEEN 0 AND 100", name="ck_telemetry_battery"
        ),
        CheckConstraint("speed_kmh >= 0", name="ck_telemetry_speed"),
        Index("ix_telemetry_vehicle_ts", "vehicle_id", "device_ts"),
        Index("ix_telemetry_vehicle_received", "vehicle_id", "received_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    # Giờ thiết bị ghi trong bản tin và giờ server nhận.
    device_ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    speed_kmh: Mapped[float] = mapped_column(Float, nullable=False)
    lock_state: Mapped[str] = mapped_column(Text, nullable=False)
    # Gia tốc ba trục (m/s²) và góc nghiêng (độ).
    accel_x: Mapped[float] = mapped_column(Float, nullable=False)
    accel_y: Mapped[float] = mapped_column(Float, nullable=False)
    accel_z: Mapped[float] = mapped_column(Float, nullable=False)
    tilt_deg: Mapped[float] = mapped_column(Float, nullable=False)
    # Chỉ Xe điện có pin; xe đạp luôn NULL.
    battery_pct: Mapped[int | None] = mapped_column(Integer)
    # Sự kiện thiết bị tự phát hiện (phanh gấp, tăng tốc gấp, đổ xe) đúng như trong bản tin.
    # Bảng `driving_event` (story 10.4) đọc từ đây; bản tin không bao giờ mất sự kiện.
    events: Mapped[list[Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'[]'::jsonb")
    )


class DrivingEvent(Base):
    """Sự kiện lái (D4, story 10.4, FR-52): thiết bị gửi phanh gấp, tăng tốc gấp, đổ xe; server
    tính quá tốc độ. Gắn Xe ngay khi nhận; gắn Chuyến khi Chuyến đóng (cửa sổ `ts` của Chuyến).

    `ts` là giờ thiết bị lúc xảy ra; cùng Xe, cùng loại, cùng `ts` là một sự kiện (bản tin gửi lại
    không thành hai dòng). Quá tốc độ chép giới hạn đã dùng (AD-18) và tốc độ cao nhất của lần vượt.
    """

    __tablename__ = "driving_event"
    __table_args__ = (
        CheckConstraint(check_sql("kind", DrivingEventKind), name="ck_driving_event_kind"),
        CheckConstraint(check_sql("source", DrivingEventSource), name="ck_driving_event_source"),
        CheckConstraint(
            "(kind = 'overspeed') = (limit_kmh IS NOT NULL)", name="ck_driving_event_limit"
        ),
        Index("uq_driving_event_key", "vehicle_id", "kind", "ts", unique=True),
        Index("ix_driving_event_vehicle_ts", "vehicle_id", "ts"),
        Index("ix_driving_event_trip", "trip_id"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    trip_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("trip.id"))
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    location: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    # Quá tốc độ: tốc độ cao nhất của lần vượt và giới hạn của Loại xe lúc đó.
    speed_kmh: Mapped[float | None] = mapped_column(Float)
    limit_kmh: Mapped[int | None] = mapped_column(Integer)


class VehicleStatusHistory(Base):
    """Mỗi lần Trạng thái xe đổi một dòng (AD-7)."""

    __tablename__ = "vehicle_status_history"
    __table_args__ = (
        CheckConstraint(check_sql("status", VehicleStatus), name="ck_status_history_status"),
        CheckConstraint(
            check_sql("prev_status", VehicleStatus, nullable=True),
            name="ck_status_history_prev",
        ),
        Index("ix_status_history_vehicle_at", "vehicle_id", "changed_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    prev_status: Mapped[str | None] = mapped_column(Text)
    changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class MaintenancePeriod(Base):
    """Một lần Xe vào bảo trì (D2): sự kiện gốc của trạng thái bảo trì. `ended_at` NULL là đang
    bảo trì. Story 5.4 thêm API vào, ra bảo trì."""

    __tablename__ = "maintenance_period"
    __table_args__ = (
        Index(
            "uq_maintenance_open",
            "vehicle_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("vehicle.id"), nullable=False, index=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # FK tới user_account thêm khi gộp Epic 2; NULL là hệ thống (bộ nạp).
    started_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    ended_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    note: Mapped[str | None] = mapped_column(Text)


class VehicleCommand(Base):
    """Lệnh xe (D13, AD-8): ghi dòng trước rồi mới publish `cmd`; hạn `deadline_at` do server giữ.

    Mọi chuyển trạng thái là `UPDATE … WHERE status = 'pending' RETURNING` (fleet.commands).
    """

    __tablename__ = "vehicle_command"
    __table_args__ = (
        CheckConstraint(check_sql("kind", CommandKind), name="ck_vehicle_command_kind"),
        CheckConstraint(check_sql("purpose", CommandPurpose), name="ck_vehicle_command_purpose"),
        CheckConstraint(check_sql("status", CommandStatus), name="ck_vehicle_command_status"),
        CheckConstraint("deadline_at > sent_at", name="ck_vehicle_command_deadline"),
        # Mỗi Xe tối đa một lệnh khóa/mở đang chờ; lệnh còi không giới hạn.
        Index(
            "uq_vehicle_command_pending_lock",
            "vehicle_id",
            unique=True,
            postgresql_where=text("status = 'pending' AND kind IN ('lock', 'unlock')"),
        ),
        # Job `commands.expire` quét lệnh chờ quá hạn mỗi giây.
        Index(
            "ix_vehicle_command_pending_deadline",
            "deadline_at",
            postgresql_where=text("status = 'pending'"),
        ),
        Index("ix_vehicle_command_vehicle_sent", "vehicle_id", "sent_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    purpose: Mapped[str] = mapped_column(Text, nullable=False)
    # FK tới user_account thêm khi gộp Epic 2; NULL là hệ thống (lệnh bù trừ).
    requested_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    status: Mapped[str] = mapped_column(Text, nullable=False)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    # Lúc nhận ack đổi kết quả (thành công, hoặc thiết bị báo không làm được).
    acked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Ack tới sau khi lệnh đã thất bại vì quá hạn: chỉ ghi lại, không đổi kết quả.
    late_ack_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Alert(Base):
    """Cảnh báo (D14, AD-10). Chỉ `fleet.alerts.open_alert` thêm dòng.

    `dedupe_key = <xe>:<loại>`: mỗi khóa tối đa một Cảnh báo chưa "đã xử lý" (partial unique
    index); lần phát hiện sau chỉ cập nhật `last_seen_at`. `cleared_at` ghi lúc điều kiện của
    luật ngưỡng không còn (loại nào hết điều kiện thì tự đóng: `alerts.SELF_CLOSING`); luật ngưỡng
    chỉ mở lại khóa đã xử lý khi điều kiện đã hết ít nhất một lần.
    """

    __tablename__ = "alert"
    __table_args__ = (
        CheckConstraint(check_sql("kind", AlertKind), name="ck_alert_kind"),
        CheckConstraint(check_sql("source", AlertSource), name="ck_alert_source"),
        CheckConstraint(check_sql("severity", AlertSeverity), name="ck_alert_severity"),
        CheckConstraint(check_sql("status", AlertStatus), name="ck_alert_status"),
        CheckConstraint(
            "(status = 'new' AND assignee_id IS NULL AND claimed_at IS NULL "
            "AND resolved_at IS NULL) "
            "OR (status = 'in_progress' AND assignee_id IS NOT NULL AND claimed_at IS NOT NULL "
            "AND resolved_at IS NULL) "
            "OR (status = 'resolved' AND resolved_at IS NOT NULL)",
            name="ck_alert_status_fields",
        ),
        Index(
            "uq_alert_open_key",
            "dedupe_key",
            unique=True,
            postgresql_where=text("status <> 'resolved'"),
        ),
        Index("ix_alert_key_opened", "dedupe_key", "opened_at"),
        Index("ix_alert_status_opened", "status", "opened_at"),
        Index("ix_alert_vehicle_opened", "vehicle_id", "opened_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    vehicle_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("vehicle.id"), nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    source: Mapped[str] = mapped_column(Text, nullable=False)
    severity: Mapped[str] = mapped_column(Text, nullable=False)
    dedupe_key: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    # Số liệu lúc phát hiện gần nhất (pin, vị trí, điểm bất thường của học máy...).
    detail: Mapped[dict[str, Any]] = mapped_column(
        JSONB, nullable=False, server_default=text("'{}'::jsonb")
    )
    assignee_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("user_account.id"))
    opened_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cleared_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
