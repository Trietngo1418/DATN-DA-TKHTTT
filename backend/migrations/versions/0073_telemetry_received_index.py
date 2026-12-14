"""Chỉ mục `telemetry (vehicle_id, received_at)` cho bước chấm bất thường mỗi phút (story 11.3).

Bước học máy của `alerts.scan` đọc bản tin 2 phút gần nhất và % pin đầu, cuối Chuyến theo giờ
máy chủ nhận; chỉ mục cũ theo `device_ts` không dùng được cho các truy vấn này.

Revision ID: 0073
Revises: 0072
Create Date: 2026-12-15
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0073"
down_revision: str | None = "0072"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_index("ix_telemetry_vehicle_received", "telemetry", ["vehicle_id", "received_at"])


def downgrade() -> None:
    op.drop_index("ix_telemetry_vehicle_received", table_name="telemetry")
