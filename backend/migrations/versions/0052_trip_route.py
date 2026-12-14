"""Tuyến gợi ý trên Chuyến, Lệch tuyến, km theo tuyến; bảng `unlock_plan` (FR-11, FR-14).

Revision ID: 0052
Revises: 0030
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography
from sqlalchemy.dialects import postgresql

revision: str = "0052"
down_revision: str | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def _line() -> Geography:
    return Geography(geometry_type="LINESTRING", srid=4326, spatial_index=False)


def upgrade() -> None:
    op.add_column("trip", sa.Column("suggested_route", _line()))
    op.add_column(
        "trip",
        sa.Column(
            "destination_changed", sa.Boolean, nullable=False, server_default=sa.text("false")
        ),
    )
    op.add_column("trip", sa.Column("off_route_since", TS))
    op.add_column(
        "trip",
        sa.Column("billed_by_route", sa.Boolean, nullable=False, server_default=sa.text("false")),
    )
    op.create_table(
        "unlock_plan",
        sa.Column(
            "command_id",
            UUID,
            sa.ForeignKey("vehicle_command.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("destination_station_id", UUID, sa.ForeignKey("station.id"), nullable=False),
        sa.Column("route", _line()),
        sa.Column("route_m", sa.Integer),
        sa.Column("created_at", TS, nullable=False, server_default=sa.text("now()")),
    )


def downgrade() -> None:
    op.drop_table("unlock_plan")
    for col in ("billed_by_route", "off_route_since", "destination_changed", "suggested_route"):
        op.drop_column("trip", col)
