"""Mỗi bãi đỗ bao nhiêu xe theo giờ trong kỳ (22/12/2026): bãi hết xe hoặc hết chỗ trả xe bao lâu.

Dựng lại từ bản tin thiết bị: ở mỗi mốc giờ, Xe không trong Chuyến và có tọa độ gần nhất nằm trong
bán kính bãi là đang đỗ ở bãi đó. Chỉ xét 6–22 giờ. Mốc mà dưới 80% số Xe đã có bản tin thì bỏ, để
ngày đầu chạy hệ thống không bị đọc thành "bãi trống". Bãi mới thêm trong kỳ thì tính từ mốc
đầu tiên có Xe; chưa có Xe nào thì chưa có số liệu, không phải "hết xe 100%".
"""

from dataclasses import dataclass
from datetime import datetime, time, timedelta

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.reports.revenue import TZ, Period

FIRST_HOUR, LAST_HOUR = 6, 21
MIN_FLEET_SEEN = 0.8
# Sai số GPS khi so với bán kính bãi, mét.
SLACK_M = 10

_SQL = text(
    """
    WITH slot AS (SELECT unnest(CAST(:slots AS timestamptz[])) AS at),
    fix AS (
        SELECT s.at, v.id AS vehicle, f.location
        FROM slot s CROSS JOIN vehicle v
        CROSS JOIN LATERAL (
            SELECT location FROM telemetry t
            WHERE t.vehicle_id = v.id AND t.device_ts <= s.at
            ORDER BY t.device_ts DESC LIMIT 1
        ) f
    ),
    seen AS (SELECT at, count(*) AS n FROM fix GROUP BY at),
    parked AS (
        SELECT * FROM fix f WHERE NOT EXISTS (
            SELECT 1 FROM trip t WHERE t.vehicle_id = f.vehicle AND t.started_at <= f.at
              AND (t.ended_at IS NULL OR t.ended_at > f.at)
        )
    )
    SELECT st.id, s.at, count(p.vehicle)::int, st.created_at
    FROM seen s CROSS JOIN station st
    LEFT JOIN parked p ON p.at = s.at
        AND ST_DWithin(st.location, p.location, st.radius_m + :slack)
    WHERE s.n >= :share * (SELECT count(*) FROM vehicle)
    GROUP BY st.id, s.at, st.created_at
    ORDER BY s.at
    """
)


@dataclass(frozen=True, slots=True)
class LotHours:
    by_hour: list[float | None]  # số xe đỗ trung bình, giờ FIRST_HOUR..LAST_HOUR
    empty_share: float  # phần thời gian không còn xe nào
    full_share: float  # phần thời gian số xe đỗ từ sức chứa trở lên


def _slots(p: Period, now: datetime) -> list[datetime]:
    step = 15 if p.days <= 7 else 30 if p.days <= 14 else 60
    out = []
    for i in range(p.days):
        at = datetime.combine(p.start + timedelta(days=i), time(FIRST_HOUR), TZ)
        end = at + timedelta(hours=LAST_HOUR - FIRST_HOUR + 1)
        while at < end and at <= now:
            out.append(at)
            at += timedelta(minutes=step)
    return out


async def lot_hours(
    session: AsyncSession, p: Period, capacity: dict[str, int], now: datetime
) -> dict[str, LotHours]:
    slots = _slots(p, now)
    if not slots:
        return {}
    rows = (
        await session.execute(_SQL, {"slots": slots, "slack": SLACK_M, "share": MIN_FLEET_SEEN})
    ).all()
    seen: dict[str, list[tuple[int, int]]] = {}
    for sid, at, n, created_at in rows:
        if n == 0 and created_at > slots[0] and str(sid) not in seen:
            continue
        seen.setdefault(str(sid), []).append((at.astimezone(TZ).hour, n))
    out: dict[str, LotHours] = {}
    for sid, points in seen.items():
        cap = capacity.get(sid)
        if cap is None:
            continue
        hours = []
        for h in range(FIRST_HOUR, LAST_HOUR + 1):
            xs = [n for hh, n in points if hh == h]
            hours.append(round(sum(xs) / len(xs), 1) if xs else None)
        out[sid] = LotHours(
            hours,
            round(sum(n == 0 for _, n in points) / len(points), 4),
            round(sum(n >= cap for _, n in points) / len(points), 4) if cap else 0.0,
        )
    return out
