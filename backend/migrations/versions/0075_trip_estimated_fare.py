"""Cước ước tính lúc mở khóa trên Chuyến (FR-11, FR-50).

App hiện Cước ước tính theo Tuyến gợi ý trước khi mở khóa nhưng chưa lưu số đó. Khiếu
nại "cước cao hơn ước tính" cần đúng số đã hiện, nên lệnh mở giữ số đó ở `unlock_plan` và chép sang
`trip` khi xe xác nhận mở. Chuyến cũ để trống.

Revision ID: 0075
Revises: 0074
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0075"
down_revision: str | None = "0074"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("unlock_plan", sa.Column("estimated_fare", sa.BigInteger()))
    op.add_column("trip", sa.Column("estimated_fare", sa.BigInteger()))


def downgrade() -> None:
    op.drop_column("trip", "estimated_fare")
    op.drop_column("unlock_plan", "estimated_fare")
