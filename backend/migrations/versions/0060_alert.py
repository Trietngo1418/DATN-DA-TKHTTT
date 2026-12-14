"""Cảnh báo `alert` (D14, AD-10, story 5.5).

Partial unique index "mỗi `dedupe_key` tối đa một Cảnh báo chưa đã xử lý"; CHECK giữ trạng thái
khớp người nhận việc và các mốc thời gian.

Revision ID: 0060
Revises: 0030
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import AlertKind, AlertSeverity, AlertSource, AlertStatus, check_sql

revision: str = "0060"
down_revision: str | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "alert",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("severity", sa.Text(), nullable=False),
        sa.Column("dedupe_key", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column(
            "detail",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("assignee_id", UUID, sa.ForeignKey("user_account.id")),
        sa.Column("opened_at", TS, nullable=False),
        sa.Column("claimed_at", TS),
        sa.Column("resolved_at", TS),
        sa.Column("last_seen_at", TS, nullable=False),
        sa.Column("cleared_at", TS),
        sa.CheckConstraint(check_sql("kind", AlertKind), name="ck_alert_kind"),
        sa.CheckConstraint(check_sql("source", AlertSource), name="ck_alert_source"),
        sa.CheckConstraint(check_sql("severity", AlertSeverity), name="ck_alert_severity"),
        sa.CheckConstraint(check_sql("status", AlertStatus), name="ck_alert_status"),
        sa.CheckConstraint(
            "(status = 'new' AND assignee_id IS NULL AND claimed_at IS NULL "
            "AND resolved_at IS NULL) "
            "OR (status = 'in_progress' AND assignee_id IS NOT NULL AND claimed_at IS NOT NULL "
            "AND resolved_at IS NULL) "
            "OR (status = 'resolved' AND resolved_at IS NOT NULL)",
            name="ck_alert_status_fields",
        ),
    )
    op.create_index(
        "uq_alert_open_key",
        "alert",
        ["dedupe_key"],
        unique=True,
        postgresql_where=sa.text("status <> 'resolved'"),
    )
    op.create_index("ix_alert_key_opened", "alert", ["dedupe_key", "opened_at"])
    op.create_index("ix_alert_status_opened", "alert", ["status", "opened_at"])
    op.create_index("ix_alert_vehicle_opened", "alert", ["vehicle_id", "opened_at"])


def downgrade() -> None:
    op.drop_table("alert")
