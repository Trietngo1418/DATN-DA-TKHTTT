"""Cột `damage_report.reported_category`: loại lỗi Người thuê tự chọn lúc gửi (AD-21, story 7.1).

AI phân loại ảnh (story 9.3) chép gợi ý sang cột chính thức `category`, nên `/me/cases` từng
hiện cho Người thuê loại AI đoán thay cho loại họ chọn. Cột mới giữ lựa chọn gốc, không đổi sau
khi gửi.

Điền cho phiếu cũ: giá trị "from" của lần đổi `category` sớm nhất trong `damage_report_change` (giá
trị trước lần sửa đầu tiên, của AI hay của nhân viên, chính là lựa chọn của Người thuê); phiếu chưa
từng đổi loại thì lấy `category`. Hai dòng cùng `at` thì dòng của hệ thống (AI, `actor_id` NULL)
xếp trước: AI không chép loại sau khi người đã sửa.

Revision ID: 0074
Revises: 0073
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

from app.core.enums import DamageCategory, check_sql

revision: str = "0074"
down_revision: str | None = "0073"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("damage_report", sa.Column("reported_category", sa.Text()))
    op.execute(
        """
        UPDATE damage_report r SET reported_category = COALESCE(
          (SELECT c.changes -> 'category' ->> 'from'
             FROM damage_report_change c
            WHERE c.report_id = r.id AND c.changes ? 'category'
            ORDER BY c.at, (c.actor_id IS NOT NULL), c.id
            LIMIT 1),
          r.category)
        """
    )
    op.alter_column("damage_report", "reported_category", nullable=False)
    op.create_check_constraint(
        "ck_damage_report_reported_category",
        "damage_report",
        check_sql("reported_category", DamageCategory),
    )


def downgrade() -> None:
    op.drop_constraint("ck_damage_report_reported_category", "damage_report", type_="check")
    op.drop_column("damage_report", "reported_category")
