"""Bãi xe đang đỗ của Xe (`vehicle.station_id`) theo vị trí thật (đợt 0 audit 21/12/2026).

`station_id` là bãi Xe đang đỗ, không phải bãi gán lúc nạp danh mục: panel xe ghi tên bãi, ghim và
báo cáo đếm Xe theo cột này. Trước đây cột chỉ đổi khi nhân viên sửa tay, nên Xe đi xong một Chuyến
vẫn mang bãi cũ (23/37 Xe Cơ sở N lệch, ghim ra "13/10"). Giờ cột đổi theo vị trí:

- Chuyến kết thúc trong một Bãi: Xe thuộc Bãi đó (`trips.rides.on_lock_confirmed`).
- Bản tin của Xe đang khóa, không trong Chuyến, nằm trong bán kính một Bãi khác bãi đang ghi (Xe
  được dời bằng tay, Trình giả lập đưa Xe về bãi): đổi theo Bãi đó.

Xe đỗ ngoài mọi Bãi thì giữ bãi cũ. Bãi và Cơ sở luôn đổi cùng nhau, ở mọi đường ghi (cuối Chuyến,
bản tin, lệnh đồng bộ), để K1 đếm theo Cơ sở và panel xe ghi Bãi không cho hai câu trả lời. Thực tế
chỉ xe đạp điện, xe đạp mới sang Cơ sở khác: scooter điện bị chặn trả xe ngoài Cơ sở (FR-30).
"""

import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import LockState, VehicleStatus
from app.modules.catalog import service as catalog
from app.modules.catalog.models import Station
from app.modules.fleet.models import Vehicle


async def park_at(
    session: AsyncSession, v: Vehicle, station_id: uuid.UUID, campus_id: uuid.UUID
) -> bool:
    """Ghi Bãi đang đỗ của Xe. Trả True nếu có đổi."""
    if v.station_id == station_id and v.campus_id == campus_id:
        return False
    v.station_id = station_id
    v.campus_id = campus_id
    await session.flush()
    return True


async def sync_from_fix(session: AsyncSession, v: Vehicle, lon: float, lat: float) -> bool:
    """Xe đang khóa, không trong Chuyến, trong bán kính một Bãi: ghi Bãi đó. Trả True nếu đổi."""
    if v.lock_state != LockState.LOCKED.value or v.status == VehicleStatus.IN_TRIP.value:
        return False
    hit = await catalog.station_at(session, lon, lat)
    if hit is None:
        return False
    return await park_at(session, v, *hit)


async def park_after_trip(
    session: AsyncSession, vehicle_id: uuid.UUID, station_id: uuid.UUID
) -> bool:
    """Chuyến kết thúc trong Bãi `station_id`: Xe thuộc Bãi đó."""
    v = await session.get(Vehicle, vehicle_id)
    if v is None:
        return False
    campus_id = await catalog.station_campus(session, station_id)
    if campus_id is None:
        return False
    return await park_at(session, v, station_id, campus_id)


async def parked_counts(
    session: AsyncSession, *, available_only: bool = False
) -> dict[uuid.UUID, int]:
    """Số Xe đang đỗ trong bán kính mỗi Bãi theo vị trí thật (mọi trạng thái trừ đang chạy; hoặc
    chỉ Xe sẵn sàng). Bãi không có Xe nào thì không có khóa."""
    stmt = (
        select(Station.id, func.count(Vehicle.id))
        .join(Vehicle, catalog.parked_in_station(Vehicle.last_location))
        .group_by(Station.id)
    )
    if available_only:
        stmt = stmt.where(Vehicle.status == VehicleStatus.AVAILABLE.value)
    else:
        stmt = stmt.where(Vehicle.status != VehicleStatus.IN_TRIP.value)
    return {sid: int(n) for sid, n in (await session.execute(stmt)).all()}


async def sync_all_stations(session: AsyncSession, *, apply: bool) -> list[tuple[str, str, str]]:
    """Đồng bộ một lần Bãi theo vị trí cho mọi Xe không có Chuyến đang mở và đang đỗ trong bán kính
    một Bãi (lệnh `sync-vehicle-stations`). Ghi `station_id` và `campus_id` theo Bãi, giống
    `park_at`. Xe lệch là Xe có Bãi hoặc Cơ sở khác Bãi theo vị trí (so bằng id). Trả (mã Xe, bãi
    cũ, bãi mới); `apply=False` thì chỉ liệt kê."""
    from sqlalchemy import exists, update
    from sqlalchemy.orm import aliased

    from app.modules.trips.models import Trip

    here = aliased(Station)
    old = aliased(Station)
    real = (
        select(here.id)
        .where(func.ST_DWithin(here.location, Vehicle.last_location, here.radius_m))
        .order_by(here.location.op("<->")(Vehicle.last_location))
        .limit(1)
        .correlate(Vehicle)
        .scalar_subquery()
    )
    open_trip = exists().where(Trip.vehicle_id == Vehicle.id, Trip.ended_at.is_(None))
    rows = (
        await session.execute(
            select(Vehicle.id, Vehicle.code, Vehicle.station_id, Vehicle.campus_id, old.name, real)
            .outerjoin(old, old.id == Vehicle.station_id)
            .where(~open_trip, Vehicle.last_location.is_not(None))
            .order_by(Vehicle.code)
        )
    ).all()
    stations = {
        sid: (name, campus_id)
        for sid, name, campus_id in await session.execute(
            select(Station.id, Station.name, Station.campus_id)
        )
    }
    out = []
    for vid, code, old_sid, old_campus, old_name, sid in rows:
        if sid is None:
            continue
        name, campus_id = stations[sid]
        if old_sid == sid and old_campus == campus_id:
            continue
        out.append((code, old_name or "", name))
        if apply:
            await session.execute(
                update(Vehicle).where(Vehicle.id == vid).values(station_id=sid, campus_id=campus_id)
            )
    return out
