"""Hàng việc và dải số màn giám sát (story 5.7; EXPERIENCE.md K1, K2, K3).

Hàng việc gộp Cảnh báo chưa xử lý, Báo hỏng chưa xong (khi bảng có) và Cờ vi phạm chờ xét.
"Việc" đếm trên web quản trị (chuông, thanh bên, khối việc, tab cơ sở; audit 21/12, quyết định
5B) chỉ gồm Cảnh báo và Báo hỏng: `count_jobs` là hàm đếm duy nhất, dải số dùng lại nó.
Hạn lấy từ bảng hạn K3: việc chưa nhận xét hạn nhận, việc đang làm xét hạn xong. Thứ tự: di
chuyển khi không có Chuyến và ra khỏi vùng lên đầu, rồi việc quá hạn, rồi việc cũ trước. Cảnh báo
đã hết điều kiện vẫn nằm trong hàng việc nhưng không quá hạn, không gấp.

`reports` chỉ đọc (AD-2).
"""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta

from sqlalchemy import case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import AlertKind, AlertStatus, DamageStatus, VehicleStatus, ViolationStatus
from app.modules.accounts.models import UserAccount
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog.models import Campus, Station
from app.modules.fleet.models import Alert, Vehicle, VehicleStatusHistory
from app.modules.maintenance.models import DamageReport
from app.modules.reports.revenue import TZ, UNUSABLE, Period
from app.modules.trips.models import Trip

H = timedelta(hours=1)
# Bảng hạn K3: (hạn nhận việc, hạn xong) theo loại việc. None là không có hạn đó.
ALERT_DEADLINES: dict[str, tuple[timedelta | None, timedelta | None]] = {
    AlertKind.MOVING_WITHOUT_TRIP.value: (timedelta(minutes=5), None),
    AlertKind.OUT_OF_ZONE.value: (timedelta(minutes=10), None),
}
DEFAULT_ALERT = (2 * H, None)  # Xe đổ, mất kết nối, quá lâu chưa trả, pin yếu, học máy
DAMAGE_DEADLINES = {"major": (4 * H, 48 * H), "minor": (24 * H, 7 * 24 * H)}
VIOLATION_DEADLINE = 24 * H
URGENT = {AlertKind.MOVING_WITHOUT_TRIP.value, AlertKind.OUT_OF_ZONE.value}

K1_TARGET = 0.9
K1_RED = 0.85
K2_PEAK = (30, 60)  # vàng, đỏ (phút) trong cao điểm
K2_OFF_PEAK = 120


@dataclass(frozen=True, slots=True)
class WorkItem:
    kind: str  # alert | damage | violation
    id: str
    subtype: str  # loại Cảnh báo, mức Báo hỏng, "pending" với cờ
    vehicle_id: str
    vehicle_code: str
    station_name: str | None
    opened_at: datetime
    age_minutes: int
    status: str  # new | in_progress
    assignee_name: str | None
    deadline_at: datetime | None
    overdue: bool
    urgent: bool
    category: str | None = None  # loại lỗi của Báo hỏng (tire, brake, ...)
    campus: str | None = None  # Cơ sở của Xe (`vehicle.campus_id`), cùng nguồn với bản đồ đội xe


def _deadline(opened: datetime, claimed: datetime | None, pair) -> datetime | None:  # noqa: ANN001
    claim, done = pair
    if claimed is None:
        if claim is not None:
            return opened + claim
        return opened + done if done is not None else None
    return opened + done if done is not None else None


def _item(
    kind: str,
    id_: object,
    subtype: str,
    vehicle_id: object,
    code: str,
    station: str | None,
    opened: datetime,
    claimed: datetime | None,
    assignee: str | None,
    pair: tuple[timedelta | None, timedelta | None],
    now: datetime,
    category: str | None = None,
    cleared: bool = False,
    campus: str | None = None,
) -> WorkItem:
    deadline = _deadline(opened, claimed, pair)
    # Cảnh báo mà điều kiện đã hết (xe đã dựng lại, đã về vùng) vẫn chờ người đóng, nhưng không còn
    # là sự cố: không tính quá hạn, không gấp, không tô đỏ.
    return WorkItem(
        kind=kind,
        id=str(id_),
        subtype=subtype,
        vehicle_id=str(vehicle_id),
        vehicle_code=code,
        station_name=station,
        opened_at=opened,
        age_minutes=max(0, int((now - opened).total_seconds() // 60)),
        status="new" if claimed is None else "in_progress",
        assignee_name=assignee,
        deadline_at=deadline,
        overdue=not cleared and deadline is not None and now > deadline,
        urgent=not cleared and kind == "alert" and subtype in URGENT,
        category=category,
        campus=campus,
    )


async def _alerts(session: AsyncSession, now: datetime) -> list[WorkItem]:
    rows = await session.execute(
        select(
            Alert.id,
            Alert.kind,
            Alert.vehicle_id,
            Vehicle.code,
            Station.name,
            Alert.opened_at,
            Alert.claimed_at,
            UserAccount.full_name,
            UserAccount.email,
            Alert.cleared_at,
            Campus.code,
        )
        .join(Vehicle, Vehicle.id == Alert.vehicle_id)
        .join(Campus, Campus.id == Vehicle.campus_id)
        .outerjoin(Station, Station.id == Vehicle.station_id)
        .outerjoin(UserAccount, UserAccount.id == Alert.assignee_id)
        .where(Alert.status != AlertStatus.RESOLVED.value)
    )
    return [
        _item(
            "alert",
            i,
            kind,
            vid,
            code,
            st,
            opened,
            claimed,
            name or email,
            ALERT_DEADLINES.get(kind, DEFAULT_ALERT),
            now,
            cleared=cleared is not None,
            campus=campus,
        )
        for i, kind, vid, code, st, opened, claimed, name, email, cleared, campus in rows.all()
    ]


async def _violations(session: AsyncSession, now: datetime) -> list[WorkItem]:
    rows = await session.execute(
        select(Trip.id, Trip.vehicle_id, Vehicle.code, Station.name, Trip.ended_at, Campus.code)
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .join(Campus, Campus.id == Vehicle.campus_id)
        .outerjoin(Station, Station.id == Trip.end_station_id)
        .where(Trip.violation_status == ViolationStatus.PENDING.value)
    )
    return [
        _item(
            "violation",
            i,
            ViolationStatus.PENDING.value,
            vid,
            code,
            st,
            ended or now,
            None,
            None,
            (None, VIOLATION_DEADLINE),
            now,
            campus=campus,
        )
        for i, vid, code, st, ended, campus in rows.all()
    ]


async def _damage(session: AsyncSession, now: datetime) -> list[WorkItem]:
    """Báo hỏng chưa xong (Epic 7). Mức còn trống (chưa phân loại) thì `subtype` là "unrated" và
    dùng hạn của Báo hỏng nhẹ."""
    rows = await session.execute(
        select(
            DamageReport.id,
            DamageReport.vehicle_id,
            Vehicle.code,
            Station.name,
            DamageReport.severity,
            DamageReport.category,
            DamageReport.created_at,
            DamageReport.claimed_at,
            UserAccount.full_name,
            UserAccount.email,
            Campus.code,
        )
        .join(Vehicle, Vehicle.id == DamageReport.vehicle_id)
        .join(Campus, Campus.id == Vehicle.campus_id)
        .outerjoin(Station, Station.id == Vehicle.station_id)
        .outerjoin(UserAccount, UserAccount.id == DamageReport.assignee_id)
        .where(DamageReport.status != DamageStatus.RESOLVED.value)
    )
    return [
        _item(
            "damage",
            i,
            sev or "unrated",
            vid,
            code,
            st,
            created,
            claimed,
            name or email,
            DAMAGE_DEADLINES.get(sev or "minor", DAMAGE_DEADLINES["minor"]),
            now,
            cat,
            campus=campus,
        )
        for i, vid, code, st, sev, cat, created, claimed, name, email, campus in rows.all()
    ]


def _order(item: WorkItem) -> tuple[int, float]:
    group = 0 if item.urgent else 1 if item.overdue else 2
    return group, item.opened_at.timestamp()


async def work_queue(session: AsyncSession) -> list[WorkItem]:
    now = clock.now()
    items = (
        await _alerts(session, now) + await _damage(session, now) + await _violations(session, now)
    )
    return sorted(items, key=_order)


JOB_KINDS = ("alert", "damage")


@dataclass(frozen=True, slots=True)
class JobCount:
    campus: str | None  # None: toàn hệ thống
    alerts: int
    damage: int
    overdue: int


def count_jobs(items: list[WorkItem], campus: str | None = None) -> JobCount:
    """Đếm việc (Cảnh báo, Báo hỏng) của một Cơ sở hay toàn hệ thống. Web đếm bằng hàm cùng luật
    (`monitorData.jobCounts`) trên chính `/staff/work-queue`, nên mọi con số trên màn khớp nhau."""
    jobs = [i for i in items if i.kind in JOB_KINDS and (campus is None or i.campus == campus)]
    return JobCount(
        campus=campus,
        alerts=sum(1 for i in jobs if i.kind == "alert"),
        damage=sum(1 for i in jobs if i.kind == "damage"),
        overdue=sum(1 for i in jobs if i.overdue),
    )


# --- Dải số ----------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class K1:
    campus: str
    usable: int
    total: int
    need: int  # cần ít nhất (90%)
    red: bool  # dưới 85%


@dataclass(frozen=True, slots=True)
class K2:
    station_id: str
    station_name: str
    campus: str
    minutes: int | None  # None: không biết lúc bắt đầu hết xe
    level: str  # ok | warn | alert


@dataclass(frozen=True, slots=True)
class Strip:
    k1: list[K1]
    k2: K2 | None  # bãi hết xe lâu nhất
    empty_stations: int
    in_peak: bool
    overdue: int
    oldest_overdue_minutes: int | None


async def _k1(session: AsyncSession) -> list[K1]:
    usable = case((Vehicle.status.not_in(UNUSABLE), 1), else_=0)
    rows = await session.execute(
        select(Campus.code, func.count(Vehicle.id), func.coalesce(func.sum(usable), 0))
        .select_from(Campus)
        .outerjoin(Station, Station.campus_id == Campus.id)
        .outerjoin(Vehicle, Vehicle.station_id == Station.id)
        .group_by(Campus.code)
        .order_by(Campus.code)
    )
    out = []
    for code, total, ok in rows.all():
        total, ok = int(total), int(ok)
        out.append(
            K1(code, ok, total, math.ceil(total * K1_TARGET), total > 0 and ok < total * K1_RED)
        )
    return out


async def _peak_now(session: AsyncSession, now: datetime) -> bool:
    """Giờ hiện tại có nằm trong giờ cao điểm của 7 ngày qua không (cùng luật báo cáo vận hành)."""
    from app.modules.reports.operations import Filters, _hourly, peak_hours

    today = now.astimezone(TZ).date()
    by_hour = await _hourly(
        session, Period(today - timedelta(days=7), today - timedelta(days=1)), Filters()
    )
    return now.astimezone(TZ).hour in peak_hours(by_hour)


async def _k2(session: AsyncSession, now: datetime, in_peak: bool) -> tuple[K2 | None, int]:
    ready = case((Vehicle.status == VehicleStatus.AVAILABLE.value, 1), else_=0)
    rows = (
        await session.execute(
            select(Station.id, Station.name, Campus.code)
            .join(Campus, Campus.id == Station.campus_id)
            .outerjoin(Vehicle, catalog_repo.parked_in_station(Vehicle.last_location))
            .group_by(Station.id, Station.name, Campus.code)
            .having(func.coalesce(func.sum(ready), 0) == 0)
        )
    ).all()
    worst: K2 | None = None
    for sid, name, code in rows:
        # Lúc Xe sẵn sàng cuối cùng của bãi đổi trạng thái: mốc bắt đầu hết xe.
        since = await session.scalar(
            select(func.max(VehicleStatusHistory.changed_at))
            .join(Vehicle, Vehicle.id == VehicleStatusHistory.vehicle_id)
            .where(
                Vehicle.station_id == sid,
                VehicleStatusHistory.prev_status == VehicleStatus.AVAILABLE.value,
            )
        )
        minutes = int((now - since).total_seconds() // 60) if since else None
        warn, alert = K2_PEAK if in_peak else (K2_OFF_PEAK, K2_OFF_PEAK)
        level = "ok"
        if minutes is not None and minutes >= alert:
            level = "alert"
        elif minutes is not None and minutes >= warn:
            level = "warn"
        k = K2(str(sid), name, code, minutes, level)
        if worst is None or (k.minutes or -1) > (worst.minutes or -1):
            worst = k
    return worst, len(rows)


async def strip(session: AsyncSession) -> Strip:
    now = clock.now()
    in_peak = await _peak_now(session, now)
    k2, empty = await _k2(session, now, in_peak)
    items = await work_queue(session)
    overdue = [i for i in items if i.kind in JOB_KINDS and i.overdue]
    return Strip(
        k1=await _k1(session),
        k2=k2,
        empty_stations=empty,
        in_peak=in_peak,
        overdue=count_jobs(items).overdue,
        oldest_overdue_minutes=max((i.age_minutes for i in overdue), default=None),
    )
