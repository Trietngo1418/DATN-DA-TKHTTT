"""Đặt giữ (D11, FR-08, AD-8): mỗi Xe và mỗi Người thuê tối đa một Đặt giữ còn hạn.

Revision ID: 0027
Revises: 0015
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import ReservationStatus, check_sql

revision: str = "0027"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reservation",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "renter_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("user_account.id"),
            nullable=False,
        ),
        sa.Column(
            "vehicle_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("vehicle.id"), nullable=False
        ),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(check_sql("status", ReservationStatus), name="ck_reservation_status"),
    )
    active = sa.text("status = 'active'")
    op.create_index(
        "uq_reservation_vehicle_active",
        "reservation",
        ["vehicle_id"],
        unique=True,
        postgresql_where=active,
    )
    op.create_index(
        "uq_reservation_renter_active",
        "reservation",
        ["renter_id"],
        unique=True,
        postgresql_where=active,
    )
    op.create_index(
        "ix_reservation_active_expires", "reservation", ["expires_at"], postgresql_where=active
    )


def downgrade() -> None:
    op.drop_table("reservation")
