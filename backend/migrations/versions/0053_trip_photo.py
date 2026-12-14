"""Ảnh đội mũ, Ảnh trả xe: `trip_photo`, `helmet_check` (FR-47, FR-48; AD-24).

Revision ID: 0053
Revises: 0060
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import PhotoKind, PhotoVerdict, check_sql

revision: str = "0053"
down_revision: str | None = "0060"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def _id() -> sa.Column:
    return sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()"))


def upgrade() -> None:
    op.create_table(
        "trip_photo",
        _id(),
        sa.Column("media_key", sa.Text, nullable=False, unique=True),
        sa.Column("kind", sa.Text, nullable=False),
        sa.Column("renter_id", UUID, sa.ForeignKey("user_account.id"), nullable=False),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("trip_id", UUID, sa.ForeignKey("trip.id")),
        sa.Column("attempt", sa.Integer, nullable=False, server_default=sa.text("1")),
        sa.Column("verdict", sa.Text, nullable=False),
        sa.Column("reason", sa.Text),
        sa.Column("ai_meta", postgresql.JSONB),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("deleted_at", TS),
        sa.CheckConstraint(check_sql("kind", PhotoKind), name="ck_trip_photo_kind"),
        sa.CheckConstraint(check_sql("verdict", PhotoVerdict), name="ck_trip_photo_verdict"),
    )
    op.create_index("ix_trip_photo_trip", "trip_photo", ["trip_id", "kind"])
    op.create_index("ix_trip_photo_created", "trip_photo", ["created_at"])
    op.create_table(
        "helmet_check",
        _id(),
        sa.Column("renter_id", UUID, sa.ForeignKey("user_account.id"), nullable=False),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("photo_id", UUID, sa.ForeignKey("trip_photo.id"), nullable=False),
        sa.Column("verdict", sa.Text, nullable=False),
        sa.Column("expires_at", TS, nullable=False),
        sa.Column("used_at", TS),
        sa.Column("created_at", TS, nullable=False),
        sa.CheckConstraint(check_sql("verdict", PhotoVerdict), name="ck_helmet_check_verdict"),
    )
    op.create_index("ix_helmet_check_renter_at", "helmet_check", ["renter_id", "created_at"])
    op.create_foreign_key(
        "trip_helmet_check_id_fkey", "trip", "helmet_check", ["helmet_check_id"], ["id"]
    )
    op.alter_column("unlock_plan", "destination_station_id", nullable=True)
    op.add_column(
        "unlock_plan", sa.Column("helmet_check_id", UUID, sa.ForeignKey("helmet_check.id"))
    )


def downgrade() -> None:
    op.drop_column("unlock_plan", "helmet_check_id")
    op.alter_column("unlock_plan", "destination_station_id", nullable=False)
    op.drop_constraint("trip_helmet_check_id_fkey", "trip", type_="foreignkey")
    op.drop_table("helmet_check")
    op.drop_table("trip_photo")
