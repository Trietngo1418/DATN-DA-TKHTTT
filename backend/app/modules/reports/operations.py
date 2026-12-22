"""Báo cáo vận hành (FR-36 phần vận hành; EXPERIENCE.md K1, K8, K9): không có doanh thu.

Định nghĩa:
- Chuyến của kỳ: Chuyến bắt đầu trong kỳ (giờ Việt Nam). Lọc Cơ sở theo Bãi nhà của Xe. Không
  tính Chuyến của khách mô phỏng (`npc_marks`), trừ mốc Xe nằm không vì Xe có chạy thật.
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
- Kỳ trước đủ dữ liệu: kỳ ngay trước, cùng độ dài, có Chuyến ở ít nhất 80% số ngày; thiếu thì
  màn không so (tránh "tăng 1.000%" khi bảng mới có vài ngày).
- Tỉ lệ sử dụng lúc cao điểm: phút của Chuyến bắt đầu trong giờ cao điểm ÷ phút Xe của các giờ
  đó (trừ phần bảo trì, mất kết nối chia đều theo giờ) [giả định, gần đúng].
- Lúc đông nhất: mỗi 15 phút đếm Chuyến đang chạy; lấy đỉnh từng ngày rồi lấy trung vị.
- Xe không cho thuê được: Xe đang pin yếu, bảo trì hoặc mất kết nối lúc xem; giờ ngừng trong kỳ
  tính cả pin yếu; kèm Xe ngừng lâu nhất (từ dòng lịch sử trạng thái gần nhất).
- Xe nằm không: Xe sẵn sàng, tính từ mốc muộn nhất trong (Chuyến kết thúc, ra bảo trì, ngày thêm
  Xe); cờ từ 48 giờ [giả định].
- Mở khóa hỏng: lệnh mở chuyến 24 giờ qua; cờ khi hỏng từ 2 lần, hoặc từ 20% khi thử từ 3 lần
  [giả định].
"""

from dataclasses import dataclass
from datetime import datetime, time, timedelta
from statistics import median

from sqlalchemy import and_, case, func, literal, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import (
    AlertKind,
    CampusCode,
    CommandPurpose,
    CommandStatus,
    VehicleStatus,
    VehicleType,
    ViolationStatus,
)
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog.models import Campus, Station
from app.modules.fleet.models import (
    Alert,
    MaintenancePeriod,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)
from app.modules.maintenance.models import DamageReport
from app.modules.reports.lots import LotHours, lot_hours
from app.modules.reports.monitor import (
    ALERT_DEADLINES,
    DAMAGE_DEADLINES,
    DEFAULT_ALERT,
    URGENT,
    VIOLATION_DEADLINE,
)
from app.modules.reports.revenue import TZ, UNUSABLE, Period
from app.modules.simcontrol.npc_marks import is_npc_id
from app.modules.trips.models import Trip

PEAK_SHARE = 0.8
DOWN = (VehicleStatus.MAINTENANCE.value, VehicleStatus.OFFLINE.value)
COVERAGE_SHARE = 0.8
IDLE_HOURS = 48
UNLOCK_FAILS = 2
UNLOCK_FAIL_RATE = 0.2
UNLOCK_MIN_TRIES = 3
FLAG_LIMIT = 3
SLOT = timedelta(minutes=15)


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
    prev_trips: int = 0  # kỳ trước cùng độ dài


@dataclass(frozen=True, slots=True)
class StationLoad:
    station_id: str
    name: str
    campus: str
    parked: int
    available: int
    capacity: int
    load: float
    hours: LotHours | None = None  # xe đỗ theo giờ trong kỳ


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
class VehicleFlag:
    """Một Xe đáng xem: ngừng lâu nhất, nằm không, hoặc mở khóa hỏng."""

    code: str
    vehicle_type: str
    status: str
    station: str | None
    hours: float | None = None  # giờ ngừng hoặc giờ nằm không
    failed: int = 0
    tries: int = 0


@dataclass(frozen=True, slots=True)
class NotRentable:
    count: int
    total: int
    down_hours: float
    longest: VehicleFlag | None


@dataclass(frozen=True, slots=True)
class Busiest:
    median_vehicles: int  # trung vị của đỉnh mỗi ngày
    max_vehicles: int
    hour: int | None  # giờ hay rơi vào đỉnh nhất
    fleet: int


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
    prev_days_with_trips: int
    prev_comparable: bool
    prev_trips: int
    peak_utilization: dict[str, float]
    busiest: Busiest
    not_rentable: NotRentable
    idle: list[VehicleFlag]
    idle_count: int
    unlock_failures: list[VehicleFlag]


async def _hourly(session: AsyncSession, p: Period, f: Filters) -> list[float]:
    lo, hi = p.bounds()
    hour = func.extract("hour", func.timezone(TZ.key, Trip.started_at))
    stmt = f.apply(
        select(hour, func.count())
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(Trip.started_at >= lo, Trip.started_at < hi, ~is_npc_id(Trip.renter_id))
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
        .where(
            Trip.started_at < hi,
            or_(Trip.ended_at.is_(None), Trip.ended_at > lo),
            ~is_npc_id(Trip.renter_id),
        )
        .group_by(Vehicle.vehicle_type)
    )
    return {
        vt: (int(n or 0), round(float(sec) / 60))
        for vt, n, sec in (await session.execute(stmt)).all()
    }


async def _down_minutes(
    session: AsyncSession, p: Period, f: Filters, statuses: tuple[str, ...] = DOWN
) -> dict[str, int]:
    """Phút Xe ở các trạng thái `statuses` trong kỳ, theo lịch sử trạng thái."""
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
        .where(h.c.status.in_(statuses), h.c.changed_at < hi, until > lo)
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


async def _stations(
    session: AsyncSession, p: Period, f: Filters, now: datetime
) -> list[StationLoad]:
    parked = case((Vehicle.status != VehicleStatus.IN_TRIP.value, 1), else_=0)
    ready = case((Vehicle.status == VehicleStatus.AVAILABLE.value, 1), else_=0)
    # Xe đỗ ở bãi theo vị trí thật (trong bán kính bãi), không theo bãi đăng ký `station_id`.
    join_on = catalog_repo.parked_in_station(Vehicle.last_location)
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
    rows = (await session.execute(stmt)).all()
    # Sức chứa là của mọi Loại xe, nên phần theo giờ luôn đếm mọi Xe, kể cả khi lọc Loại xe.
    hours = await lot_hours(session, p, {str(r[0]): r[3] for r in rows}, now)
    return [
        StationLoad(
            str(i),
            name,
            code,
            int(n),
            int(a),
            cap,
            round(int(n) / cap, 3) if cap else 0.0,
            hours.get(str(i)),
        )
        for i, name, code, cap, n, a in rows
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
            ~is_npc_id(Trip.renter_id),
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


async def _days_with_trips(session: AsyncSession, p: Period, f: Filters) -> tuple[int, int]:
    """(số ngày có Chuyến, số Chuyến) của kỳ."""
    lo, hi = p.bounds()
    day = func.date(func.timezone(TZ.key, Trip.started_at))
    stmt = f.apply(
        select(func.count(func.distinct(day)), func.count())
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(Trip.started_at >= lo, Trip.started_at < hi, ~is_npc_id(Trip.renter_id))
    )
    days, n = (await session.execute(stmt)).one()
    return int(days or 0), int(n or 0)


async def _peak_minutes(
    session: AsyncSession, p: Period, f: Filters, peaks: list[int]
) -> dict[str, int]:
    """Phút của Chuyến bắt đầu trong giờ cao điểm, theo Loại xe."""
    if not peaks:
        return {}
    lo, hi = p.bounds()
    hour = func.extract("hour", func.timezone(TZ.key, Trip.started_at))
    sec = func.extract("epoch", func.coalesce(Trip.ended_at, literal(hi)) - Trip.started_at)
    stmt = f.apply(
        select(Vehicle.vehicle_type, func.coalesce(func.sum(sec), 0))
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .where(
            Trip.started_at >= lo,
            Trip.started_at < hi,
            hour.in_(peaks),
            ~is_npc_id(Trip.renter_id),
        )
        .group_by(Vehicle.vehicle_type)
    )
    return {vt: round(float(x) / 60) for vt, x in (await session.execute(stmt)).all()}


async def _busiest(session: AsyncSession, p: Period, f: Filters, fleet: int) -> Busiest:
    """Đỉnh số Chuyến cùng chạy mỗi ngày (đếm mỗi 15 phút), lấy trung vị qua các ngày."""
    lo, hi = p.bounds()
    slots = select(func.generate_series(lo, hi - SLOT, SLOT).label("at")).subquery()
    stmt = f.apply(
        select(slots.c.at, func.count(Trip.id))
        .select_from(slots)
        .join(
            Trip,
            and_(
                Trip.started_at <= slots.c.at,
                func.coalesce(Trip.ended_at, hi) > slots.c.at,
                ~is_npc_id(Trip.renter_id),
            ),
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .group_by(slots.c.at)
    )
    per_day: dict[object, tuple[int, int]] = {}
    for at, n in (await session.execute(stmt)).all():
        local = at.astimezone(TZ)
        best = per_day.get(local.date())
        if best is None or int(n) > best[0]:
            per_day[local.date()] = (int(n), local.hour)
    if not per_day:
        return Busiest(0, 0, None, fleet)
    peaks = [n for n, _ in per_day.values()]
    hours = [h for _, h in per_day.values()]
    return Busiest(
        median_vehicles=round(median(peaks)),
        max_vehicles=max(peaks),
        hour=max(set(hours), key=hours.count),
        fleet=fleet,
    )


async def _not_rentable(session: AsyncSession, p: Period, f: Filters, now: datetime) -> NotRentable:
    since = (
        select(func.max(VehicleStatusHistory.changed_at))
        .where(
            VehicleStatusHistory.vehicle_id == Vehicle.id,
            VehicleStatusHistory.status == Vehicle.status,
        )
        .scalar_subquery()
    )
    rows = (
        await session.execute(
            f.apply(
                select(Vehicle.code, Vehicle.vehicle_type, Vehicle.status, Station.name, since)
                .outerjoin(Station, Station.id == Vehicle.station_id)
                .where(Vehicle.status.in_(UNUSABLE))
            )
        )
    ).all()
    total = (await session.execute(f.apply(select(func.count()).select_from(Vehicle)))).scalar()
    down = await _down_minutes(session, p, f, UNUSABLE)
    longest: VehicleFlag | None = None
    for code, vt, status, station, at in rows:
        hours = round((now - at).total_seconds() / 3600, 1) if at else None
        flag = VehicleFlag(code, vt, status, station, hours)
        if longest is None or (hours or 0) > (longest.hours or 0):
            longest = flag
    return NotRentable(
        count=len(rows),
        total=int(total or 0),
        down_hours=round(sum(down.values()) / 60, 1),
        longest=longest,
    )


async def _idle(session: AsyncSession, f: Filters, now: datetime) -> tuple[list[VehicleFlag], int]:
    last_trip = (
        select(func.max(Trip.ended_at)).where(Trip.vehicle_id == Vehicle.id).scalar_subquery()
    )
    last_fix = (
        select(func.max(MaintenancePeriod.ended_at))
        .where(MaintenancePeriod.vehicle_id == Vehicle.id)
        .scalar_subquery()
    )
    since = func.greatest(last_trip, last_fix, Vehicle.added_at).label("since")
    rows = (
        await session.execute(
            f.apply(
                select(Vehicle.code, Vehicle.vehicle_type, Vehicle.status, Station.name, since)
                .outerjoin(Station, Station.id == Vehicle.station_id)
                .where(
                    Vehicle.status == VehicleStatus.AVAILABLE.value,
                    since <= now - timedelta(hours=IDLE_HOURS),
                )
                .order_by(since)
            )
        )
    ).all()
    flags = [
        VehicleFlag(code, vt, st, station, round((now - at).total_seconds() / 3600, 1))
        for code, vt, st, station, at in rows
    ]
    return flags[:FLAG_LIMIT], len(flags)


async def _unlock_failures(session: AsyncSession, f: Filters, now: datetime) -> list[VehicleFlag]:
    failed = func.sum(case((VehicleCommand.status == CommandStatus.FAILED.value, 1), else_=0))
    tries = func.count()
    rows = (
        await session.execute(
            f.apply(
                select(
                    Vehicle.code, Vehicle.vehicle_type, Vehicle.status, Station.name, failed, tries
                )
                .select_from(VehicleCommand)
                .join(Vehicle, Vehicle.id == VehicleCommand.vehicle_id)
                .outerjoin(Station, Station.id == Vehicle.station_id)
                .where(
                    VehicleCommand.purpose == CommandPurpose.TRIP_START.value,
                    VehicleCommand.sent_at >= now - timedelta(hours=24),
                    VehicleCommand.status != CommandStatus.PENDING.value,
                )
                .group_by(Vehicle.code, Vehicle.vehicle_type, Vehicle.status, Station.name)
            )
        )
    ).all()
    flags = [
        VehicleFlag(code, vt, st, station, failed=int(n_failed), tries=int(n))
        for code, vt, st, station, n_failed, n in rows
        if int(n_failed) >= UNLOCK_FAILS
        or (int(n) >= UNLOCK_MIN_TRIES and int(n_failed) / int(n) >= UNLOCK_FAIL_RATE)
    ]
    flags.sort(key=lambda v: (-v.failed, -v.tries, v.code))
    return flags[:FLAG_LIMIT]


async def operations(
    session: AsyncSession, p: Period, f: Filters, now: datetime | None = None
) -> Operations:
    now = now or clock.now()
    by_hour = await _hourly(session, p, f)
    last_week = Period(p.start - timedelta(days=7), p.end - timedelta(days=7))
    by_hour_prev = await _hourly(session, last_week, f)
    peaks = peak_hours(by_hour)
    usable_peak = vehicles_peak = None
    if peaks:
        at = datetime.combine(p.end, time(peaks[0], 30), TZ)
        usable_peak, vehicles_peak = await usable_at(session, at, f)

    trips = await _trip_minutes(session, p, f)
    before = await _trip_minutes(session, p.previous(), f)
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
                prev_trips=before.get(t, (0, 0))[0],
            )
        )
    prev_days, prev_trips = await _days_with_trips(session, p.previous(), f)
    peak_min = await _peak_minutes(session, p, f, peaks)
    peak_util: dict[str, float] = {}
    for t in types:
        total, _ = fleet.get(t, (0, 0))
        avail = total * len(peaks) * 60 * p.days - down.get(t, 0) * len(peaks) / 24
        peak_util[t] = round(peak_min.get(t, 0) / avail, 4) if avail > 0 else 0.0
    idle, idle_count = await _idle(session, f, now)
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
        stations=await _stations(session, p, f, now),
        handling=await _handling(session, p, f),
        prev_days_with_trips=prev_days,
        prev_comparable=prev_days >= COVERAGE_SHARE * p.days,
        prev_trips=prev_trips,
        peak_utilization=peak_util,
        busiest=await _busiest(session, p, f, sum(n for n, _ in fleet.values())),
        not_rentable=await _not_rentable(session, p, f, now),
        idle=idle,
        idle_count=idle_count,
        unlock_failures=await _unlock_failures(session, f, now),
    )
