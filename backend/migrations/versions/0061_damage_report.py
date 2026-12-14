"""Báo hỏng `damage_report` (D8, story 7.1, 7.3) và lịch sử đổi `damage_report_change`.

Revision ID: 0061
Revises: 0072
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import DamageCategory, DamageSeverity, DamageStatus, check_sql

revision: str = "0061"
down_revision: str | None = "0072"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)
TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "damage_report",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("vehicle_id", UUID, sa.ForeignKey("vehicle.id"), nullable=False),
        sa.Column("trip_id", UUID, sa.ForeignKey("trip.id")),
        sa.Column("reporter_id", UUID, sa.ForeignKey("user_account.id"), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column(
            "media_keys",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column("ai_category", sa.Text()),
        sa.Column("ai_severity", sa.Text()),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("severity", sa.Text()),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("assignee_id", UUID, sa.ForeignKey("user_account.id")),
        sa.Column("internal_note", sa.Text()),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("claimed_at", TS),
        sa.Column("updated_at", TS, nullable=False),
        sa.Column("closed_at", TS),
        sa.CheckConstraint(check_sql("category", DamageCategory), name="ck_damage_report_category"),
        sa.CheckConstraint(
            check_sql("severity", DamageSeverity, nullable=True), name="ck_damage_report_severity"
        ),
        sa.CheckConstraint(
            check_sql("ai_category", DamageCategory, nullable=True),
            name="ck_damage_report_ai_category",
        ),
        sa.CheckConstraint(
            check_sql("ai_severity", DamageSeverity, nullable=True),
            name="ck_damage_report_ai_severity",
        ),
        sa.CheckConstraint(check_sql("status", DamageStatus), name="ck_damage_report_status"),
        sa.CheckConstraint(
            "(status = 'resolved') = (closed_at IS NOT NULL)", name="ck_damage_report_closed"
        ),
        sa.CheckConstraint(
            "(assignee_id IS NULL) = (claimed_at IS NULL)", name="ck_damage_report_claimed"
        ),
        sa.CheckConstraint("cardinality(media_keys) <= 3", name="ck_damage_report_media_count"),
    )
    op.create_index(
        "ix_damage_report_open_major",
        "damage_report",
        ["vehicle_id"],
        postgresql_where=sa.text("severity = 'major' AND status <> 'resolved'"),
    )
    op.create_index(
        "ix_damage_report_vehicle_created", "damage_report", ["vehicle_id", "created_at"]
    )
    op.create_index(
        "ix_damage_report_reporter_created", "damage_report", ["reporter_id", "created_at"]
    )
    op.create_index("ix_damage_report_status_created", "damage_report", ["status", "created_at"])
    op.create_index(
        "ix_damage_report_media_keys", "damage_report", ["media_keys"], postgresql_using="gin"
    )

    op.create_table(
        "damage_report_change",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("report_id", UUID, sa.ForeignKey("damage_report.id"), nullable=False),
        sa.Column("actor_id", UUID, sa.ForeignKey("user_account.id")),
        sa.Column("at", TS, nullable=False),
        sa.Column("changes", postgresql.JSONB(), nullable=False),
    )
    op.create_index(
        "ix_damage_report_change_report_at", "damage_report_change", ["report_id", "at"]
    )


def downgrade() -> None:
    op.drop_table("damage_report_change")
    op.drop_table("damage_report")
