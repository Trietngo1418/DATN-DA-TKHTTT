"""Nhân viên đưa Xe vào, ra bảo trì (story 5.3 phần 5.4; FR-25, UC29, AD-7).

`fleet.periods` ghi dòng `maintenance_period` và tính lại trạng thái; tệp này quyết điều kiện chặn.

- Vào: Xe đang có Chuyến hoặc có lệnh mở chuyến đang chờ thì chặn (`VEHICLE_IN_TRIP`). Báo hỏng
  nặng thì vẫn đưa Xe vào bảo trì giữa Chuyến, theo đường riêng ở `damage.py`.
- Ra: còn Báo hỏng nặng chưa xong thì chặn (`MAJOR_DAMAGE_OPEN`).
- Bấm lại cùng thao tác (giao diện chưa kịp làm mới) không lỗi, trả "không đổi".

Khóa dòng Xe trước khi xét điều kiện, cùng thứ tự với bản tin, ack và lệnh mở chuyến (Xe trước,
Chuyến sau), để Chuyến không được tạo xen giữa lúc xét và lúc ghi.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import MaintenanceAction, MaintenanceBlock
from app.core.errors import AppError
from app.modules.fleet import periods
from app.modules.fleet import status as fleet_status
from app.modules.maintenance import service


async def enter_blockers(session: AsyncSession, vehicle_id: uuid.UUID) -> list[MaintenanceBlock]:
    busy = await fleet_status.pending_trip_start(
        session, vehicle_id
    ) or await fleet_status.has_trip(session, vehicle_id)
    return [MaintenanceBlock.VEHICLE_IN_TRIP] if busy else []


async def exit_blockers(session: AsyncSession, vehicle_id: uuid.UUID) -> list[MaintenanceBlock]:
    major = await service.has_open_major(session, vehicle_id)
    return [MaintenanceBlock.MAJOR_DAMAGE_OPEN] if major else []


def _blocked(reasons: list[MaintenanceBlock]) -> AppError:
    return AppError(
        "MAINTENANCE_BLOCKED",
        "maintenance change blocked",
        status_code=409,
        details={"reasons": [r.value for r in reasons]},
    )


async def apply(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    action: MaintenanceAction,
    *,
    by: uuid.UUID,
    note: str | None = None,
) -> bool:
    """Vào hoặc ra bảo trì trong giao dịch của người gọi. Trả True khi trạng thái bảo trì đổi."""
    await periods.lock_vehicle(session, vehicle_id)
    active = await periods.current(session, vehicle_id) is not None
    if action == MaintenanceAction.ENTER:
        if active:
            return False
        reasons = await enter_blockers(session, vehicle_id)
        if reasons:
            raise _blocked(reasons)
        await periods.open_period(session, vehicle_id, by=by, note=note)
        return True
    if not active:
        return False
    reasons = await exit_blockers(session, vehicle_id)
    if reasons:
        raise _blocked(reasons)
    await periods.close_period(session, vehicle_id, by=by)
    return True
