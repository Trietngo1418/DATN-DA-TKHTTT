"""Lệnh xe có hạn 30 giây do server giữ (story 3.5): bảng `vehicle_command` (D13, AD-8).

Partial unique index "mỗi Xe tối đa một lệnh khóa/mở đang chờ"; lệnh còi không giới hạn.

Revision ID: 0016
Revises: 0021
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import CommandKind, CommandPurpose, CommandStatus, check_sql

revision: str = "0016"
down_revision: str | None = "0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "vehicle_command",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "vehicle_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("vehicle.id"),
            nullable=False,
        ),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("purpose", sa.Text(), nullable=False),
        sa.Column("requested_by", postgresql.UUID(as_uuid=True)),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deadline_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("acked_at", sa.DateTime(timezone=True)),
        sa.Column("late_ack_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(check_sql("kind", CommandKind), name="ck_vehicle_command_kind"),
        sa.CheckConstraint(
            check_sql("purpose", CommandPurpose), name="ck_vehicle_command_purpose"
        ),
        sa.CheckConstraint(check_sql("status", CommandStatus), name="ck_vehicle_command_status"),
        sa.CheckConstraint("deadline_at > sent_at", name="ck_vehicle_command_deadline"),
    )
    op.create_index(
        "uq_vehicle_command_pending_lock",
        "vehicle_command",
        ["vehicle_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending' AND kind IN ('lock', 'unlock')"),
    )
    op.create_index(
        "ix_vehicle_command_pending_deadline",
        "vehicle_command",
        ["deadline_at"],
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index(
        "ix_vehicle_command_vehicle_sent", "vehicle_command", ["vehicle_id", "sent_at"]
    )


def downgrade() -> None:
    op.drop_table("vehicle_command")
