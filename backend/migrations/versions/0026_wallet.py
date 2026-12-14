"""Ví và Giao dịch ví (D7, AD-12): `wallet` có CHECK không âm, `wallet_txn` khóa idempotent.

Revision ID: 0026
Revises: 0020
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import WalletTxnKind, check_sql

revision: str = "0026"
down_revision: str | None = "0020"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "wallet",
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("user_account.id", ondelete="RESTRICT"),
            primary_key=True,
        ),
        sa.Column("balance", sa.BigInteger(), nullable=False, server_default=sa.text("0")),
        sa.Column("debt", sa.BigInteger(), nullable=False, server_default=sa.text("0")),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint("balance >= 0 AND debt >= 0", name="ck_wallet_non_negative"),
    )
    op.create_table(
        "wallet_txn",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("wallet.user_id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("kind", sa.Text(), nullable=False),
        sa.Column("amount", sa.BigInteger(), nullable=False),
        sa.Column("balance_delta", sa.BigInteger(), nullable=False),
        sa.Column("debt_delta", sa.BigInteger(), nullable=False),
        sa.Column("balance_after", sa.BigInteger(), nullable=False),
        sa.Column("debt_after", sa.BigInteger(), nullable=False),
        sa.Column("idempotency_key", sa.Text(), nullable=False, unique=True),
        sa.Column("reason", sa.Text()),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True)),
        sa.Column("trip_id", postgresql.UUID(as_uuid=True)),
        sa.Column("complaint_id", postgresql.UUID(as_uuid=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(check_sql("kind", WalletTxnKind), name="ck_wallet_txn_kind"),
        sa.CheckConstraint("amount > 0", name="ck_wallet_txn_amount"),
        sa.CheckConstraint("balance_after >= 0 AND debt_after >= 0", name="ck_wallet_txn_after"),
    )
    op.create_index("ix_wallet_txn_user_at", "wallet_txn", ["user_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_wallet_txn_user_at", table_name="wallet_txn")
    op.drop_table("wallet_txn")
    op.drop_table("wallet")
