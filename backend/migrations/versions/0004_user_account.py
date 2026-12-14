"""Bảng tài khoản `user_account` (D1): vai trò, loại Người thuê, mật khẩu băm, khóa đăng nhập.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.core.enums import AccountStatus, RenterKind, UserRole, check_sql

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "user_account",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("email", sa.Text(), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text(), nullable=True),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("renter_kind", sa.Text(), nullable=True),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("full_name", sa.Text(), nullable=True),
        sa.Column("phone", sa.Text(), nullable=True),
        sa.Column("account_locked", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("failed_logins", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("login_locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("token_version", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("consented_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("activated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.CheckConstraint(check_sql("role", UserRole), name="ck_user_account_role"),
        sa.CheckConstraint(check_sql("status", AccountStatus), name="ck_user_account_status"),
        sa.CheckConstraint(
            check_sql("renter_kind", RenterKind, nullable=True), name="ck_user_account_renter_kind"
        ),
        sa.CheckConstraint(
            "(role = 'renter') = (renter_kind IS NOT NULL)", name="ck_user_account_renter_has_kind"
        ),
        sa.CheckConstraint("email = lower(email)", name="ck_user_account_email_lower"),
        sa.CheckConstraint("failed_logins >= 0", name="ck_user_account_failed_logins"),
    )


def downgrade() -> None:
    op.drop_table("user_account")
