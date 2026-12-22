"""Doanh thu (FR-36, FR-37; AD-13): định nghĩa duy nhất của hệ thống.

Doanh thu của một kỳ = tổng `fare` của Chuyến kết thúc trong kỳ − tổng tiền hoàn ghi nhận trong
kỳ (Giao dịch ví `refund`, `manual_refund`). Nợ cước chưa trả vẫn tính là doanh thu. Ngày tính
theo giờ Việt Nam. Tiền hoàn gắn Loại xe qua Chuyến; tiền hoàn không gắn Chuyến chỉ vào tổng
khi không lọc Loại xe. Chuyến và Ví của khách mô phỏng (`npc_marks`) không tính.

Kỳ trước đủ dữ liệu khi có Chuyến kết thúc ở ít nhất 80% số ngày; thiếu thì màn không so.
Lý do hoàn tiền nhiều nhất: loại khiếu nại được chấp nhận có hoàn tiền, xét trong kỳ.

`reports` chỉ đọc bảng của mô-đun khác (spine AD-2), không ghi gì.
"""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import Date, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import ComplaintStatus, VehicleStatus, VehicleType, WalletTxnKind
from app.core.errors import AppError
from app.modules.accounts.models import UserAccount
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol.npc_marks import is_npc_id
from app.modules.trips.models import Trip
from app.modules.wallet.models import Complaint, WalletTxn

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
MAX_DAYS = 366
COVERAGE_SHARE = 0.8
REFUND_KINDS = (WalletTxnKind.REFUND.value, WalletTxnKind.MANUAL_REFUND.value)
# K1: Xe dùng được là Xe không pin yếu, không bảo trì, không mất kết nối.
UNUSABLE = (
    VehicleStatus.LOW_BATTERY.value,
    VehicleStatus.MAINTENANCE.value,
    VehicleStatus.OFFLINE.value,
)


@dataclass(frozen=True, slots=True)
class Period:
    start: date
    end: date  # tính cả ngày cuối

    @property
    def days(self) -> int:
        return (self.end - self.start).days + 1

    def bounds(self) -> tuple[datetime, datetime]:
        lo = datetime.combine(self.start, time(), TZ).astimezone(UTC)
        hi = datetime.combine(self.end + timedelta(days=1), time(), TZ).astimezone(UTC)
        return lo, hi

    def previous(self) -> "Period":
        return Period(self.start - timedelta(days=self.days), self.start - timedelta(days=1))


def period(start: date, end: date) -> Period:
    if end < start:
        raise AppError("BAD_PERIOD", "end is before start", status_code=422)
    p = Period(start, end)
    if p.days > MAX_DAYS:
        raise AppError("BAD_PERIOD", f"period longer than {MAX_DAYS} days", status_code=422)
    return p


@dataclass(slots=True)
class Bucket:
    trips: int = 0
    fares: int = 0
    refunds: int = 0
    unlock: int = 0
    minutes: int = 0

    @property
    def revenue(self) -> int:
        return self.fares - self.refunds


@dataclass(frozen=True, slots=True)
class TypeLine:
    vehicle_type: str
    trips: int
    fares: int
    refunds: int
    revenue: int
    usable_vehicles: int
    per_vehicle_day: int  # K11: doanh thu sau hoàn ÷ xe dùng được ÷ ngày
    prev_trips: int = 0
    prev_fares: int = 0
    prev_refunds: int = 0
    # Cước chia theo ba khoản của Bảng giá; cộng lại bằng `fares`.
    unlock_fares: int = 0
    minute_fares: int = 0
    distance_fares: int = 0


@dataclass(frozen=True, slots=True)
class DayLine:
    day: date
    by_type: dict[str, int]  # doanh thu sau hoàn theo Loại xe
    total: int
    previous_total: int  # cùng vị trí ngày trong kỳ trước


@dataclass(frozen=True, slots=True)
class Revenue:
    period: Period
    vehicle_type: VehicleType | None
    fares: int
    refunds: int
    total: int
    previous_total: int
    refund_rate: float  # tiền hoàn ÷ tổng Cước; 0 khi không có Cước
    pending_complaints: int
    renters: int = 0  # người có Chuyến kết thúc trong kỳ
    prev_renters: int = 0
    prev_days_with_trips: int = 0
    prev_comparable: bool = False
    oldest_pending_at: datetime | None = None
    refunded_complaints: int = 0
    top_refund_category: str | None = None
    top_refund_count: int = 0
    days: list[DayLine] = field(default_factory=list)
    by_type: list[TypeLine] = field(default_factory=list)


def _local_day(col):  # noqa: ANN001, ANN202 - biểu thức SQL
    return cast(func.timezone(TZ.key, col), Date)


async def _buckets(
    session: AsyncSession, p: Period, vehicle_type: VehicleType | None
) -> dict[tuple[date, str | None], Bucket]:
    lo, hi = p.bounds()
    out: dict[tuple[date, str | None], Bucket] = defaultdict(Bucket)

    day = _local_day(Trip.ended_at)
    stmt = (
        select(
            day,
            Vehicle.vehicle_type,
            func.count(),
            func.coalesce(func.sum(Trip.fare), 0),
            func.coalesce(func.sum(Tariff.unlock_fee), 0),
            func.coalesce(func.sum(Tariff.per_minute * Trip.billed_minutes), 0),
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(Tariff, Tariff.id == Trip.tariff_id)
        .where(
            Trip.ended_at >= lo,
            Trip.ended_at < hi,
            Trip.fare.is_not(None),
            ~is_npc_id(Trip.renter_id),
        )
        .group_by(day, Vehicle.vehicle_type)
    )
    if vehicle_type is not None:
        stmt = stmt.where(Vehicle.vehicle_type == vehicle_type.value)
    for d, vt, n, fares, unlock, minutes in (await session.execute(stmt)).all():
        b = out[(d, vt)]
        b.trips += int(n)
        b.fares += int(fares)
        b.unlock += int(unlock)
        b.minutes += int(minutes)

    rday = _local_day(WalletTxn.created_at)
    rstmt = (
        select(rday, Vehicle.vehicle_type, func.sum(WalletTxn.amount))
        .outerjoin(Trip, Trip.id == WalletTxn.trip_id)
        .outerjoin(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(
            WalletTxn.kind.in_(REFUND_KINDS),
            WalletTxn.created_at >= lo,
            WalletTxn.created_at < hi,
            ~is_npc_id(WalletTxn.user_id),
        )
        .group_by(rday, Vehicle.vehicle_type)
    )
    if vehicle_type is not None:
        rstmt = rstmt.where(Vehicle.vehicle_type == vehicle_type.value)
    for d, vt, amount in (await session.execute(rstmt)).all():
        out[(d, vt)].refunds += int(amount)
    return out


def _split(b: Bucket) -> tuple[int, int, int]:
    """(mở khóa, phút, km). Cước bằng tổng ba khoản; cước thấp hơn thì cắt ở `fares`."""
    unlock = min(b.unlock, b.fares)
    minutes = min(b.minutes, b.fares - unlock)
    return unlock, minutes, b.fares - unlock - minutes


async def _renters(session: AsyncSession, p: Period, vehicle_type: VehicleType | None) -> int:
    lo, hi = p.bounds()
    stmt = select(func.count(Trip.renter_id.distinct())).where(
        Trip.ended_at >= lo,
        Trip.ended_at < hi,
        Trip.fare.is_not(None),
        ~is_npc_id(Trip.renter_id),
    )
    if vehicle_type is not None:
        stmt = stmt.join(Vehicle, Vehicle.id == Trip.vehicle_id).where(
            Vehicle.vehicle_type == vehicle_type.value
        )
    return int(await session.scalar(stmt) or 0)


async def usable_vehicles(session: AsyncSession) -> dict[str, int]:
    """Số Xe dùng được theo Loại xe lúc gọi (K1). Lịch sử trạng thái chưa lưu theo ngày."""
    rows = await session.execute(
        select(Vehicle.vehicle_type, func.count())
        .where(Vehicle.status.not_in(UNUSABLE))
        .group_by(Vehicle.vehicle_type)
    )
    return {vt: int(n) for vt, n in rows.all()}


async def revenue(
    session: AsyncSession, p: Period, vehicle_type: VehicleType | None = None
) -> Revenue:
    cur = await _buckets(session, p, vehicle_type)
    prev_p = p.previous()
    prev = await _buckets(session, prev_p, vehicle_type)
    usable = await usable_vehicles(session)

    types = [vehicle_type.value] if vehicle_type else [t.value for t in VehicleType]
    days: list[DayLine] = []
    for i in range(p.days):
        d = p.start + timedelta(days=i)
        pd = prev_p.start + timedelta(days=i)
        by_type = {t: cur[(d, t)].revenue for t in types if (d, t) in cur}
        total = sum(b.revenue for (k, _), b in cur.items() if k == d)
        prev_total = sum(b.revenue for (k, _), b in prev.items() if k == pd)
        days.append(DayLine(d, by_type, total, prev_total))

    lines: list[TypeLine] = []
    for t in types:
        agg, old = Bucket(), Bucket()
        for src, dst in ((cur, agg), (prev, old)):
            for (_, vt), b in src.items():
                if vt == t:
                    dst.trips += b.trips
                    dst.fares += b.fares
                    dst.refunds += b.refunds
                    dst.unlock += b.unlock
                    dst.minutes += b.minutes
        n = usable.get(t, 0)
        per = round(agg.revenue / n / p.days) if n else 0
        lines.append(
            TypeLine(
                t,
                agg.trips,
                agg.fares,
                agg.refunds,
                agg.revenue,
                n,
                per,
                old.trips,
                old.fares,
                old.refunds,
                *_split(agg),
            )
        )
    prev_days = len({d for (d, _), b in prev.items() if b.trips > 0})

    fares = sum(b.fares for b in cur.values())
    refunds = sum(b.refunds for b in cur.values())
    pending, oldest = (
        await session.execute(
            select(func.count(), func.min(Complaint.created_at)).where(
                Complaint.status == ComplaintStatus.PENDING.value
            )
        )
    ).one()
    lo, hi = p.bounds()
    reasons = (
        await session.execute(
            select(Complaint.category, func.count())
            .where(
                Complaint.status == ComplaintStatus.ACCEPTED.value,
                Complaint.refund_amount > 0,
                Complaint.decided_at >= lo,
                Complaint.decided_at < hi,
            )
            .group_by(Complaint.category)
            .order_by(func.count().desc(), Complaint.category)
        )
    ).all()
    return Revenue(
        period=p,
        vehicle_type=vehicle_type,
        fares=fares,
        refunds=refunds,
        total=fares - refunds,
        previous_total=sum(b.revenue for b in prev.values()),
        refund_rate=round(refunds / fares, 4) if fares else 0.0,
        pending_complaints=int(pending or 0),
        renters=await _renters(session, p, vehicle_type),
        prev_renters=await _renters(session, prev_p, vehicle_type),
        prev_days_with_trips=prev_days,
        prev_comparable=prev_days >= COVERAGE_SHARE * p.days,
        oldest_pending_at=oldest,
        refunded_complaints=sum(int(n) for _, n in reasons),
        top_refund_category=reasons[0][0] if reasons else None,
        top_refund_count=int(reasons[0][1]) if reasons else 0,
        days=days,
        by_type=lines,
    )


@dataclass(frozen=True, slots=True)
class TripRow:
    trip_id: str
    vehicle_code: str
    vehicle_type: str
    renter_email: str
    started_at: datetime
    ended_at: datetime
    billed_minutes: int
    billed_m: int
    by_route: bool
    fare: int
    refunded: int


async def trip_rows(
    session: AsyncSession, p: Period, vehicle_type: VehicleType | None = None
) -> list[TripRow]:
    """Mỗi Chuyến kết thúc trong kỳ một dòng, cho tệp Excel (FR-37)."""
    lo, hi = p.bounds()
    refunded = (
        select(func.coalesce(func.sum(WalletTxn.amount), 0))
        .where(WalletTxn.trip_id == Trip.id, WalletTxn.kind.in_(REFUND_KINDS))
        .scalar_subquery()
    )
    stmt = (
        select(
            Trip.id,
            Vehicle.code,
            Vehicle.vehicle_type,
            UserAccount.email,
            Trip.started_at,
            Trip.ended_at,
            Trip.billed_minutes,
            Trip.billed_m,
            Trip.billed_by_route,
            Trip.fare,
            refunded,
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(UserAccount, UserAccount.id == Trip.renter_id)
        .where(
            Trip.ended_at >= lo,
            Trip.ended_at < hi,
            Trip.fare.is_not(None),
            ~is_npc_id(Trip.renter_id),
        )
        .order_by(Trip.ended_at)
    )
    if vehicle_type is not None:
        stmt = stmt.where(Vehicle.vehicle_type == vehicle_type.value)
    return [
        TripRow(
            str(r[0]), r[1], r[2], r[3], r[4], r[5], r[6] or 0, r[7] or 0, r[8], r[9], int(r[10])
        )
        for r in (await session.execute(stmt)).all()
    ]
