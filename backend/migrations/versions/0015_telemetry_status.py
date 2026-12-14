"""Bản tin thiết bị và Trạng thái xe suy ra (story 3.2): `telemetry` (D4),
`vehicle_status_history`, `maintenance_period` (D2), cột `lock_state`, `speed_kmh` của `vehicle`.

Xe đang `maintenance` từ bộ nạp được mở sẵn một `maintenance_period`, để
`fleet.recompute_status` giữ đúng trạng thái bảo trì.

Revision ID: 0015
Revises: 0005
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

from app.core.enums import LockState, VehicleStatus, check_sql

revision: str = "0015"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _id() -> sa.Column:
    return sa.Column(
        "id",
        postgresql.UUID(as_uuid=True),
        primary_key=True,
        server_default=sa.text("gen_random_uuid()"),
    )


def _vehicle_fk() -> sa.Column:
    return sa.Column(
        "vehicle_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("vehicle.id"), nullable=False
    )


def upgrade() -> None:
    op.add_column("vehicle", sa.Column("lock_state", sa.Text(), nullable=True))
    op.add_column("vehicle", sa.Column("speed_kmh", sa.Float(), nullable=True))
    op.create_check_constraint(
        "ck_vehicle_lock_state", "vehicle", check_sql("lock_state", LockState, nullable=True)
    )

    op.create_table(
        "telemetry",
        _id(),
        _vehicle_fk(),
        sa.Column("device_ts", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "location",
            Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("speed_kmh", sa.Float(), nullable=False),
        sa.Column("lock_state", sa.Text(), nullable=False),
        sa.Column("accel_x", sa.Float(), nullable=False),
        sa.Column("accel_y", sa.Float(), nullable=False),
        sa.Column("accel_z", sa.Float(), nullable=False),
        sa.Column("tilt_deg", sa.Float(), nullable=False),
        sa.Column("battery_pct", sa.Integer(), nullable=True),
        sa.Column(
            "events",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.CheckConstraint(check_sql("lock_state", LockState), name="ck_telemetry_lock_state"),
        sa.CheckConstraint(
            "battery_pct IS NULL OR battery_pct BETWEEN 0 AND 100", name="ck_telemetry_battery"
        ),
        sa.CheckConstraint("speed_kmh >= 0", name="ck_telemetry_speed"),
    )
    op.create_index("ix_telemetry_vehicle_ts", "telemetry", ["vehicle_id", "device_ts"])

    op.create_table(
        "vehicle_status_history",
        _id(),
        _vehicle_fk(),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("prev_status", sa.Text(), nullable=True),
        sa.Column("changed_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(check_sql("status", VehicleStatus), name="ck_status_history_status"),
        sa.CheckConstraint(
            check_sql("prev_status", VehicleStatus, nullable=True), name="ck_status_history_prev"
        ),
    )
    op.create_index(
        "ix_status_history_vehicle_at", "vehicle_status_history", ["vehicle_id", "changed_at"]
    )

    op.create_table(
        "maintenance_period",
        _id(),
        _vehicle_fk(),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("started_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("ended_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
    )
    op.create_index("ix_maintenance_period_vehicle_id", "maintenance_period", ["vehicle_id"])
    op.create_index(
        "uq_maintenance_open",
        "maintenance_period",
        ["vehicle_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.execute(
        "INSERT INTO maintenance_period (vehicle_id, started_at, note) "
        "SELECT id, now(), 'nạp sẵn' FROM vehicle WHERE status = 'maintenance'"
    )


def downgrade() -> None:
    for table in ("maintenance_period", "vehicle_status_history", "telemetry"):
        op.drop_table(table)
    op.drop_constraint("ck_vehicle_lock_state", "vehicle", type_="check")
    op.drop_column("vehicle", "speed_kmh")
    op.drop_column("vehicle", "lock_state")
