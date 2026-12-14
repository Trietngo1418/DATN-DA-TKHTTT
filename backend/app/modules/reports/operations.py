"""Báo cáo vận hành (FR-36 phần vận hành; EXPERIENCE.md K1, K8, K9): không có doanh thu.

Định nghĩa:
- Chuyến của kỳ: Chuyến bắt đầu trong kỳ (giờ Việt Nam). Lọc Cơ sở theo Bãi nhà của Xe.
- Chuyến theo giờ: trung bình mỗi ngày của kỳ, theo giờ bắt đầu; kèm chuỗi cùng các thứ của
  tuần trước (kỳ lùi 7 ngày).
- Giờ cao điểm: các giờ có số Chuyến từ 80% giờ cao nhất trở lên [giả định].
- K8: Chuyến ÷ Xe dùng được ÷ ngày, theo Loại xe.
- K9: phút có Chuyến ÷ phút Xe không bảo trì, không mất kết nối (theo lịch sử trạng thái).
- K1 lúc cao điểm: Xe dùng được ÷ tổng Xe tại giữa giờ cao điểm đầu tiên của ngày cuối kỳ.
- Công suất Bãi: Xe đang đỗ (không trong Chuyến) ÷ sức chứa, lúc xem.
- K10: trung vị phút từ lúc mở tới lúc nhận việc và tới lúc xong, theo loại việc, trên việc mở
  trong kỳ; kèm hạn của bảng K3. Báo hỏng chưa đặt mức tính theo hạn mức nhẹ như hàng việc. Cờ
  vi phạm không có bước nhận: mở lúc Chuyến kết thúc, xong lúc xét.
"""

from dataclasses import dataclass
from datetime import datetime, time, timedelta

from sqlalchemy import and_, case, func, literal, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import AlertKind, CampusCode, VehicleStatus, VehicleType, ViolationStatus
from app.modules.catalog.models import Campus, Station
from app.modules.fleet.models import Alert, Vehicle, VehicleStatusHistory
from app.modules.maintenance.models import DamageReport
from app.modules.reports.monitor import (
    ALERT_DEADLINES,
    DAMAGE_DEADLINES,
    DEFAULT_ALERT,
    URGENT,
    VIOLATION_DEADLINE,
)
from app.modules.reports.revenue import TZ, UNUSABLE, Period
from app.modules.trips.models import Trip

PEAK_SHARE = 0.8
DOWN = (VehicleStatus.MAINTENANCE.value, VehicleStatus.OFFLINE.value)


@dataclass(frozen=True, slots=True)
class Filters:
    campus: CampusCode | None = None
    vehicle_type: VehicleType | None = None

    def apply(self, stmt):  # noqa: ANN001, ANN201 - câu select có join Vehicle
        if self.vehicle_type is not None:
            stmt = stmt.where(Vehicle.vehicle_type == self.vehicle_type.value)
        if self.campus is not None:
            stmt = stmt.where(
                Vehicle.station_id.in_(
                    select(Station.id)
                    .join(Campus, Campus.id == Station.campus_id)
                    .where(Campus.code == self.campus.value)
                )
            )
        return stmt


@dataclass(frozen=True, slots=True)
class TypeOps:
    vehicle_type: str
    trips: int
    vehicles: int
    usable_vehicles: int
    trips_per_vehicle_day: float  # K8
    trip_minutes: int
    available_minutes: int
    utilization: float  # K9


@dataclass(frozen=True, slots=True)
class StationLoad:
    station_id: str
    name: str
    campus: str
    parked: int
    available: int
    capacity: int
    load: float


@dataclass(frozen=True, slots=True)
class Handling:
    """K10 của một loại việc."""

    kind: str  # alert | damage | violation
    subtype: str  # moving_without_trip | out_of_zone | other | major | minor | pending
    opened: int
    claimed: int
    closed: int
    median_claim_minutes: float | None
    median_close_minutes: float | None
    claim_deadline_minutes: int | None
    close_deadline_minutes: int | None


@dataclass(frozen=True, slots=True)
class Operations:
    period: Period
    filters: Filters
    trips: int
    by_hour: list[float]  # 24 giá trị, trung bình mỗi ngày
    by_hour_last_week: list[float]
    peak_hours: list[int]
    usable_at_peak: int | None  # K1 lúc cao điểm
    vehicles_at_peak: int | None
    by_type: list[TypeOps]
    stations: list[StationLoad]
    handling: list[Handling]


async def _hourly(session: AsyncSession, p: Period, f: Filters) -> list[float]:
    lo, hi = p.bounds()
    hour = func.extract("hour", func.timezone(TZ.key, Trip.started_at))
    stmt = f.apply(
        select(hour, func.count())
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(Trip.started_at >= lo, Trip.started_at < hi)
        .group_by(hour)
    )
    out = [0.0] * 24
    for h, n in (await session.execute(stmt)).all():
        out[int(h)] = round(int(n) / p.days, 2)
    return out


def peak_hours(by_hour: list[float]) -> list[int]:
    top = max(by_hour, default=0)
    if top <= 0:
        return []
    return [h for h, n in enumerate(by_hour) if n >= top * PEAK_SHARE]


async def _trip_minutes(session: AsyncSession, p: Period, f: Filters) -> dict[str, tuple[int, int]]:
    """(số Chuyến bắt đầu trong kỳ, phút Chuyến nằm trong kỳ) theo Loại xe."""
    lo, hi = p.bounds()
    end = func.coalesce(Trip.ended_at, literal(hi))
    overlap = func.extract(
        "epoch", func.least(end, literal(hi)) - func.greatest(Trip.started_at, literal(lo))
    )
    started = case((and_(Trip.started_at >= lo, Trip.started_at < hi), 1), else_=0)
    stmt = f.apply(
        select(Vehicle.vehicle_type, func.sum(started), func.coalesce(func.sum(overlap), 0))
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(Trip.started_at < hi, or_(Trip.ended_at.is_(None), Trip.ended_at > lo))
        .group_by(Vehicle.vehicle_type)
    )
    return {
        vt: (int(n or 0), round(float(sec) / 60))
        for vt, n, sec in (await session.execute(stmt)).all()
    }


async def _down_minutes(session: AsyncSession, p: Period, f: Filters) -> dict[str, int]:
    """Phút Xe ở trạng thái bảo trì hoặc mất kết nối trong kỳ, theo lịch sử trạng thái."""
    lo, hi = p.bounds()
    h = select(
        VehicleStatusHistory.vehicle_id,
        VehicleStatusHistory.status,
        VehicleStatusHistory.changed_at,
        func.lead(VehicleStatusHistory.changed_at)
        .over(
            partition_by=VehicleStatusHistory.vehicle_id, order_by=VehicleStatusHistory.changed_at
        )
        .label("until"),
    ).subquery()
    until = func.coalesce(h.c.until, literal(hi))
    sec = func.extract(
        "epoch", func.least(until, literal(hi)) - func.greatest(h.c.changed_at, literal(lo))
    )
    stmt = f.apply(
        select(Vehicle.vehicle_type, func.coalesce(func.sum(sec), 0))
        .select_from(h)
        .join(Vehicle, Vehicle.id == h.c.vehicle_id)
        .where(h.c.status.in_(DOWN), h.c.changed_at < hi, until > lo)
        .group_by(Vehicle.vehicle_type)
    )
    return {vt: round(float(s) / 60) for vt, s in (await session.execute(stmt)).all()}


async def _fleet(session: AsyncSession, f: Filters) -> dict[str, tuple[int, int]]:
    """(tổng Xe, Xe dùng được lúc xem) theo Loại xe."""
    usable = case((Vehicle.status.not_in(UNUSABLE), 1), else_=0)
    stmt = f.apply(
        select(Vehicle.vehicle_type, func.count(), func.sum(usable)).group_by(Vehicle.vehicle_type)
    )
    return {vt: (int(n), int(u or 0)) for vt, n, u in (await session.execute(stmt)).all()}


async def usable_at(session: AsyncSession, at: datetime, f: Filters) -> tuple[int, int]:
    """K1 tại một thời điểm: trạng thái mỗi Xe là dòng lịch sử gần nhất ≤ `at`.

    Xe chưa có dòng lịch sử nào trước `at` coi như dùng được.
    """
    last = (
        select(VehicleStatusHistory.status)
        .where(VehicleStatusHistory.vehicle_id == Vehicle.id, VehicleStatusHistory.changed_at <= at)
        .order_by(VehicleStatusHistory.changed_at.desc())
        .limit(1)
        .scalar_subquery()
    )
    ok = case((func.coalesce(last, text("'available'")).not_in(UNUSABLE), 1), else_=0)
    row = (
        await session.execute(f.apply(select(func.count(), func.sum(ok)).select_from(Vehicle)))
    ).one()
    return int(row[1] or 0), int(row[0])


async def _stations(session: AsyncSession, f: Filters) -> list[StationLoad]:
    parked = case((Vehicle.status != VehicleStatus.IN_TRIP.value, 1), else_=0)
    ready = case((Vehicle.status == VehicleStatus.AVAILABLE.value, 1), else_=0)
    join_on = Vehicle.station_id == Station.id
    if f.vehicle_type is not None:
        join_on = and_(join_on, Vehicle.vehicle_type == f.vehicle_type.value)
    stmt = (
        select(
            Station.id,
            Station.name,
            Campus.code,
            Station.capacity,
            func.coalesce(func.sum(parked), 0),
            func.coalesce(func.sum(ready), 0),
        )
        .join(Campus, Campus.id == Station.campus_id)
        .outerjoin(Vehicle, join_on)
        .group_by(Station.id, Station.name, Campus.code, Station.capacity)
        .order_by(Campus.code, Station.name)
    )
    if f.campus is not None:
        stmt = stmt.where(Campus.code == f.campus.value)
    return [
        StationLoad(str(i), name, code, int(p), int(a), cap, round(int(p) / cap, 3) if cap else 0.0)
        for i, name, code, cap, p, a in (await session.execute(stmt)).all()
    ]


def _minutes(td: timedelta | None) -> int | None:
    return None if td is None else int(td.total_seconds() // 60)


def _median_minutes(start, end):  # noqa: ANN001, ANN202 - biểu thức cột
    """Trung vị phút end − start; percentile_cont bỏ qua dòng NULL (việc chưa tới bước đó)."""
    return func.percentile_cont(0.5).within_group(func.extract("epoch", end - start) / 60)


async def _handling(session: AsyncSession, p: Period, f: Filters) -> list[Handling]:
    lo, hi = p.bounds()
    rows: dict[tuple[str, str], tuple[int, int, int, float | None, float | None]] = {}

    alert_sub = case((Alert.kind.in_(URGENT), Alert.kind), else_=literal("other"))
    stmt = (
        select(
            alert_sub,
            func.count(),
            func.count(Alert.claimed_at),
            func.count(Alert.resolved_at),
            _median_minutes(Alert.opened_at, Alert.claimed_at),
            _median_minutes(Alert.opened_at, Alert.resolved_at),
        )
        .join(Vehicle, Vehicle.id == Alert.vehicle_id)
        .where(Alert.opened_at >= lo, Alert.opened_at < hi)
        .group_by(alert_sub)
    )
    for sub, *vals in (await session.execute(f.apply(stmt))).all():
        rows[("alert", sub)] = tuple(vals)

    sev = func.coalesce(DamageReport.severity, literal("minor"))
    stmt = (
        select(
            sev,
            func.count(),
            func.count(DamageReport.claimed_at),
            func.count(DamageReport.closed_at),
            _median_minutes(DamageReport.created_at, DamageReport.claimed_at),
            _median_minutes(DamageReport.created_at, DamageReport.closed_at),
        )
        .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
        .where(DamageReport.created_at >= lo, DamageReport.created_at < hi)
        .group_by(sev)
    )
    for sub, *vals in (await session.execute(f.apply(stmt))).all():
        rows[("damage", sub)] = tuple(vals)

    stmt = (
        select(
            func.count(),
            func.count(Trip.reviewed_at),
            _median_minutes(Trip.ended_at, Trip.reviewed_at),
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(
            Trip.violation_status != ViolationStatus.NONE.value,
            Trip.ended_at >= lo,
            Trip.ended_at < hi,
        )
    )
    n, closed, med = (await session.execute(f.apply(stmt))).one()
    rows[("violation", "pending")] = (n, 0, closed, None, med)

    plan = [
        ("alert", k, ALERT_DEADLINES.get(k, DEFAULT_ALERT))
        for k in (AlertKind.MOVING_WITHOUT_TRIP.value, AlertKind.OUT_OF_ZONE.value, "other")
    ]
    plan += [("damage", k, DAMAGE_DEADLINES[k]) for k in ("major", "minor")]
    plan.append(("violation", "pending", (None, VIOLATION_DEADLINE)))
    out: list[Handling] = []
    for kind, sub, (claim_dl, close_dl) in plan:
        opened, claimed, closed, m_claim, m_close = rows.get((kind, sub), (0, 0, 0, None, None))
        out.append(
            Handling(
                kind=kind,
                subtype=sub,
                opened=int(opened),
                claimed=int(claimed),
                closed=int(closed),
                median_claim_minutes=None if m_claim is None else round(float(m_claim), 1),
                median_close_minutes=None if m_close is None else round(float(m_close), 1),
                claim_deadline_minutes=_minutes(claim_dl),
                close_deadline_minutes=_minutes(close_dl),
            )
        )
    return out


async def operations(session: AsyncSession, p: Period, f: Filters) -> Operations:
    by_hour = await _hourly(session, p, f)
    last_week = Period(p.start - timedelta(days=7), p.end - timedelta(days=7))
    by_hour_prev = await _hourly(session, last_week, f)
    peaks = peak_hours(by_hour)
    usable_peak = vehicles_peak = None
    if peaks:
        at = datetime.combine(p.end, time(peaks[0], 30), TZ)
        usable_peak, vehicles_peak = await usable_at(session, at, f)

    trips = await _trip_minutes(session, p, f)
    down = await _down_minutes(session, p, f)
    fleet = await _fleet(session, f)
    period_min = p.days * 24 * 60
    types = [f.vehicle_type.value] if f.vehicle_type else [t.value for t in VehicleType]
    lines: list[TypeOps] = []
    for t in types:
        total, usable = fleet.get(t, (0, 0))
        n, trip_min = trips.get(t, (0, 0))
        avail = max(0, total * period_min - down.get(t, 0))
        lines.append(
            TypeOps(
                vehicle_type=t,
                trips=n,
                vehicles=total,
                usable_vehicles=usable,
                trips_per_vehicle_day=round(n / usable / p.days, 2) if usable else 0.0,
                trip_minutes=trip_min,
                available_minutes=avail,
                utilization=round(trip_min / avail, 4) if avail else 0.0,
            )
        )
    return Operations(
        period=p,
        filters=f,
        trips=sum(line.trips for line in lines),
        by_hour=by_hour,
        by_hour_last_week=by_hour_prev,
        peak_hours=peaks,
        usable_at_peak=usable_peak,
        vehicles_at_peak=vehicles_peak,
        by_type=lines,
        stations=await _stations(session, f),
        handling=await _handling(session, p, f),
    )
