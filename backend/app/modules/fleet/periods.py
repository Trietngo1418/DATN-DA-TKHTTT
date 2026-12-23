"""Khoảng bảo trì (D2, AD-7): sự kiện gốc của trạng thái bảo trì.

Mô-đun `maintenance` quyết khi nào vào, ra (Báo hỏng nặng, nút của nhân viên, điều kiện chặn);
fleet chỉ ghi dòng `maintenance_period` và tính lại trạng thái. Khóa dòng Xe trước rồi mới đọc
khoảng đang mở, cùng thứ tự khóa với bản tin và ack (Xe trước, Chuyến sau).
"""

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.errors import AppError
from app.modules.fleet import status
from app.modules.fleet.models import MaintenancePeriod, Vehicle


async def lock_vehicle(session: AsyncSession, vehicle_id: uuid.UUID) -> Vehicle:
    """Khóa dòng Xe (`FOR UPDATE`) trong giao dịch của người gọi; không có thì 404."""
    v = (
        await session.execute(
            select(Vehicle).where(Vehicle.id == vehicle_id).with_for_update(key_share=True)
        )
    ).scalar_one_or_none()
    if v is None:
        raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
    return v


async def current(session: AsyncSession, vehicle_id: uuid.UUID) -> MaintenancePeriod | None:
    """Khoảng bảo trì đang mở của Xe, nếu có."""
    q = select(MaintenancePeriod).where(
        MaintenancePeriod.vehicle_id == vehicle_id, MaintenancePeriod.ended_at.is_(None)
    )
    return (await session.execute(q)).scalar_one_or_none()


async def open_period(
    session: AsyncSession, vehicle_id: uuid.UUID, *, by: uuid.UUID | None, note: str | None
) -> tuple[MaintenancePeriod, bool]:
    """Đưa Xe vào bảo trì; đang bảo trì rồi thì trả khoảng cũ (False). Tính lại trạng thái."""
    await lock_vehicle(session, vehicle_id)
    found = await current(session, vehicle_id)
    if found is not None:
        return found, False
    p = MaintenancePeriod(vehicle_id=vehicle_id, started_at=clock.now(), started_by=by, note=note)
    session.add(p)
    await session.flush()
    await status.recompute_status(session, vehicle_id)
    return p, True


async def close_period(
    session: AsyncSession, vehicle_id: uuid.UUID, *, by: uuid.UUID | None
) -> MaintenancePeriod | None:
    """Cho Xe ra bảo trì; không đang bảo trì thì trả None. Tính lại trạng thái."""
    await lock_vehicle(session, vehicle_id)
    p = await current(session, vehicle_id)
    if p is None:
        return None
    p.ended_at = clock.now()
    p.ended_by = by
    await session.flush()
    await status.recompute_status(session, vehicle_id)
    return p
