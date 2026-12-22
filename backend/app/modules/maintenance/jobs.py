"""Việc cần làm (làm lại thao tác quản trị 22/12; FR-25, FR-26, FR-27).

Một danh sách cho mọi chuyện của Xe: mỗi việc một dòng, đúng một bước kế tiếp đặt tên theo việc
ngoài đời. Nhân viên không phải tự nhận phiếu, đặt trạng thái, vào rồi ra bảo trì: mỗi bước ở đây
ghi trọn các sổ đó trong một giao dịch, đúng thứ tự của UC29, UC30, UC33.

- `send_repair` (Đưa đi sửa): nhận mọi phiếu chưa xong của Xe, đặt mức theo gợi ý AI nếu chưa có,
  chuyển "đang xử lý", đưa Xe vào bảo trì.
- `finish_repair` (Đã sửa xong, Cho thuê lại): đóng mọi phiếu của Xe, đưa Xe ra khỏi bảo trì. Phiếu
  hay lần kiểm người khác đang giữ thì dừng (`JOB_HELD`) tới khi người bấm xác nhận làm thay.
- `report_fault` (kiểm thấy hỏng): lần kiểm thành phiếu Báo hỏng do người kiểm giữ, Xe vẫn bảo trì.
- `remind_return` (Nhắc trả xe): báo Người thuê của Chuyến quá lâu, và nhận Cảnh báo đó.
- Cảnh báo khác đi qua `fleet.alerts` (nhận việc, đã xử lý); loại tự hết thì tự đóng.
- Lỗi mức nhẹ thì Xe vẫn cho thuê (FR-26): phiếu nhẹ đã có người nhận là "đang làm" dù Xe không
  vào bảo trì.

Bấm nhầm thì `undo_*` trả mọi sổ về như trước, trong `UNDO_WINDOW` và khi chưa ai đổi gì thêm. Mốc
`since` là giờ của bước đã làm, máy chủ trả về lúc làm.
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from sqlalchemy import case, exists, func, literal, null, or_, select, union_all
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import (
    AlertKind,
    AlertStatus,
    DamageCategory,
    DamageSeverity,
    DamageStatus,
    MaintenanceAction,
    MaintenanceBlock,
    NotificationKind,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.core.undo import check_window, gone
from app.modules.accounts import repo as accounts_repo
from app.modules.catalog import service as catalog
from app.modules.fleet import alerts, periods
from app.modules.fleet import status as fleet_status
from app.modules.fleet.models import Alert, MaintenancePeriod, Vehicle
from app.modules.maintenance import damage, manual, service
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.modules.support import service as support
from app.modules.trips import repo as trips_repo
from app.modules.trips.models import Trip

_OPEN_REPORT = DamageReport.status != DamageStatus.RESOLVED.value


# --- Danh sách -------------------------------------------------------------------------------


@dataclass(slots=True)
class RepairReport:
    id: uuid.UUID
    category: str
    severity: str | None
    reporter_name: str | None
    created_at: datetime
    assignee_id: uuid.UUID | None
    assignee_name: str | None


@dataclass(slots=True)
class JobTrip:
    id: uuid.UUID
    renter_name: str | None
    started_at: datetime
    actual_m: int


@dataclass(slots=True)
class Job:
    kind: str  # repair | alert
    todo: bool  # chưa ai làm
    action: str  # bước kế tiếp
    vehicle: Vehicle
    campus: str
    station_name: str | None
    since: datetime  # việc cần làm: lúc phát sinh; đang làm: lúc nhận
    assignee_id: uuid.UUID | None = None
    assignee_name: str | None = None
    due_at: datetime | None = None
    reports: list[RepairReport] = field(default_factory=list)
    alert: Alert | None = None
    trip: JobTrip | None = None
    checking: bool = False  # nhân viên tự đưa Xe đi kiểm, chưa có phiếu nào


# Bước đầu của Cảnh báo theo loại; loại không có ở đây thì đi kiểm tra tận nơi.
_FIRST_STEP = {
    AlertKind.LOW_BATTERY.value: "charge",
    AlertKind.LONG_TRIP.value: "remind_return",
}


def _rank(j: Job) -> int:
    """Xe đang bị lấy đi, rồi cước đang chạy, rồi xe hỏng còn cho thuê, sau cùng là pin."""
    if j.alert is None:
        return 4 if all(r.severity == DamageSeverity.MINOR.value for r in j.reports) else 2
    kind = j.alert.kind
    if kind in (AlertKind.MOVING_WITHOUT_TRIP.value, AlertKind.OUT_OF_ZONE.value):
        return 0
    if kind == AlertKind.LONG_TRIP.value:
        return 1
    if kind == AlertKind.FALL.value:
        return 3
    return 5 if kind == AlertKind.LOW_BATTERY.value else 4


async def _last_closed(
    session: AsyncSession, vehicle_ids: set[uuid.UUID]
) -> dict[uuid.UUID, datetime]:
    """Lần đóng phiếu gần nhất của từng Xe."""
    q = (
        select(DamageReport.vehicle_id, func.max(DamageReport.closed_at))
        .where(DamageReport.vehicle_id.in_(vehicle_ids))
        .group_by(DamageReport.vehicle_id)
    )
    return {vid: at for vid, at in (await session.execute(q)).all() if at is not None}


def _is_check(p: MaintenancePeriod, closed: datetime | None) -> bool:
    """Khoảng bảo trì này là một lần kiểm: nhân viên tự đưa Xe đi, trong đó chưa có phiếu nào."""
    if p.started_by is None or (p.note or "").startswith("damage:"):
        return False
    return closed is None or closed < p.started_at


async def list_jobs(session: AsyncSession) -> list[Job]:
    now = clock.now()
    reports: dict[uuid.UUID, list[DamageReport]] = {}
    rows = await session.execute(
        select(DamageReport).where(_OPEN_REPORT).order_by(DamageReport.created_at)
    )
    for r in rows.scalars():
        reports.setdefault(r.vehicle_id, []).append(r)
    held = {
        p.vehicle_id: p
        for p in (
            await session.execute(
                select(MaintenancePeriod).where(MaintenancePeriod.ended_at.is_(None))
            )
        ).scalars()
    }
    open_alerts = list(
        (
            await session.execute(select(Alert).where(Alert.status != AlertStatus.RESOLVED.value))
        ).scalars()
    )
    ids = set(reports) | set(held) | {a.vehicle_id for a in open_alerts}
    if not ids:
        return []
    # Khoảng bảo trì không còn phiếu: vừa đóng phiếu trong khoảng đó, hay nhân viên đưa đi kiểm.
    closed = await _last_closed(session, set(held) - set(reports))

    def checking(vid: uuid.UUID, p: MaintenancePeriod | None) -> bool:
        return p is not None and vid not in reports and _is_check(p, closed.get(vid))

    vehicles = {
        v.id: v
        for v in (await session.execute(select(Vehicle).where(Vehicle.id.in_(ids)))).scalars()
    }
    trips = {
        t.vehicle_id: t
        for t in (
            await session.execute(
                select(Trip).where(
                    Trip.vehicle_id.in_({a.vehicle_id for a in open_alerts}),
                    Trip.ended_at.is_(None),
                )
            )
        ).scalars()
    }
    names = await accounts_repo.names_by_id(
        session,
        {
            i
            for i in (
                *(r.reporter_id for rs in reports.values() for r in rs),
                *(r.assignee_id for rs in reports.values() for r in rs),
                *(p.started_by for p in held.values()),
                *(a.assignee_id for a in open_alerts),
                *(t.renter_id for t in trips.values()),
            )
            if i is not None
        },
    )
    campuses = await catalog.campus_codes(session)
    stations = await catalog.station_names(session)

    def job(vehicle_id: uuid.UUID, **kw: Any) -> Job:
        v = vehicles[vehicle_id]
        who = kw.get("assignee_id")
        return Job(
            vehicle=v,
            campus=campuses[v.campus_id],
            station_name=stations.get(str(v.station_id)) if v.station_id else None,
            assignee_name=names.get(who) if who else None,
            **kw,
        )

    out: list[Job] = []
    for vid in set(reports) | set(held):
        rs, period = reports.get(vid, []), held.get(vid)
        briefs = [
            RepairReport(
                r.id,
                r.category,
                r.severity,
                names.get(r.reporter_id),
                r.created_at,
                r.assignee_id,
                names.get(r.assignee_id) if r.assignee_id else None,
            )
            for r in rs
        ]
        minor = bool(rs) and all(r.severity == DamageSeverity.MINOR.value for r in rs)
        on_site = minor and all(r.status != DamageStatus.NEW.value for r in rs)
        # Phiếu nặng tự đưa Xe vào bảo trì khi AI xếp mức: chưa ai nhận thì vẫn là việc cần làm.
        untouched = bool(rs) and all(r.status == DamageStatus.NEW.value for r in rs)
        if untouched or (period is None and not on_site):
            out.append(
                job(
                    vid,
                    kind="repair",
                    todo=True,
                    action="send_repair",
                    since=rs[0].created_at,
                    reports=briefs,
                )
            )
            continue
        taken = min(
            (r for r in rs if r.claimed_at is not None),
            key=lambda r: r.claimed_at or r.created_at,
            default=None,
        )
        out.append(
            job(
                vid,
                kind="repair",
                todo=False,
                action="finish_repair",
                since=(taken.claimed_at if taken else None)
                or (period.started_at if period else now),
                assignee_id=taken.assignee_id if taken else period and period.started_by,
                due_at=min((service.due_at(r) for r in rs), default=None),
                reports=briefs,
                checking=checking(vid, period),
            )
        )
    for a in open_alerts:
        todo = a.status == AlertStatus.NEW.value
        first = _FIRST_STEP.get(a.kind, "check")
        action = first if todo else "done"
        t = trips.get(a.vehicle_id)
        out.append(
            job(
                a.vehicle_id,
                kind="alert",
                todo=todo,
                action=action,
                since=a.opened_at if todo else (a.claimed_at or a.opened_at),
                assignee_id=a.assignee_id,
                alert=a,
                trip=JobTrip(t.id, names.get(t.renter_id), t.started_at, t.actual_m or 0)
                if t
                else None,
            )
        )
    out.sort(
        key=lambda j: (
            not j.todo,
            _rank(j) if j.todo else 0,
            j.vehicle.battery_pct if j.action == "charge" else 0,
            j.since,
            j.vehicle.code,
        )
    )
    return out


@dataclass(frozen=True, slots=True)
class DoneJob:
    id: uuid.UUID
    kind: str  # loại Cảnh báo, "damage", hoặc "inspection" (lần kiểm không ra phiếu nào)
    vehicle_id: uuid.UUID
    vehicle_code: str
    vehicle_type: str
    category: str | None
    detail: dict[str, Any]
    opened_at: datetime
    closed_at: datetime
    assignee_name: str | None


async def list_done(
    session: AsyncSession,
    *,
    kind: str | None = None,
    vehicle_id: uuid.UUID | None = None,
    page: int = 1,
    page_size: int = 50,
) -> tuple[list[DoneJob], int]:
    """Việc đã xong, mới nhất trước: Cảnh báo đã xử lý, Báo hỏng đã đóng, lần kiểm đã xong
    (FR-27: lọc loại, Xe)."""
    a = select(
        Alert.id.label("id"),
        Alert.kind.label("kind"),
        Alert.vehicle_id.label("vehicle_id"),
        null().label("category"),
        Alert.detail.label("detail"),
        Alert.opened_at.label("opened_at"),
        Alert.resolved_at.label("closed_at"),
        Alert.assignee_id.label("assignee_id"),
    ).where(Alert.status == AlertStatus.RESOLVED.value)
    d = select(
        DamageReport.id,
        literal("damage"),
        DamageReport.vehicle_id,
        DamageReport.category,
        null(),
        DamageReport.created_at,
        DamageReport.closed_at,
        DamageReport.assignee_id,
    ).where(DamageReport.status == DamageStatus.RESOLVED.value)
    if vehicle_id is not None:
        a, d = (
            a.where(Alert.vehicle_id == vehicle_id),
            d.where(DamageReport.vehicle_id == vehicle_id),
        )
    # Lần kiểm đã xong: nhân viên tự đưa Xe đi, không phiếu nào đóng trong lúc đó.
    p = MaintenancePeriod
    c0 = select(
        p.id,
        literal("inspection"),
        p.vehicle_id,
        null(),
        func.jsonb_build_object("note", p.note),
        p.started_at,
        p.ended_at,
        p.ended_by,
    ).where(
        p.ended_at.is_not(None),
        p.started_by.is_not(None),
        func.coalesce(p.note, "").not_like("damage:%"),
        ~exists().where(
            DamageReport.vehicle_id == p.vehicle_id,
            DamageReport.closed_at >= p.started_at,
            DamageReport.closed_at <= p.ended_at,
        ),
    )
    if vehicle_id is not None:
        c0 = c0.where(p.vehicle_id == vehicle_id)
    if kind == "damage":
        parts = [d]
    elif kind == "inspection":
        parts = [c0]
    elif kind is not None:
        parts = [a.where(Alert.kind == kind)]
    else:
        parts = [a, d, c0]
    u = (union_all(*parts) if len(parts) > 1 else parts[0]).subquery()
    c = list(u.c)  # theo vị trí: nhánh Báo hỏng đứng một mình không mang nhãn cột của nhánh kia
    total = int((await session.execute(select(func.count()).select_from(u))).scalar_one())
    rows = (
        await session.execute(
            select(*c, Vehicle.code, Vehicle.vehicle_type)
            .join(Vehicle, Vehicle.id == c[2])
            .order_by(c[6].desc(), c[0])
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    ).all()
    names = await accounts_repo.names_by_id(session, {r[7] for r in rows if r[7]})
    return [
        DoneJob(
            id=r[0],
            kind=r[1],
            vehicle_id=r[2],
            category=r[3],
            detail=r[4] or {},
            opened_at=r[5],
            closed_at=r[6],
            assignee_name=names.get(r[7]) if r[7] else None,
            vehicle_code=r[8],
            vehicle_type=r[9],
        )
        for r in rows
    ], total


# --- Các bước --------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class ReportEdit:
    """Phần nhân viên vừa sửa trên một phiếu, ghi cùng bước nên hoàn tác cũng lùi cùng."""

    report_id: uuid.UUID
    category: DamageCategory | None = None
    severity: DamageSeverity | None = None
    internal_note: str | None = None


async def _open_ids(session: AsyncSession, vehicle_id: uuid.UUID) -> list[uuid.UUID]:
    q = (
        select(DamageReport.id)
        .where(DamageReport.vehicle_id == vehicle_id, _OPEN_REPORT)
        .order_by(DamageReport.created_at, DamageReport.id)
    )
    return list((await session.execute(q)).scalars())


async def _advance(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    to: DamageStatus,
    at: datetime,
    seen: list[uuid.UUID] | None,
    edit: ReportEdit | None,
) -> None:
    """Đưa mọi phiếu chưa xong của Xe tới `to`: nhận hộ phiếu chưa ai nhận, đặt mức còn trống.

    `seen`: các phiếu người bấm đang thấy. Khác với phiếu đang mở thì dừng, để không đóng hộ một
    Báo hỏng vừa gửi tới, hay đưa đi sửa một Xe người khác vừa sửa xong."""
    open_ids = await _open_ids(session, vehicle_id)
    if (seen is not None and set(seen) != set(open_ids)) or (
        edit is not None and edit.report_id not in open_ids
    ):
        raise AppError("JOB_CHANGED", "reports changed since the list was read", status_code=409)
    for report_id in open_ids:
        r = await session.get(DamageReport, report_id)
        assert r is not None
        guess = DamageSeverity(r.ai_severity) if r.ai_severity else None
        if guess is None and to == DamageStatus.RESOLVED:
            guess = DamageSeverity.MINOR  # đóng phiếu cần có mức; không ai nói nặng thì là nhẹ
        mine = edit if edit is not None and edit.report_id == report_id else None
        severity = (mine and mine.severity) or (guess if r.severity is None else None)
        forward = r.status == DamageStatus.NEW.value or to == DamageStatus.RESOLVED
        await damage.update(
            session,
            report_id,
            user,
            damage.Patch(
                claim=r.assignee_id is None,
                category=mine and mine.category,
                severity=severity,
                status=to if forward else None,
                internal_note=mine.internal_note if mine else None,
            ),
            # Sửa nội dung phiếu thì vẫn phải là người đã nhận (UC33).
            any_staff=mine is None,
            at=at,
        )


async def send_repair(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    *,
    seen: list[uuid.UUID] | None = None,
    edit: ReportEdit | None = None,
) -> datetime:
    """Đưa đi sửa: Xe ngừng cho thuê, phiếu của Xe thành đang xử lý. Trả mốc để hoàn tác."""
    at = clock.now()
    await _advance(session, vehicle_id, user, DamageStatus.IN_PROGRESS, at, seen, edit)
    # Phiếu nặng đã tự đưa Xe vào bảo trì (kể cả giữa Chuyến); còn lại vào bằng tay, có điều kiện.
    await manual.apply(session, vehicle_id, MaintenanceAction.ENTER, by=user.id)
    return at


async def finish_repair(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    *,
    seen: list[uuid.UUID] | None = None,
    edit: ReportEdit | None = None,
    takeover: bool = False,
    note: str | None = None,
) -> datetime:
    """Đã sửa xong: đóng mọi phiếu của Xe rồi cho thuê lại. Trả mốc để hoàn tác.

    `takeover`: người bấm đã xác nhận làm thay người đang giữ phiếu hay đang kiểm Xe.
    `note`: kết quả của lần kiểm, ghi vào khoảng bảo trì (Xe có phiếu thì ghi ở phiếu)."""
    at = clock.now()
    # Chưa khóa Xe ở đây: `_advance` khóa phiếu trước, Xe sau (thứ tự khóa ở `damage`).
    period = await periods.current(session, vehicle_id)
    check = await _checking_now(session, vehicle_id, period)
    if not takeover:
        await _stop_if_held(session, vehicle_id, user, period if check else None)
    if check and period is not None:
        period.note = _clean_note(note)
    await _advance(session, vehicle_id, user, DamageStatus.RESOLVED, at, seen, edit)
    await manual.apply(session, vehicle_id, MaintenanceAction.EXIT, by=user.id)
    return at


async def _checking_now(
    session: AsyncSession, vehicle_id: uuid.UUID, period: MaintenancePeriod | None
) -> bool:
    if period is None or await _open_ids(session, vehicle_id):
        return False
    return _is_check(period, (await _last_closed(session, {vehicle_id})).get(vehicle_id))


async def _stop_if_held(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    check: MaintenancePeriod | None,
) -> None:
    """Phiếu hay lần kiểm đang có người khác giữ: dừng, trả tên để giao diện hỏi lại."""
    q = select(DamageReport.assignee_id).where(
        DamageReport.vehicle_id == vehicle_id, _OPEN_REPORT, DamageReport.assignee_id.is_not(None)
    )
    holders = {i for i in (await session.execute(q)).scalars() if i is not None}
    if check is not None and check.started_by is not None:
        holders.add(check.started_by)
    holders.discard(user.id)
    if holders:
        names = await accounts_repo.names_by_id(session, holders)
        raise AppError(
            "JOB_HELD",
            "job is held by someone else",
            status_code=409,
            details={"names": sorted(names.values())},
        )


def _clean_note(note: str | None) -> str | None:
    """`damage:` đầu ghi chú là dấu của hệ thống (khoảng bảo trì mở từ phiếu nặng)."""
    text = (note or "").strip()
    return text.removeprefix("damage:").strip() or None


async def report_fault(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    user: CurrentUser,
    *,
    category: DamageCategory,
    severity: DamageSeverity,
    note: str,
) -> uuid.UUID:
    """Kiểm thấy hỏng: ghi phiếu do người kiểm báo và giữ luôn, Xe vẫn ngừng cho thuê để sửa."""
    await periods.lock_vehicle(session, vehicle_id)
    period = await periods.current(session, vehicle_id)
    if not await _checking_now(session, vehicle_id, period):
        raise AppError("JOB_CHANGED", "vehicle is not being checked", status_code=409)
    return await damage.file_by_staff(
        session, vehicle_id, user, category=category, severity=severity, note=note
    )


async def remind_return(session: AsyncSession, alert_id: uuid.UUID, user: CurrentUser) -> Alert:
    """Nhắc Người thuê trả xe (một lần mỗi Chuyến) và nhận Cảnh báo. Chuyến vẫn tiếp tục."""
    a = await alerts.claim(session, alert_id, user.id)
    if a.kind != AlertKind.LONG_TRIP.value:
        raise AppError("ALERT_NOT_LONG_TRIP", "alert is not a long trip", status_code=409)
    trip = await trips_repo.open_trip_for_vehicle(session, a.vehicle_id)
    if trip is None:
        # Xe vừa được trả, lần quét tới sẽ đóng Cảnh báo: không có ai để nhắc.
        raise AppError("ALERT_RESOLVED", "trip already ended", status_code=409)
    v = await session.get(Vehicle, a.vehicle_id)
    assert v is not None
    await support.notify(
        session,
        NotificationKind.RETURN_REQUESTED,
        trip.renter_id,
        f"remind:{trip.id}",
        {"trip_id": str(trip.id), "code": v.code, "reason": "long_trip"},
    )
    return a


# --- Hoàn tác --------------------------------------------------------------------------------


_RESTORE: dict[str, Any] = {
    "assignee_id": uuid.UUID,
    "claimed_at": datetime.fromisoformat,
    "closed_at": datetime.fromisoformat,
}


async def undo_repair(
    session: AsyncSession, vehicle_id: uuid.UUID, user: CurrentUser, since: datetime
) -> None:
    """Trả phiếu và khoảng bảo trì của Xe về trước bước `user` làm lúc `since`."""
    check_window(since)
    rows = (
        await session.execute(
            select(DamageReportChange, DamageReport)
            .join(DamageReport, DamageReport.id == DamageReportChange.report_id)
            .where(DamageReport.vehicle_id == vehicle_id, DamageReportChange.at >= since)
            .order_by(DamageReportChange.at.desc())
            .with_for_update(of=DamageReport)
        )
    ).all()
    # Chỉ lùi đúng bước lúc `since`; ai sửa gì thêm từ đó (kể cả lần hoàn tác trước) thì thôi.
    if any(c.actor_id != user.id or c.at != since for c, _ in rows):
        raise gone()
    now = clock.now()
    for c, r in rows:
        back = {k: {"from": v["to"], "to": v["from"]} for k, v in c.changes.items()}
        for name, v in c.changes.items():
            old = v["from"]
            setattr(r, name, _RESTORE[name](old) if old and name in _RESTORE else old)
        r.updated_at = now
        session.add(DamageReportChange(report_id=r.id, actor_id=user.id, at=now, changes=back))
        await support.withdraw(session, f"damage:{r.id}", since)
    await periods.lock_vehicle(session, vehicle_id)
    last = (
        await session.execute(
            select(MaintenancePeriod)
            .where(
                MaintenancePeriod.vehicle_id == vehicle_id,
                or_(MaintenancePeriod.started_at >= since, MaintenancePeriod.ended_at >= since),
            )
            .order_by(case((MaintenancePeriod.ended_at.is_(None), 0), else_=1))
            .limit(1)
        )
    ).scalar_one_or_none()
    if last is None and not rows:
        raise gone()
    if last is not None:
        if last.ended_at is None:
            if last.started_by != user.id:
                raise gone()
            # Vừa có báo hỏng nặng thì không mở cho thuê lại bằng đường hoàn tác.
            if await manual.exit_blockers(session, vehicle_id):
                raise AppError(
                    "MAINTENANCE_BLOCKED",
                    "major damage reported meanwhile",
                    status_code=409,
                    details={"reasons": [MaintenanceBlock.MAJOR_DAMAGE_OPEN.value]},
                )
            # Bỏ hẳn dòng: khoảng bảo trì rỗng làm sai "từ lần bảo trì trước" của mô hình nguy cơ.
            await session.delete(last)
        else:
            if last.ended_by != user.id:
                raise gone()
            if await manual.enter_blockers(session, vehicle_id):
                raise AppError(
                    "MAINTENANCE_BLOCKED",
                    "vehicle already rented again",
                    status_code=409,
                    details={"reasons": [MaintenanceBlock.VEHICLE_IN_TRIP.value]},
                )
            closed = await _last_closed(session, {vehicle_id})
            if not rows and _is_check(last, closed.get(vehicle_id)):
                last.note = None  # kết quả kiểm đi cùng bước vừa lùi
            last.ended_at = None
            last.ended_by = None
    await session.flush()
    await fleet_status.recompute_status(session, vehicle_id)
    if rows:
        code = (
            await session.execute(select(Vehicle.code).where(Vehicle.id == vehicle_id))
        ).scalar_one()
        for r in {r.id: r for _, r in rows}.values():
            damage.emit_changed(session, r, code)


async def undo_alert(
    session: AsyncSession, alert_id: uuid.UUID, user: CurrentUser, since: datetime
) -> Alert:
    """Trả Cảnh báo về trước bước `user` làm lúc `since` (nhận việc hoặc đã xử lý)."""
    check_window(since)
    a = await alerts.reopen(session, alert_id, user.id, since)
    if a is None:
        raise gone()
    return a
