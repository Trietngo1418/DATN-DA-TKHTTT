"""Truy vấn trang Người thuê bên quản trị (QT-13, QT-14; làm lại 22/12): hồ sơ kèm số Chuyến và
số vi phạm của từng người, gom một lần cho cả trang. Chỉ đọc; Chuyến, Xe, Bãi xe là bảng của mô-đun
khác nên nhập bên trong hàm.

"30 ngày" tính từ `clock.now()` lùi lại, theo lúc Chuyến bắt đầu. Vi phạm là Cờ vi phạm đã xác nhận.
"""

import uuid
from collections.abc import Sequence
from dataclasses import dataclass, replace
from datetime import datetime, timedelta
from enum import StrEnum
from typing import Any

from sqlalchemy import ColumnElement, Select, and_, case, func, not_, or_, select
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import RenterKind, UserRole, ViolationStatus
from app.ml import riding
from app.ml.riding import KindCompare, RidingCompare
from app.modules.accounts.models import UserAccount
from app.modules.simcontrol.npc_marks import is_npc_id

WINDOW = timedelta(days=30)
# Từ từng này vi phạm trong 30 ngày là "vi phạm nhiều lần".
REPEAT_MIN = 2
RECENT_TRIPS = 4
# Danh sách và số đếm không kể khách mô phỏng; hồ sơ từng người vẫn mở được từ một Chuyến.
_REAL = ~is_npc_id(UserAccount.id)


class RenterGroup(StrEnum):
    """`repeat`, `locked`, `other` rời nhau, cộng lại là mọi Người thuê. `rough` là một cách lọc
    khác (lái mạnh tay hơn hẳn mức thường, chưa khóa), có thể trùng với `repeat`."""

    REPEAT = "repeat"
    LOCKED = "locked"
    OTHER = "other"
    ROUGH = "rough"


@dataclass(frozen=True, slots=True)
class RenterFilter:
    q: str | None = None
    kind: RenterKind | None = None
    group: RenterGroup | None = None


@dataclass(frozen=True, slots=True)
class RenterRow:
    account: UserAccount
    trips_total: int
    trips_30d: int
    last_trip_at: datetime | None
    violations_30d: int
    last_violation_at: datetime | None
    last_violation_station: str | None
    riding: KindCompare | None = None


@dataclass(frozen=True, slots=True)
class RenterTrip:
    id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None
    vehicle_code: str
    end_station: str | None
    actual_m: int
    fare: int | None


@dataclass(frozen=True, slots=True)
class RenterCounts:
    total: int
    repeat: int
    locked: int
    rough: int


async def _rough(session: AsyncSession) -> dict[uuid.UUID, RidingCompare]:
    """Người lái mạnh tay hơn hẳn mức thường 30 ngày qua, nặng nhất trước (FR-52)."""
    found = [(rid, c) for rid, c in (await riding.compare(session)).items() if c.rough]
    return dict(sorted(found, key=lambda x: (-x[1].ratio, x[0])))


class _Stats:
    """Số Chuyến gom theo Người thuê (một lượt quét bảng `trip`) và các điều kiện dựa trên đó."""

    def __init__(self, renter_id: uuid.UUID | None = None) -> None:
        from app.modules.trips.models import Trip

        recent = Trip.started_at > clock.now() - WINDOW
        confirmed = Trip.violation_status == ViolationStatus.CONFIRMED.value
        grouped = select(
            Trip.renter_id,
            func.count().label("total"),
            func.count().filter(recent).label("recent"),
            func.max(Trip.started_at).label("last_at"),
            func.count().filter(and_(recent, confirmed)).label("violations"),
            func.max(Trip.started_at).filter(confirmed).label("last_violation_at"),
        )
        if renter_id is not None:
            grouped = grouped.where(Trip.renter_id == renter_id)
        self.t = grouped.group_by(Trip.renter_id).subquery("renter_trips")
        self.violations = func.coalesce(self.t.c.violations, 0)
        self.recent = func.coalesce(self.t.c.recent, 0)
        self.total = func.coalesce(self.t.c.total, 0)
        # Người đã khóa thì không còn gì phải quyết: đứng ở nhóm riêng.
        self.repeat: ColumnElement[bool] = and_(
            self.violations >= REPEAT_MIN, not_(UserAccount.account_locked)
        )

    def join(self, stmt: Select[Any]) -> Select[Any]:
        return (
            stmt.select_from(UserAccount)
            .outerjoin(self.t, self.t.c.renter_id == UserAccount.id)
            .where(UserAccount.role == UserRole.RENTER.value)
        )

    def rows(self) -> Select[Any]:
        return self.join(
            select(
                UserAccount,
                self.total,
                self.recent,
                self.t.c.last_at,
                self.violations,
                self.t.c.last_violation_at,
            )
        )

    def where(self, f: RenterFilter) -> list[ColumnElement[bool]]:
        where: list[ColumnElement[bool]] = []
        term = (f.q or "").strip()
        if term:
            where.append(
                or_(
                    UserAccount.email.icontains(term, autoescape=True),
                    UserAccount.full_name.icontains(term, autoescape=True),
                )
            )
        if f.kind is not None:
            where.append(UserAccount.renter_kind == f.kind.value)
        if f.group is RenterGroup.REPEAT:
            where.append(self.repeat)
        elif f.group is RenterGroup.LOCKED:
            where.append(UserAccount.account_locked)
        elif f.group is RenterGroup.OTHER:
            where += [not_(self.repeat), not_(UserAccount.account_locked)]
        return where


async def _violation_stations(
    session: AsyncSession, renter_ids: Sequence[uuid.UUID]
) -> dict[uuid.UUID, str | None]:
    """Bãi trả xe của lần vi phạm gần nhất, một truy vấn cho cả trang."""
    from app.modules.catalog.models import Station
    from app.modules.trips.models import Trip

    if not renter_ids:
        return {}
    rows = await session.execute(
        select(Trip.renter_id, Station.name)
        .outerjoin(Station, Station.id == Trip.end_station_id)
        .where(
            Trip.renter_id.in_(renter_ids),
            Trip.violation_status == ViolationStatus.CONFIRMED.value,
        )
        .ext(distinct_on(Trip.renter_id))
        .order_by(Trip.renter_id, Trip.started_at.desc())
    )
    return {rid: name for rid, name in rows.all()}


async def _rows(session: AsyncSession, stmt: Select[Any]) -> list[RenterRow]:
    found = (await session.execute(stmt)).all()
    at = await _violation_stations(session, [r[0].id for r in found if r[5] is not None])
    return [RenterRow(*r, last_violation_station=at.get(r[0].id)) for r in found]


async def page(
    session: AsyncSession, f: RenterFilter, *, offset: int, limit: int
) -> tuple[list[RenterRow], int]:
    """Vi phạm nhiều lần trước (gần nhất trước), rồi số Chuyến 30 ngày, rồi tổng số Chuyến."""
    s = _Stats()
    where = [*s.where(f), _REAL]
    rough = await _rough(session) if f.group is RenterGroup.ROUGH else {}
    first: list[ColumnElement[Any]] = []
    if f.group is RenterGroup.ROUGH:
        where += [UserAccount.id.in_(rough), not_(UserAccount.account_locked)]
        if rough:
            first = [case({rid: i for i, rid in enumerate(rough)}, value=UserAccount.id)]
    total = await session.scalar(s.join(select(func.count())).where(*where))
    rows = await _rows(
        session,
        s.rows()
        .where(*where)
        .order_by(
            *first,
            s.repeat.desc(),
            case((s.repeat, s.t.c.last_violation_at)).desc().nulls_last(),
            s.recent.desc(),
            s.total.desc(),
            UserAccount.created_at.desc(),
            UserAccount.email,
        )
        .offset(offset)
        .limit(limit),
    )
    if rough:
        rows = [replace(r, riding=rough[r.account.id].worst) for r in rows]
    return rows, int(total or 0)


async def one(session: AsyncSession, renter_id: uuid.UUID) -> RenterRow:
    """Số liệu của một Người thuê (đã biết là có), cùng cách tính với danh sách."""
    stmt = _Stats(renter_id).rows().where(UserAccount.id == renter_id)
    return (await _rows(session, stmt))[0]


async def counts(session: AsyncSession) -> RenterCounts:
    s = _Stats()
    rough = await _rough(session)
    stmt = s.join(
        select(
            func.count(),
            func.count().filter(s.repeat),
            func.count().filter(UserAccount.account_locked),
            func.count().filter(and_(UserAccount.id.in_(rough), not_(UserAccount.account_locked))),
        )
    ).where(_REAL)
    return RenterCounts(*(await session.execute(stmt)).one())


async def trips(
    session: AsyncSession,
    renter_id: uuid.UUID,
    *,
    confirmed: bool = False,
    limit: int | None = None,
) -> list[RenterTrip]:
    """Chuyến của một Người thuê, mới trước; `confirmed` thì chỉ Chuyến có vi phạm đã xác nhận."""
    from app.modules.catalog.models import Station
    from app.modules.fleet.models import Vehicle
    from app.modules.trips.models import Trip

    stmt = (
        select(
            Trip.id,
            Trip.started_at,
            Trip.ended_at,
            Vehicle.code,
            Station.name,
            Trip.actual_m,
            Trip.fare,
        )
        .join(Vehicle, Vehicle.id == Trip.vehicle_id)
        .outerjoin(Station, Station.id == Trip.end_station_id)
        .where(Trip.renter_id == renter_id)
        .order_by(Trip.started_at.desc(), Trip.id)
        .limit(limit)
    )
    if confirmed:
        stmt = stmt.where(Trip.violation_status == ViolationStatus.CONFIRMED.value)
    return [RenterTrip(*r) for r in (await session.execute(stmt)).all()]
