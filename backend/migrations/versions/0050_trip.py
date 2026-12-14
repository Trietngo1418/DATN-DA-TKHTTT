"""Chuyến `trip` (D6, AD-9, AD-11, AD-13).

Revision ID: 0050
Revises: 0016
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import ViolationStatus, check_sql

revision: str = "0050"
down_revision: str | None = "0016"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "trip",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("renter_id", UUID, sa.ForeignKey("user_account.id"), nullable=False),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("tariff_id", UUID, sa.ForeignKey("tariff.id"), nullable=False),
        sa.Column("unlock_command_id", UUID, sa.ForeignKey("vehicle_command.id"), unique=True),
        sa.Column("lock_command_id", UUID, sa.ForeignKey("vehicle_command.id"), unique=True),
        sa.Column("helmet_check_id", UUID),
        sa.Column("started_at", TS, nullable=False),
        sa.Column("ended_at", TS),
        sa.Column("fare_warned_at", TS),
        sa.Column("return_requested_at", TS),
        sa.Column("destination_station_id", UUID, sa.ForeignKey("station.id")),
        sa.Column("end_station_id", UUID, sa.ForeignKey("station.id")),
        sa.Column("suggested_route_m", sa.Integer()),
        sa.Column("actual_m", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("off_route", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("last_lon", sa.Float()),
        sa.Column("last_lat", sa.Float()),
        sa.Column("last_fix_at", TS),
        sa.Column("billed_m", sa.Integer()),
        sa.Column("billed_minutes", sa.Integer()),
        sa.Column("fare", sa.BigInteger()),
        sa.Column("driving_score", sa.Integer()),
        sa.Column("score_weights", postgresql.JSONB()),
        sa.Column("rating", sa.Integer()),
        sa.Column("comment", sa.Text()),
        sa.Column("violation_status", sa.Text(), nullable=False, server_default=sa.text("'none'")),
        sa.Column("reviewed_by", UUID),
        sa.Column("reviewed_at", TS),
        sa.Column("is_seed", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.CheckConstraint(
            check_sql("violation_status", ViolationStatus), name="ck_trip_violation"
        ),
        sa.CheckConstraint("actual_m >= 0", name="ck_trip_actual_m"),
        sa.CheckConstraint("rating IS NULL OR rating BETWEEN 1 AND 5", name="ck_trip_rating"),
    )
    op.create_index(
        "uq_trip_vehicle_open",
        "trip",
        ["vehicle_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.create_index(
        "uq_trip_renter_open",
        "trip",
        ["renter_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
    op.create_index("ix_trip_renter_started", "trip", ["renter_id", "started_at"])
    op.create_index("ix_trip_started", "trip", ["started_at"])


def downgrade() -> None:
    op.drop_table("trip")
