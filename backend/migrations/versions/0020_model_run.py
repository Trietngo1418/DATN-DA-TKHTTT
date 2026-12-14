"""Bảng `model_run` của học máy và đánh giá AI (AD-22).

Dải 0020–0024 của nhóm "Nền AI và học máy"; nối sau 0003 lúc build song song, phiên chính nối
lại chuỗi khi gộp.

Revision ID: 0020
Revises: 0004
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0020"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "model_run",
        sa.Column("run_id", sa.Text(), primary_key=True),
        sa.Column("model", sa.Text(), nullable=False),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("trigger", sa.Text(), nullable=False),
        sa.Column(
            "params",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("seed", sa.Integer(), nullable=True),
        sa.Column(
            "metrics",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("artifact", sa.Text(), nullable=True),
        sa.Column("error", sa.Text(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("kind IN ('train', 'score', 'eval')", name="ck_model_run_kind"),
        sa.CheckConstraint(
            "status IN ('running', 'succeeded', 'failed')", name="ck_model_run_status"
        ),
        sa.CheckConstraint("trigger IN ('schedule', 'manual', 'cli')", name="ck_model_run_trigger"),
    )
    op.create_index("ix_model_run_model_started", "model_run", ["model", "started_at"])


def downgrade() -> None:
    op.drop_index("ix_model_run_model_started", table_name="model_run")
    op.drop_table("model_run")
