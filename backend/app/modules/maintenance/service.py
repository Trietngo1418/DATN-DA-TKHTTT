"""Truy vấn Báo hỏng cho mô-đun khác (trips kiểm điều kiện mở khóa FR-10, fleet ghi chú thẻ xe).

Tệp này chỉ đọc bảng của maintenance, không import trips hay fleet: `trips.service` import nó
lúc nạp. Nghiệp vụ phiếu (gửi, sửa, vào bảo trì, yêu cầu trả xe) ở `maintenance/damage.py`.
"""

import uuid
from datetime import datetime, timedelta

from sqlalchemy import case, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import DamageSeverity, DamageStatus
from app.modules.maintenance.models import DamageReport

# Hạn xử lý theo mức (hàng việc, story 5.7): nặng 48 giờ, nhẹ hoặc chưa đặt mức 7 ngày.
DUE = {DamageSeverity.MAJOR.value: timedelta(hours=48)}
DUE_DEFAULT = timedelta(days=7)


def due_at(r: DamageReport) -> datetime:
    return r.created_at + DUE.get(r.severity or "", DUE_DEFAULT)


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


async def open_major_vehicles(
    session: AsyncSession, vehicle_ids: list[uuid.UUID]
) -> set[uuid.UUID]:
    """Xe (trong danh sách) còn Báo hỏng nặng chưa xong: thẻ xe nêu lý do chưa cho thuê (FR-26)."""
    if not vehicle_ids:
        return set()
    rows = await session.execute(
        select(DamageReport.vehicle_id)
        .where(
            DamageReport.vehicle_id.in_(vehicle_ids),
            DamageReport.severity == DamageSeverity.MAJOR.value,
            _open(),
        )
        .distinct()
    )
    return set(rows.scalars().all())


async def open_minor_categories(
    session: AsyncSession, vehicle_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[str]]:
    """Loại lỗi (không trùng, theo thứ tự gửi) của Báo hỏng chưa xong không nặng, theo Xe.

    Gồm cả phiếu chưa đặt mức: Xe vẫn thuê được, Người thuê sau nên biết lỗi vừa được báo.
    Ghi chú này công khai cho Người thuê (AD-21): phiếu chưa ai nhận thì lấy loại Người thuê báo,
    không lấy loại AI đã chép sang cột chính thức; nhân viên nhận việc là đã xác nhận loại.
    """
    if not vehicle_ids:
        return {}
    shown = case(
        (DamageReport.status == DamageStatus.NEW.value, DamageReport.reported_category),
        else_=DamageReport.category,
    )
    rows = await session.execute(
        select(DamageReport.vehicle_id, shown)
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


async def open_reports(session: AsyncSession, vehicle_id: uuid.UUID) -> list[DamageReport]:
    """Báo hỏng chưa xong của một Xe, nặng trước rồi mới nhất trước (panel xe, story 5.3)."""
    major_first = (DamageReport.severity == DamageSeverity.MAJOR.value).desc().nulls_last()
    q = (
        select(DamageReport)
        .where(DamageReport.vehicle_id == vehicle_id, _open())
        .order_by(major_first, DamageReport.created_at.desc(), DamageReport.id)
    )
    return list((await session.execute(q)).scalars().all())
