"""Bảng do fleet sở hữu (AD-2). Đợt C mới có `vehicle` (D2)."""

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import VehicleStatus, VehicleType, check_sql

DEVICE_CODE_SQL = "device_code ~ '^dev-[a-z0-9]{12}$'"


class Vehicle(Base):
    __tablename__ = "vehicle"
    __table_args__ = (
        CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_vehicle_type"),
        CheckConstraint(check_sql("status", VehicleStatus), name="ck_vehicle_status"),
        CheckConstraint("battery_pct BETWEEN 0 AND 100", name="ck_vehicle_battery"),
        CheckConstraint(DEVICE_CODE_SQL, name="ck_vehicle_device_code"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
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
    status: Mapped[str] = mapped_column(Text, nullable=False)
    battery_pct: Mapped[int] = mapped_column(Integer, nullable=False)
    last_location: Mapped[Any | None] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=True)
    )
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
