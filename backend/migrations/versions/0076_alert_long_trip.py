"""Thêm loại Cảnh báo `long_trip` (quá lâu chưa trả, bổ sung FR-27).

Bảng dựng mới đã có sẵn loại này vì `0060` lấy danh sách từ enum; gỡ rồi dựng lại ràng buộc thì
bảng cũ và bảng mới giống nhau.

Revision ID: 0076
Revises: 0075
Create Date: 2026-12-22
"""

from collections.abc import Sequence

from alembic import op

from app.core.enums import AlertKind, check_sql

revision: str = "0076"
down_revision: str | None = "0075"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint("ck_alert_kind", "alert", type_="check")
    op.create_check_constraint("ck_alert_kind", "alert", check_sql("kind", AlertKind))


def downgrade() -> None:
    op.execute("DELETE FROM alert WHERE kind = 'long_trip'")
    op.drop_constraint("ck_alert_kind", "alert", type_="check")
    old = ", ".join(f"'{k.value}'" for k in AlertKind if k is not AlertKind.LONG_TRIP)
    op.create_check_constraint("ck_alert_kind", "alert", f"kind IN ({old})")
