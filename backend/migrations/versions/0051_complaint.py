"""Khiếu nại `complaint` (D12, AD-12, AD-21); FK `wallet_txn.trip_id`, `wallet_txn.complaint_id`.

Revision ID: 0051
Revises: 0050
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import ComplaintCategory, ComplaintStatus, check_sql

revision: str = "0051"
down_revision: str | None = "0050"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

UUID = postgresql.UUID(as_uuid=True)


def upgrade() -> None:
    op.create_table(
        "complaint",
        sa.Column("id", UUID, primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("trip_id", UUID, sa.ForeignKey("trip.id"), nullable=False),
        sa.Column("renter_id", UUID, sa.ForeignKey("user_account.id"), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("requested_amount", sa.BigInteger(), nullable=False),
        sa.Column(
            "ai_category", sa.Text(), nullable=False, server_default=sa.text("'unclassified'")
        ),
        sa.Column("ai_summary", sa.Text()),
        sa.Column("category", sa.Text(), nullable=False, server_default=sa.text("'unclassified'")),
        sa.Column("status", sa.Text(), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("refund_amount", sa.BigInteger()),
        sa.Column("decided_by", UUID),
        sa.Column("decided_at", sa.DateTime(timezone=True)),
        sa.Column("internal_note", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(check_sql("status", ComplaintStatus), name="ck_complaint_status"),
        sa.CheckConstraint(
            check_sql("ai_category", ComplaintCategory), name="ck_complaint_ai_category"
        ),
        sa.CheckConstraint(check_sql("category", ComplaintCategory), name="ck_complaint_category"),
        sa.CheckConstraint("requested_amount >= 0", name="ck_complaint_requested"),
        sa.CheckConstraint(
            "refund_amount IS NULL OR refund_amount >= 0", name="ck_complaint_refund"
        ),
    )
    op.create_index(
        "uq_complaint_trip_pending",
        "complaint",
        ["trip_id"],
        unique=True,
        postgresql_where=sa.text("status = 'pending'"),
    )
    op.create_index("ix_complaint_renter_at", "complaint", ["renter_id", "created_at"])
    op.create_index("ix_complaint_status_at", "complaint", ["status", "created_at"])
    op.create_foreign_key("wallet_txn_trip_id_fkey", "wallet_txn", "trip", ["trip_id"], ["id"])
    op.create_foreign_key(
        "wallet_txn_complaint_id_fkey", "wallet_txn", "complaint", ["complaint_id"], ["id"]
    )
    op.create_index("ix_wallet_txn_trip_id", "wallet_txn", ["trip_id"])


def downgrade() -> None:
    op.drop_index("ix_wallet_txn_trip_id", table_name="wallet_txn")
    op.drop_constraint("wallet_txn_complaint_id_fkey", "wallet_txn", type_="foreignkey")
    op.drop_constraint("wallet_txn_trip_id_fkey", "wallet_txn", type_="foreignkey")
    op.drop_table("complaint")
