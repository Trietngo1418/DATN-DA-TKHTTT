"""Bảng dữ liệu lịch sử cho học máy `hist_*` (story 11.1).

Lịch sử giả lập nằm riêng, chỉ trỏ tới bảng danh mục (`vehicle`, `station`, `tariff`); khi có bảng
Chuyến, Người thuê thật thì `app/ml/data.py` nối thêm (xem docstring ở đó).

Revision ID: 0021
Revises: 0020
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import (
    CampusCode,
    DamageCategory,
    DamageSeverity,
    DrivingEventKind,
    RenterKind,
    VehicleType,
    check_sql,
)

revision: str = "0021"
down_revision: str | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def _ts(name: str, nullable: bool = False) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), nullable=nullable)


def _vehicle_fk() -> sa.Column:
    return sa.Column(
        "vehicle_id", UUID, sa.ForeignKey("vehicle.id", ondelete="CASCADE"), nullable=False
    )


def upgrade() -> None:
    op.create_table(
        "hist_renter",
        sa.Column("id", UUID, primary_key=True),
        sa.Column("code", sa.Text(), nullable=False, unique=True),
        sa.Column("renter_kind", sa.Text(), nullable=False),
        sa.Column("persona", sa.Text(), nullable=False),
        sa.Column("home_campus", sa.Text(), nullable=False),
        sa.CheckConstraint(check_sql("renter_kind", RenterKind), name="ck_hist_renter_kind"),
        sa.CheckConstraint(
            "persona IN ('inter_campus_peak', 'short_on_campus', 'weekend', 'night_owl', 'casual')",
            name="ck_hist_renter_persona",
        ),
        sa.CheckConstraint(check_sql("home_campus", CampusCode), name="ck_hist_renter_campus"),
    )
    op.create_table(
        "hist_vehicle",
        sa.Column(
            "vehicle_id",
            UUID,
            sa.ForeignKey("vehicle.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        _ts("added_at"),
    )
    op.create_table(
        "hist_trip",
        sa.Column("id", UUID, primary_key=True),
        sa.Column(
            "renter_id",
            UUID,
            sa.ForeignKey("hist_renter.id", ondelete="CASCADE"),
            nullable=False,
        ),
        _vehicle_fk(),
        sa.Column("vehicle_type", sa.Text(), nullable=False),
        sa.Column("tariff_id", UUID, sa.ForeignKey("tariff.id"), nullable=False),
        sa.Column("start_station_id", UUID, sa.ForeignKey("station.id"), nullable=False),
        sa.Column("end_station_id", UUID, sa.ForeignKey("station.id"), nullable=False),
        sa.Column("start_campus", sa.Text(), nullable=False),
        sa.Column("end_campus", sa.Text(), nullable=False),
        _ts("started_at"),
        _ts("ended_at"),
        sa.Column("distance_m", sa.Integer(), nullable=False),
        sa.Column("fare", sa.BigInteger(), nullable=False),
        sa.Column("battery_start", sa.Integer(), nullable=True),
        sa.Column("battery_end", sa.Integer(), nullable=True),
        sa.Column("max_tilt_deg", sa.Float(), nullable=False),
        sa.Column("route_ratio", sa.Float(), nullable=False),
        sa.Column("driving_score", sa.Integer(), nullable=False),
        sa.Column("anomaly", sa.Text(), nullable=True),
        sa.Column("scenario", sa.Integer(), nullable=True),
        sa.Column("is_seed", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.CheckConstraint(check_sql("vehicle_type", VehicleType), name="ck_hist_trip_type"),
        sa.CheckConstraint(check_sql("start_campus", CampusCode), name="ck_hist_trip_start_campus"),
        sa.CheckConstraint(check_sql("end_campus", CampusCode), name="ck_hist_trip_end_campus"),
        sa.CheckConstraint(
            "anomaly IS NULL OR anomaly IN ('fall', 'odd_route', 'odd_battery_drain')",
            name="ck_hist_trip_anomaly",
        ),
        sa.CheckConstraint("ended_at > started_at", name="ck_hist_trip_time"),
        sa.CheckConstraint("distance_m >= 0 AND fare >= 0", name="ck_hist_trip_non_negative"),
        sa.CheckConstraint(
            "(vehicle_type = 'bike') = (battery_start IS NULL AND battery_end IS NULL)",
            name="ck_hist_trip_battery",
        ),
    )
    op.create_index("ix_hist_trip_started", "hist_trip", ["started_at"])
    op.create_index("ix_hist_trip_vehicle_started", "hist_trip", ["vehicle_id", "started_at"])
    op.create_index("ix_hist_trip_renter_started", "hist_trip", ["renter_id", "started_at"])
    op.create_index("ix_hist_trip_station_started", "hist_trip", ["start_station_id", "started_at"])
    op.create_table(
        "hist_driving_event",
        sa.Column("id", UUID, primary_key=True),
        _vehicle_fk(),
        sa.Column(
            "trip_id", UUID, sa.ForeignKey("hist_trip.id", ondelete="CASCADE"), nullable=True
        ),
        sa.Column("kind", sa.Text(), nullable=False),
        _ts("ts"),
        sa.CheckConstraint(check_sql("kind", DrivingEventKind), name="ck_hist_event_kind"),
    )
    op.create_index("ix_hist_event_vehicle_ts", "hist_driving_event", ["vehicle_id", "ts"])
    op.create_index("ix_hist_event_trip", "hist_driving_event", ["trip_id"])
    op.create_table(
        "hist_damage_report",
        sa.Column("id", UUID, primary_key=True),
        _vehicle_fk(),
        sa.Column(
            "trip_id", UUID, sa.ForeignKey("hist_trip.id", ondelete="CASCADE"), nullable=True
        ),
        _ts("reported_at"),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("severity", sa.Text(), nullable=False),
        sa.CheckConstraint(check_sql("category", DamageCategory), name="ck_hist_damage_category"),
        sa.CheckConstraint(check_sql("severity", DamageSeverity), name="ck_hist_damage_severity"),
    )
    op.create_index(
        "ix_hist_damage_vehicle_at", "hist_damage_report", ["vehicle_id", "reported_at"]
    )
    op.create_table(
        "hist_maintenance",
        sa.Column("id", UUID, primary_key=True),
        _vehicle_fk(),
        _ts("started_at"),
        _ts("ended_at"),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.CheckConstraint("reason IN ('damage')", name="ck_hist_maintenance_reason"),
        sa.CheckConstraint("ended_at > started_at", name="ck_hist_maintenance_time"),
    )
    op.create_index("ix_hist_maintenance_vehicle", "hist_maintenance", ["vehicle_id", "started_at"])


def downgrade() -> None:
    for table in (
        "hist_maintenance",
        "hist_damage_report",
        "hist_driving_event",
        "hist_trip",
        "hist_vehicle",
        "hist_renter",
    ):
        op.drop_table(table)
