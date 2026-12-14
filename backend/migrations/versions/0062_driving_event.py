"""Sự kiện lái `driving_event` (D4, story 10.4, FR-52).

Revision ID: 0062
Revises: 0061
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

from app.core.enums import DrivingEventKind, DrivingEventSource, check_sql

revision: str = "0062"
down_revision: str | None = "0061"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "driving_event",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("trip_id", UUID, sa.ForeignKey("trip.id")),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("ts", TS, nullable=False),
        sa.Column("received_at", TS, nullable=False),
        sa.Column(
            "location",
            Geography(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("speed_kmh", sa.Float()),
        sa.Column("limit_kmh", sa.Integer()),
        sa.CheckConstraint(check_sql("kind", DrivingEventKind), name="ck_driving_event_kind"),
        sa.CheckConstraint(check_sql("source", DrivingEventSource), name="ck_driving_event_source"),
        sa.CheckConstraint(
            "(kind = 'overspeed') = (limit_kmh IS NOT NULL)", name="ck_driving_event_limit"
        ),
    )
    op.create_index(
        "uq_driving_event_key", "driving_event", ["vehicle_id", "kind", "ts"], unique=True
    )
    op.create_index("ix_driving_event_vehicle_ts", "driving_event", ["vehicle_id", "ts"])
    op.create_index("ix_driving_event_trip", "driving_event", ["trip_id"])


def downgrade() -> None:
    op.drop_table("driving_event")
