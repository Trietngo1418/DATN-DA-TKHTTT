"""Cảnh báo "quá lâu chưa trả": Chuyến mở quá `long_trip_minutes` mà chưa kết thúc (bổ sung FR-27).

Người thuê quên trả xe thì Cước vẫn chạy và Xe không ai thuê được, mà không luật ngưỡng nào của
`fleet` thấy: Xe đứng yên, đã khóa, vẫn gửi bản tin đều. `trips` biết Chuyến nên tự quét, đăng ký
vào job `alerts.scan` như một bước (AD-3: `fleet` không import `trips`). Chuyến kết thúc thì Cảnh
báo tự đóng (`alerts.SELF_CLOSING`).
"""

from datetime import timedelta

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import get_settings
from app.core.enums import AlertKind, AlertSeverity, AlertSource, AlertStatus
from app.modules.fleet import alerts
from app.modules.fleet.models import Alert
from app.modules.trips.models import Trip


async def scan(session: AsyncSession) -> int:
    """Mở hoặc cập nhật Cảnh báo cho mọi Chuyến quá lâu. Trả số Chuyến đang quá lâu."""
    now = clock.now()
    since = now - timedelta(minutes=get_settings().long_trip_minutes)
    trips = (
        (
            await session.execute(
                select(Trip)
                .where(Trip.ended_at.is_(None), Trip.started_at <= since)
                .order_by(Trip.started_at)
            )
        )
        .scalars()
        .all()
    )
    for t in trips:
        await alerts.open_alert(
            session,
            t.vehicle_id,
            AlertKind.LONG_TRIP,
            source=AlertSource.THRESHOLD,
            severity=AlertSeverity.HIGH,
            detail={
                "trip_id": str(t.id),
                "started_at": t.started_at.isoformat(),
                "actual_m": t.actual_m,
            },
        )
    late = {t.vehicle_id for t in trips}
    stale = (
        await session.execute(
            select(Alert.vehicle_id)
            .where(
                Alert.kind == AlertKind.LONG_TRIP.value,
                or_(Alert.cleared_at.is_(None), Alert.status != AlertStatus.RESOLVED.value),
            )
            .distinct()
        )
    ).scalars()
    for vehicle_id in [v for v in stale if v not in late]:
        await alerts.clear(session, vehicle_id, [AlertKind.LONG_TRIP])
    return len(trips)
