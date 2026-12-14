"""Nghiệp vụ maintenance. Story 4.6 chỉ cần `has_open_major` cho điều kiện mở khóa FR-10."""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession


async def has_open_major(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    """Xe có Báo hỏng nặng chưa xử lý xong không.

    Chưa có bảng Báo hỏng (story 7.1) nên luôn `False`; story 7.3 thay bằng truy vấn thật.
    """
    return False
