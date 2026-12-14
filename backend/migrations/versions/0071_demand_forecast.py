"""D16 Dự báo lượt thuê `demand_forecast` (story 11.6).

Revision ID: 0071
Revises: 0070
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0071"
down_revision: str | None = "0070"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "demand_forecast",
        sa.Column(
            "run_id",
            sa.Text(),
            sa.ForeignKey("model_run.run_id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "station_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("station.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("slot_start", sa.DateTime(timezone=True), primary_key=True),
        sa.Column("predicted_rentals", sa.Float(), nullable=False),
        sa.Column("suggestion", sa.Text(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("predicted_rentals >= 0", name="ck_demand_forecast_predicted"),
        sa.CheckConstraint(
            "suggestion IN ('add', 'remove', 'keep')", name="ck_demand_forecast_suggestion"
        ),
    )


def downgrade() -> None:
    op.drop_table("demand_forecast")
