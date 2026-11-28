"""Một hàm Cước duy nhất cho ước tính, tạm tính và cước chốt (AD-13, FR-35).

Cước = phí mở khóa + đơn giá/phút × số phút làm tròn lên
     + làm tròn tới đồng (nửa lên) của đơn giá/km × số mét ÷ 1000.
Không làm tròn tổng (khớp "20.550đ" ở UX Flow 3). Mọi số là int đồng.
"""

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import RenterKind, VehicleType
from app.core.errors import AppError
from app.modules.catalog.models import Tariff


@dataclass(frozen=True, slots=True)
class TariffRates:
    unlock_fee: int
    per_minute: int
    per_km: int


@dataclass(frozen=True, slots=True)
class Fare:
    """Cước kèm các khoản thành phần, để giao diện hiện dòng cách tính bằng tiền."""

    unlock_fee: int
    minutes: int
    minute_fee: int
    billed_m: int
    distance_fee: int
    total: int


def billed_minutes(seconds: int) -> int:
    """Số phút tính cước: làm tròn lên (61 giây là 2 phút, 0 giây là 0 phút)."""
    if isinstance(seconds, bool) or not isinstance(seconds, int):
        raise TypeError(f"Thời lượng phải là số nguyên giây: {seconds!r}")
    if seconds < 0:
        raise ValueError(f"Thời lượng âm: {seconds}")
    return -(-seconds // 60)


def distance_fee(per_km: int, billed_m: int) -> int:
    """Đơn giá/km × mét ÷ 1000, làm tròn tới đồng, nửa lên (số học nguyên, không float)."""
    if isinstance(billed_m, bool) or not isinstance(billed_m, int):
        raise TypeError(f"Quãng đường phải là số nguyên mét: {billed_m!r}")
    if billed_m < 0:
        raise ValueError(f"Quãng đường âm: {billed_m}")
    return (per_km * billed_m + 500) // 1000


def compute_fare(tariff: TariffRates | Tariff, seconds: int, billed_m: int) -> Fare:
    minutes = billed_minutes(seconds)
    minute_fee = tariff.per_minute * minutes
    dist = distance_fee(tariff.per_km, billed_m)
    return Fare(
        unlock_fee=tariff.unlock_fee,
        minutes=minutes,
        minute_fee=minute_fee,
        billed_m=billed_m,
        distance_fee=dist,
        total=tariff.unlock_fee + minute_fee + dist,
    )


async def select_tariff(
    session: AsyncSession, renter_kind: RenterKind, vehicle_type: VehicleType, at: datetime
) -> Tariff:
    """Dòng Bảng giá có `effective_from` gần nhất không sau `at`."""
    row = (
        await session.execute(
            select(Tariff)
            .where(
                Tariff.renter_kind == renter_kind.value,
                Tariff.vehicle_type == vehicle_type.value,
                Tariff.effective_from <= at,
            )
            .order_by(Tariff.effective_from.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    if row is None:
        raise AppError(
            "TARIFF_NOT_FOUND",
            "no tariff in effect",
            status_code=404,
            details={"renter_kind": renter_kind.value, "vehicle_type": vehicle_type.value},
        )
    return row


async def current_tariffs(session: AsyncSession, at: datetime) -> list[Tariff]:
    """Bảng giá đang hiệu lực cho mọi cặp (loại Người thuê, Loại xe)."""
    rows = (
        await session.execute(
            select(Tariff)
            .where(Tariff.effective_from <= at)
            .distinct(Tariff.renter_kind, Tariff.vehicle_type)
            .order_by(Tariff.renter_kind, Tariff.vehicle_type, Tariff.effective_from.desc())
        )
    ).scalars()
    return list(rows)
