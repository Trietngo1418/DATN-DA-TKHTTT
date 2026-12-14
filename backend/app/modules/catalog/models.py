"""Bảng do catalog sở hữu (AD-2).

Cơ sở, Bãi xe, Dock sạc, vùng (D3), Bảng giá (D5), cấu hình hệ thống (D18).
"""

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import CampusCode, RenterKind, VehicleType, ZoneKind, check_sql


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )


def _created() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), nullable=False, server_default=text("now()"))


def _point(index: bool) -> Any:
    return Geography(geometry_type="POINT", srid=4326, spatial_index=index)


class SystemSetting(Base):
    __tablename__ = "system_setting"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    value: Mapped[Any] = mapped_column(JSONB, nullable=False)
    # NULL nghĩa là hệ thống. FK tới user_account thêm ở Epic 2.
    updated_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Campus(Base):
    __tablename__ = "campus"
    __table_args__ = (CheckConstraint(check_sql("code", CampusCode), name="ck_campus_code"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    boundary: Mapped[Any] = mapped_column(
        Geography(geometry_type="POLYGON", srid=4326, spatial_index=True), nullable=False
    )
    center: Mapped[Any] = mapped_column(_point(False), nullable=False)
    created_at: Mapped[datetime] = _created()


class Station(Base):
    __tablename__ = "station"
    __table_args__ = (
        UniqueConstraint("campus_id", "name", name="uq_station_campus_name"),
        CheckConstraint("radius_m > 0", name="ck_station_radius"),
        CheckConstraint("capacity > 0", name="ck_station_capacity"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    campus_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("campus.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    location: Mapped[Any] = mapped_column(_point(True), nullable=False)
    radius_m: Mapped[int] = mapped_column(Integer, nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = _created()


class ChargingDock(Base):
    __tablename__ = "charging_dock"

    id: Mapped[uuid.UUID] = _uuid_pk()
    station_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("station.id"), nullable=False, index=True
    )
    code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    location: Mapped[Any] = mapped_column(_point(False), nullable=False)
    created_at: Mapped[datetime] = _created()


class Zone(Base):
    __tablename__ = "zone"
    __table_args__ = (
        CheckConstraint(check_sql("kind", ZoneKind), name="ck_zone_kind"),
        CheckConstraint(
            check_sql("vehicle_type", VehicleType, nullable=True), name="ck_zone_vehicle_type"
        ),
        # Vùng hoạt động luôn gắn một Loại xe; vùng cấm đỗ áp cho mọi Loại xe.
        CheckConstraint(
            "(kind = 'operating' AND vehicle_type IS NOT NULL) OR kind = 'no_parking'",
            name="ck_zone_operating_type",
        ),
        # Mỗi Loại xe đúng một Vùng hoạt động (migration 0030).
        Index(
            "uq_zone_operating_vehicle_type",
            "vehicle_type",
            unique=True,
            postgresql_where=text("kind = 'operating'"),
        ),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    name: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    vehicle_type: Mapped[str | None] = mapped_column(Text)
    area: Mapped[Any] = mapped_column(
        Geography(geometry_type="MULTIPOLYGON", srid=4326, spatial_index=True), nullable=False
    )
    created_at: Mapped[datetime] = _created()


class Tariff(Base):
    """Dòng Bảng giá bất biến khi đã tới `effective_from` (AD-13): đổi giá là thêm dòng mới."""

    __tablename__ = "tariff"
    __table_args__ = (
        UniqueConstraint("renter_kind", "vehicle_type", "effective_from", name="uq_tariff_key"),
        CheckConstraint(check_sql("renter_kind", RenterKind), name="ck_tariff_renter_kind"),
        CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_tariff_vehicle_type"),
        CheckConstraint(
            "unlock_fee >= 0 AND per_minute >= 0 AND per_km >= 0", name="ck_tariff_money"
        ),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    renter_kind: Mapped[str] = mapped_column(Text, nullable=False)
    vehicle_type: Mapped[str] = mapped_column(Text, nullable=False)
    unlock_fee: Mapped[int] = mapped_column(BigInteger, nullable=False)
    per_minute: Mapped[int] = mapped_column(BigInteger, nullable=False)
    per_km: Mapped[int] = mapped_column(BigInteger, nullable=False)
    effective_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = _created()
