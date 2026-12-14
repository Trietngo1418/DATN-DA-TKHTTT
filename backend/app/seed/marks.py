"""Dấu nhận dòng do lệnh `seed-trips` ghi (B0, 14/12/2026).

Bảng `trip` có cờ `is_seed`; các bảng khác (lịch sử trạng thái, bảo trì, Báo hỏng, lệnh xe, Đặt
giữ, bản tin, Sự kiện lái) không có cờ, nên mọi dòng mẫu mang khóa chính bắt đầu bằng
`5eed5eed`: uuid5 tất định rồi thay 8 ký tự đầu. Khóa sinh ngẫu nhiên (`gen_random_uuid`) trùng
tiền tố này với xác suất 1/2³², nên `seed-trips --reset` xóa đúng dữ liệu mẫu mà không cần thêm
cột hay migration. Điều kiện lọc là một khoảng khóa, nên dùng được chỉ mục khóa chính.
"""

import uuid

from sqlalchemy.sql.elements import ColumnElement

PREFIX = "5eed5eed"
_NS = uuid.UUID("0b5e5eed-14de-4c12-9a26-1d2c0b0e5eed")
_LOW = uuid.UUID(PREFIX + "0" * 24)
_HIGH = uuid.UUID(PREFIX + "f" * 24)


def seed_uuid(kind: str, key: str) -> uuid.UUID:
    """Khóa tất định cho một dòng mẫu: cùng `kind`, `key` thì cùng khóa."""
    return uuid.UUID(PREFIX + uuid.uuid5(_NS, f"{kind}:{key}").hex[8:])


def is_seed_id(column: ColumnElement) -> ColumnElement[bool]:
    """Điều kiện SQL: khóa chính là khóa mẫu."""
    return column.between(_LOW, _HIGH)
