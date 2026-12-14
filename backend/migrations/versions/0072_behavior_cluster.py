"""D17 Nhóm hành vi `behavior_cluster`, `cluster_member` (story 11.7).

Revision ID: 0072
Revises: 0071
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0072"
down_revision: str | None = "0071"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "behavior_cluster",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "run_id",
            sa.Text(),
            sa.ForeignKey("model_run.run_id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("cluster_no", sa.Integer(), nullable=False),
        sa.Column("suggested_name", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=True),
        sa.Column("size", sa.Integer(), nullable=False),
        sa.Column("centroid", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.UniqueConstraint("run_id", "cluster_no", name="uq_behavior_cluster_run_no"),
        sa.CheckConstraint("size >= 0", name="ck_behavior_cluster_size"),
    )
    op.create_table(
        "cluster_member",
        sa.Column(
            "cluster_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("behavior_cluster.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("renter_id", postgresql.UUID(as_uuid=True), primary_key=True),
    )
    op.create_index("ix_cluster_member_renter", "cluster_member", ["renter_id"])


def downgrade() -> None:
    op.drop_table("cluster_member")
    op.drop_table("behavior_cluster")
