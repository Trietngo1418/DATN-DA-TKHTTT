"""Vị trí Xe cho mô-đun khác đọc (trips kiểm chỗ trả xe, AD-9). Chỉ đọc."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.fleet.models import Telemetry, Vehicle
from app.seed.marks import is_seed_id


@dataclass(frozen=True, slots=True)
class Fix:
    lon: float
    lat: float
    received_at: datetime


async def last_fix(session: AsyncSession, vehicle_id: uuid.UUID) -> Fix | None:
    """Bản tin vị trí mới nhất của Xe (theo giờ server nhận)."""
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))
    row = (
        await session.execute(
            select(func.ST_X(geom), func.ST_Y(geom), Telemetry.received_at)
            .where(Telemetry.vehicle_id == vehicle_id)
            .order_by(Telemetry.received_at.desc())
            .limit(1)
        )
    ).first()
    return Fix(float(row[0]), float(row[1]), row[2]) if row else None


async def vehicle_position(
    session: AsyncSession, vehicle_id: uuid.UUID
) -> tuple[float, float] | None:
    """`last_location` của Xe (lon, lat), kể cả vị trí seed khi chưa có bản tin."""
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    row = (
        await session.execute(
            select(func.ST_X(geom), func.ST_Y(geom)).where(Vehicle.id == vehicle_id)
        )
    ).first()
    if row is None or row[0] is None:
        return None
    return float(row[0]), float(row[1])


async def track(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    start: datetime,
    end: datetime,
    *,
    seeded: bool = False,
) -> list[tuple[float, float]]:
    """Lộ trình của Xe trong một khoảng (lon, lat), theo thứ tự thời gian nhận.

    `seeded`: Chuyến mẫu. Trình giả lập vẫn gửi nhịp "xe đang đỗ" của chính Xe đó trong lúc Chuyến
    mẫu diễn ra; trộn hai nguồn thì đường vẽ nhảy qua lại, nên Chuyến mẫu chỉ lấy bản tin mẫu.
    """
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))
    rows = await session.execute(
        select(func.ST_X(geom), func.ST_Y(geom))
        .where(
            Telemetry.vehicle_id == vehicle_id,
            Telemetry.received_at >= start,
            Telemetry.received_at <= end,
            *([is_seed_id(Telemetry.id)] if seeded else []),
        )
        .order_by(Telemetry.received_at)
    )
    return [(float(r[0]), float(r[1])) for r in rows.all()]
