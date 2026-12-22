"""Dấu nhận khách mô phỏng (NPC): `user_account.id` bắt đầu bằng `5a5a0a9c`.

Cùng cách với `app/seed/marks.py` (`5eed5eed`): uuid5 tất định rồi thay 8 ký tự đầu, nên không cần
thêm cột hay migration. Chuyến của khách mô phỏng là Chuyến có `renter_id` trong khoảng khóa này;
báo cáo và danh sách Người thuê loại bằng `~is_npc_id(...)`. Không dùng `trip.is_seed`: cờ đó làm lộ
trình chỉ đọc bản tin mẫu và bị `seed-trips --reset` xóa.
"""

import uuid

from sqlalchemy.sql.elements import ColumnElement

PREFIX = "5a5a0a9c"
_NS = uuid.UUID("0b5e0a9c-22de-4c12-9a26-1d2c0b0e0a9c")
_LOW = uuid.UUID(PREFIX + "0" * 24)
_HIGH = uuid.UUID(PREFIX + "f" * 24)


def npc_uuid(n: int) -> uuid.UUID:
    """Khóa tài khoản của khách mô phỏng thứ `n`."""
    return uuid.UUID(PREFIX + uuid.uuid5(_NS, f"renter:{n}").hex[8:])


def is_npc_id(column: ColumnElement) -> ColumnElement[bool]:
    """Điều kiện SQL: khóa Người thuê là khách mô phỏng."""
    return column.between(_LOW, _HIGH)
