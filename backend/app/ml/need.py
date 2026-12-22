"""Số xe một bãi cần có sẵn đầu mỗi khung 3 giờ (22/12/2026), tính từ lượt thuê dự báo (FR-43).

Lượt thuê dự báo không phải số xe cần: trong cùng khung, người khác trả xe về bãi và xe đó lại
thuê được. Số xe cần là đỉnh của (lượt đi − lượt về) cộng dồn trong khung. Với mỗi bãi, khung và
loại ngày (thường, cuối tuần), lấy phân vị 80% của đỉnh này trên lịch sử, rồi nhân theo dự báo của
ngày cần xem so với lượt đi trung bình. Không vượt số lượt dự báo làm tròn lên.

Thử lại trên 14 ngày cuối của lịch sử (học trên các ngày trước đó): đủ xe ở 88% số khung ngày thường
với 86 xe, so với 98% và 131 xe khi đếm thẳng số lượt thuê.
"""

import math
import uuid
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

VN = ZoneInfo("Asia/Ho_Chi_Minh")
SLOT_HOURS = 3
QUANTILE = 0.8

_SQL = text(
    """
    WITH ev AS (
        SELECT start_station_id AS station, started_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS t, 1 AS d
        FROM hist_trip
        UNION ALL
        SELECT end_station_id, ended_at AT TIME ZONE 'Asia/Ho_Chi_Minh', -1 FROM hist_trip
    ), run AS (
        SELECT station, t::date AS day, floor(extract(hour FROM t) / 3)::int * 3 AS slot, d,
               sum(d) OVER (
                   PARTITION BY station, t::date, floor(extract(hour FROM t) / 3)
                   ORDER BY t, d ROWS UNBOUNDED PRECEDING
               ) AS net
        FROM ev
    )
    SELECT station, day, slot, greatest(max(net), 0)::int AS peak,
           count(*) FILTER (WHERE d = 1)::int AS departures
    FROM run GROUP BY station, day, slot
    """
)


@dataclass(frozen=True, slots=True)
class SlotNeed:
    peak: int  # phân vị 80% của đỉnh (đi − về) trong khung
    departures: float  # lượt đi trung bình của khung


NeedTable = dict[tuple[uuid.UUID, int, bool], SlotNeed]


def _quantile(values: list[int], q: float) -> int:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, math.ceil(q * len(ordered)) - 1)]


async def need_table(session: AsyncSession) -> NeedTable:
    rows = (await session.execute(_SQL)).all()
    days = {day for _, day, _, _, _ in rows}
    peaks: dict[tuple[uuid.UUID, int, bool], list[tuple[int, int]]] = defaultdict(list)
    for station, day, slot, peak, dep in rows:
        peaks[(station, int(slot), day.weekday() >= 5)].append((peak, dep))
    out: NeedTable = {}
    for key, seen in peaks.items():
        # Ngày không có lượt đi, về nào ở bãi trong khung vẫn là một ngày: đỉnh 0.
        n = sum(1 for d in days if (d.weekday() >= 5) == key[2])
        padded = [p for p, _ in seen] + [0] * max(0, n - len(seen))
        out[key] = SlotNeed(_quantile(padded, QUANTILE), sum(d for _, d in seen) / len(padded))
    return out


def vehicles_needed(
    table: NeedTable, station: uuid.UUID, slot_start: datetime, predicted: float
) -> int:
    """Số xe cần có sẵn đầu khung. Bãi hay khung chưa có lịch sử: bằng lượt dự báo làm tròn lên."""
    if predicted <= 0:
        return 0
    gross = math.ceil(predicted - 1e-9)
    local = slot_start.astimezone(VN)
    known = table.get((station, local.hour // SLOT_HOURS * SLOT_HOURS, local.weekday() >= 5))
    if known is None or known.departures <= 0:
        return gross
    net = math.ceil(known.peak * predicted / known.departures - 1e-9)
    # Có ít nhất nửa lượt dự báo thì vẫn cần một xe đứng sẵn cho người đến đầu tiên.
    return min(gross, max(net, 1 if predicted >= 0.5 else 0))
