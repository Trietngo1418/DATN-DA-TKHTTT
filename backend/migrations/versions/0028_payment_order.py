"""Đơn nạp VNPay `payment_order` (D7, AD-14).

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import PaymentOrderStatus, check_sql

revision: str = "0028"
down_revision: str | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "payment_order",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("user_account.id"),
            nullable=False,
        ),
        sa.Column("vnp_txn_ref", sa.Text(), nullable=False, unique=True),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("settled_at", sa.DateTime(timezone=True)),
        sa.Column("vnp_response_code", sa.Text()),
        sa.Column("vnp_transaction_no", sa.Text()),
        sa.Column("wallet_txn_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("wallet_txn.id")),
        sa.CheckConstraint(check_sql("status", PaymentOrderStatus), name="ck_payment_order_status"),
        sa.CheckConstraint("amount > 0", name="ck_payment_order_amount"),
    )
    op.create_index("ix_payment_order_user_id", "payment_order", ["user_id"])


def downgrade() -> None:
    op.drop_table("payment_order")
