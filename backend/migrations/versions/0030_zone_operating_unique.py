"""Mỗi Loại xe đúng một Vùng hoạt động (story 6.2, FR-30): chỉ mục duy nhất có điều kiện.

Màn vẽ vùng vẽ lại Vùng hoạt động thay vì thêm vùng thứ hai; `seed_catalog` cũng tìm vùng theo
Loại xe bằng `scalar_one_or_none`, nên hai vùng cùng Loại xe sẽ làm hỏng lần nạp sau.

Revision ID: 0030
Revises: 0026
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0030"
down_revision: str | None = "0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index(
        "uq_zone_operating_vehicle_type",
        "zone",
        ["vehicle_type"],
        unique=True,
        postgresql_where=sa.text("kind = 'operating'"),
    )


def downgrade() -> None:
    op.drop_index("uq_zone_operating_vehicle_type", table_name="zone")
