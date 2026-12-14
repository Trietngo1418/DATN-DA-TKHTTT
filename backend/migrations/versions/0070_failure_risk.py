"""D15 Nguy cơ hỏng `failure_risk` (story 11.5).

Dải 0070–0079 của nhóm "Nền AI và học máy".

Revision ID: 0070
Revises: 0053
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0070"
down_revision: str | None = "0053"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "failure_risk",
        sa.Column(
            "run_id",
            sa.Text(),
            sa.ForeignKey("model_run.run_id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "vehicle_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("vehicle.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("rank", sa.Integer(), nullable=False),
        sa.Column("risk", sa.Float(), nullable=False),
        sa.Column("top_factors", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "features",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("risk >= 0 AND risk <= 1", name="ck_failure_risk_range"),
        sa.CheckConstraint("rank >= 1", name="ck_failure_risk_rank"),
    )
    op.create_index("ix_failure_risk_vehicle", "failure_risk", ["vehicle_id"])


def downgrade() -> None:
    op.drop_table("failure_risk")
