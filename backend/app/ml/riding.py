"""So cách lái của một Người thuê với mức thường (FR-52; mô hình ở `app.ml.models.riding`).

Mô hình cho biết một Chuyến cùng quãng đường, thời lượng, Loại xe thường có mấy lần phanh gấp, tăng
tốc gấp, quá tốc độ. Cộng mức thường đó qua mọi Chuyến 30 ngày của một người rồi đặt cạnh số lần
thật. Đọc bảng Chuyến và Sự kiện lái thật, tính ngay lúc hỏi, không lưu kết quả vào đâu; chỉ để
tham khảo, không đổi Điểm lái, không tự khóa ai.

Module này không nạp pandas, scikit-learn.
"""

import math
import uuid
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.ml.runs import ModelRun

KINDS = ("hard_brake", "hard_accel", "overspeed")
TERMS = ("log_km", "log_min", "e_bike", "bike")
WINDOW_DAYS = 30
MIN_TRIPS = 5
# Chỉ gọi là "nhiều hơn" khi vừa gấp từ 1,5 lần vừa khó là ngẫu nhiên (Poisson, 2,5%).
FLAG_RATIO = 1.5
FLAG_P = 0.025
Coef = Mapping[str, Mapping[str, float]]


def terms(distance_m: float, minutes: float, vehicle_type: str) -> tuple[float, ...]:
    """Bốn số hạng của mô hình, đúng thứ tự `TERMS`. Thang log: đi gấp đôi thì mức thường nhân
    một hệ số cố định, nên Chuyến dài hơn mọi Chuyến đã học vẫn ra số hợp lẽ."""
    return (
        math.log(max(distance_m / 1000, 0.05)),
        math.log(max(minutes, 1.0)),
        float(vehicle_type == "e_bike"),
        float(vehicle_type == "bike"),
    )


def usual(coef: Mapping[str, float], x: tuple[float, ...]) -> float:
    return math.exp(coef["intercept"] + sum(coef[k] * v for k, v in zip(TERMS, x, strict=True)))


def chance_at_least(n: int, mean: float) -> float:
    """P(X ≥ n) với X ~ Poisson(mean)."""
    if n <= 0:
        return 1.0
    term = total = math.exp(-mean)
    for i in range(1, n):
        term *= mean / i
        total += term
    return max(0.0, 1.0 - total)


@dataclass(frozen=True, slots=True)
class KindCompare:
    kind: str
    count: int
    usual: float

    @property
    def ratio(self) -> float:
        # Cộng 1 cả hai vế: ít số liệu thì tỉ số kéo về 1.
        return (self.count + 1) / (self.usual + 1)

    @property
    def high(self) -> bool:
        return self.ratio >= FLAG_RATIO and chance_at_least(self.count, self.usual) < FLAG_P


@dataclass(frozen=True, slots=True)
class RidingCompare:
    trips: int
    kinds: tuple[KindCompare, ...]

    @property
    def enough(self) -> bool:
        return self.trips >= MIN_TRIPS

    @property
    def worst(self) -> KindCompare | None:
        """Loại vượt mức thường nhiều nhất, để nói trước; không loại nào vượt thì None."""
        high = [k for k in self.kinds if k.high] if self.enough else []
        return max(high, key=lambda k: k.ratio, default=None)

    @property
    def ratio(self) -> float:
        return sum(k.ratio for k in self.kinds) / len(self.kinds)

    @property
    def rough(self) -> bool:
        """Lái mạnh tay: có loại vượt hẳn mức thường và tính cả ba loại vẫn gấp từ 1,5 lần."""
        return self.enough and self.ratio >= FLAG_RATIO and any(k.high for k in self.kinds)


async def latest_coef(session: AsyncSession) -> Coef | None:
    """Hệ số của lần học thành công mới nhất; chưa học lần nào thì None (màn hình bỏ phần so)."""
    return await session.scalar(
        select(ModelRun.params["coef"])
        .where(
            ModelRun.model == "riding",
            ModelRun.status == "succeeded",
            # Dòng của script đánh giá không có hệ số: không được che lần học thật.
            ModelRun.kind != "eval",
        )
        .order_by(ModelRun.started_at.desc())
        .limit(1)
    )


_TRIPS = """
SELECT t.renter_id, t.actual_m, extract(epoch FROM t.ended_at - t.started_at) / 60 AS minutes,
       v.vehicle_type,
       count(e.id) FILTER (WHERE e.kind = 'hard_brake') AS hard_brake,
       count(e.id) FILTER (WHERE e.kind = 'hard_accel') AS hard_accel,
       count(e.id) FILTER (WHERE e.kind = 'overspeed') AS overspeed
FROM trip t
JOIN vehicle v ON v.id = t.vehicle_id
LEFT JOIN driving_event e ON e.trip_id = t.id
WHERE t.ended_at IS NOT NULL AND t.started_at > :since
  AND (CAST(:renter AS uuid) IS NULL OR t.renter_id = :renter)
GROUP BY t.id, v.vehicle_type
"""


async def compare(
    session: AsyncSession, renter_id: uuid.UUID | None = None
) -> dict[uuid.UUID, RidingCompare]:
    """So sánh của một Người thuê, hoặc của mọi người có Chuyến trong 30 ngày qua."""
    coef = await latest_coef(session)
    if not coef:
        return {}
    since = clock.now() - timedelta(days=WINDOW_DAYS)
    rows = await session.execute(text(_TRIPS), {"since": since, "renter": renter_id})
    seen: dict[uuid.UUID, list[float]] = {}
    for rid, metres, minutes, vehicle_type, *counts in rows.all():
        # [số Chuyến, số lần từng loại, mức thường từng loại]
        acc = seen.setdefault(rid, [0.0] * (1 + 2 * len(KINDS)))
        acc[0] += 1
        x = terms(float(metres), float(minutes), vehicle_type)
        for i, kind in enumerate(KINDS):
            acc[1 + i] += counts[i]
            acc[1 + len(KINDS) + i] += usual(coef[kind], x)
    return {
        rid: RidingCompare(
            trips=int(acc[0]),
            kinds=tuple(
                KindCompare(k, int(acc[1 + i]), acc[1 + len(KINDS) + i])
                for i, k in enumerate(KINDS)
            ),
        )
        for rid, acc in seen.items()
    }
