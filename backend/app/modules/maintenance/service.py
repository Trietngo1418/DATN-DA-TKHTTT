"""Truy vấn Báo hỏng cho mô-đun khác (trips kiểm điều kiện mở khóa FR-10, fleet ghi chú thẻ xe).

Tệp này chỉ đọc bảng của maintenance, không import trips hay fleet: `trips.service` import nó
lúc nạp. Nghiệp vụ phiếu (gửi, sửa, vào bảo trì, yêu cầu trả xe) ở `maintenance/damage.py`.
"""

import uuid

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import DamageSeverity, DamageStatus
from app.modules.maintenance.models import DamageReport


def _open():
    return DamageReport.status != DamageStatus.RESOLVED.value


async def has_open_major(session: AsyncSession, vehicle_id: uuid.UUID) -> bool:
    """Xe có Báo hỏng nặng chưa xong không (FR-10 `MAJOR_DAMAGE_OPEN`, FR-25 chặn ra bảo trì)."""
    q = (
        select(DamageReport.id)
        .where(
            DamageReport.vehicle_id == vehicle_id,
            DamageReport.severity == DamageSeverity.MAJOR.value,
            _open(),
        )
        .limit(1)
    )
    return (await session.execute(q)).first() is not None


async def open_minor_categories(
    session: AsyncSession, vehicle_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[str]]:
    """Loại lỗi (không trùng, theo thứ tự gửi) của Báo hỏng chưa xong không nặng, theo Xe.

    Gồm cả phiếu chưa đặt mức: Xe vẫn thuê được, Người thuê sau nên biết lỗi vừa được báo.
    """
    if not vehicle_ids:
        return {}
    rows = await session.execute(
        select(DamageReport.vehicle_id, DamageReport.category)
        .where(
            DamageReport.vehicle_id.in_(vehicle_ids),
            or_(
                DamageReport.severity == DamageSeverity.MINOR.value,
                DamageReport.severity.is_(None),
            ),
            _open(),
        )
        .order_by(DamageReport.created_at)
    )
    out: dict[uuid.UUID, list[str]] = {}
    for vid, cat in rows.all():
        kinds = out.setdefault(vid, [])
        if cat not in kinds:
            kinds.append(cat)
    return out
