"""Một tuần vận hành tin được cho bộ dữ liệu demo (B0, 14/12/2026).

`seed-trips` lấy Chuyến từ trình sinh lịch sử (`history.generate`), rồi module này dựng phần vận
hành quanh các Chuyến đó, tính theo lúc chạy lệnh (`now`):

- Lịch sử trạng thái xe: đang chạy, đã đặt giữ, bảo trì (theo hỏng hóc của trình sinh), vài đợt
  pin yếu và mất kết nối ban ngày trong tuần qua.
- Tình huống gài sẵn, mỗi tình huống một Xe:
  - một Xe bảo trì hơn hai ngày, kèm phiếu Báo hỏng nặng đang xử lý quá hạn 48 giờ;
  - hai Xe nằm không quá 48 giờ (một ở Cơ sở A, một ở Cơ sở B);
  - một Xe pin yếu và một Xe mất kết nối lúc này;
  - một Xe mở khóa hỏng 3 trong 5 lần trong 24 giờ qua.
- Phiếu Báo hỏng: phiếu đã xong theo hỏng hóc của trình sinh; thêm một phiếu chưa ai nhận quá 24
  giờ và một phiếu mới.
- Chuyến từ 0 giờ hôm nay tới lúc chạy lệnh: chép giờ đó của cùng thứ tuần trước (`today`).
- Lệnh xe mở, đóng Chuyến trong 7 ngày qua, vài lần hỏng lẻ tẻ; Đặt giữ trước một phần Chuyến,
  vài lượt hết hạn hay bị hủy.
- Cờ vi phạm: cờ cũ hơn một ngày coi như đã có nhân viên xét.
- Khiếu nại Cước: khoảng 1% Chuyến, phần lớn đã có Quản trị viên quyết, vài khiếu nại còn chờ
  (một khiếu nại chờ đã năm ngày). Luồng số riêng, không làm đổi các phần trên.

Phần lập kế hoạch là hàm thuần (`plan`), tất định theo seed, ngày kết thúc và `now`; phần ghi
CSDL ở `write`. Ngẫu nhiên dùng `random.Random` riêng, không chạm luồng số của trình sinh.
"""

import bisect
import random
import uuid
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from geoalchemy2 import Geometry, WKTElement
from sqlalchemy import cast, func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import (
    CommandKind,
    CommandPurpose,
    CommandStatus,
    ComplaintCategory,
    ComplaintStatus,
    DamageCategory,
    DamageSeverity,
    DamageStatus,
    LockState,
    ReservationStatus,
    VehicleStatus,
    VehicleType,
    ViolationStatus,
)
from app.modules.catalog.models import Station
from app.modules.fleet import status as fleet_status
from app.modules.fleet.models import (
    MaintenancePeriod,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.modules.trips.models import Reservation
from app.seed.catalog import vehicle_codes
from app.seed.history import TZ, History
from app.seed.marks import seed_uuid

M = timedelta(minutes=1)
H = timedelta(hours=1)
D = timedelta(days=1)
COMMAND_DEADLINE = timedelta(seconds=30)
RESERVATION_HOLD = timedelta(minutes=10)
RESERVED_SHARE = 0.18
_CHUNK = 2000
LOW_BATTERY_NOW = 14

_DESCRIPTIONS: dict[str, tuple[str, ...]] = {
    DamageCategory.TIRE.value: ("Lốp sau xẹp, đi bị lắc.", "Lốp trước non hơi, có vết đinh."),
    DamageCategory.BRAKE.value: ("Phanh sau ăn kém, bóp sát tay.", "Phanh kêu rít khi bóp."),
    DamageCategory.CHAIN_PEDAL.value: ("Xích tuột hai lần trên đường.", "Bàn đạp trái lỏng."),
    DamageCategory.HANDLEBAR.value: ("Tay lái bị lệch sang trái.", "Tay nắm phải lỏng."),
    DamageCategory.BROKEN.value: ("Chắn bùn gãy sau khi xe đổ.", "Khung sau nứt, xe rung mạnh."),
    DamageCategory.OTHER.value: ("Đèn trước không sáng.", "Chuông không kêu."),
}
_COMMENTS = (
    "Xe chạy êm, phanh ăn.",
    "Pin còn nhiều, đi thoải mái.",
    "Yên hơi lỏng, nhờ kiểm tra giúp.",
    "Khóa xe hơi lâu mới nhận.",
    "Bãi đông, khó tìm chỗ đỗ.",
)


@dataclass(frozen=True)
class Spec:
    code: str
    vtype: VehicleType
    campus: str
    station: str


def fleet_specs() -> dict[str, Spec]:
    return {
        code: Spec(code, vt, spec.campus.value, spec.name)
        for spec, rows in vehicle_codes()
        for code, vt in rows
    }


@dataclass
class Episode:
    code: str
    status: VehicleStatus
    start: datetime
    end: datetime | None  # None: còn tới lúc chạy lệnh


@dataclass
class DamagePlan:
    key: str
    code: str
    trip: uuid.UUID | None  # id Chuyến trong lịch sử
    reporter: uuid.UUID | None  # id Người thuê trong lịch sử; None là nhân viên báo
    category: str
    severity: str | None
    status: DamageStatus
    created: datetime
    claimed: datetime | None
    closed: datetime | None
    description: str


@dataclass
class CommandPlan:
    key: str
    code: str
    renter: uuid.UUID | None
    kind: CommandKind
    purpose: CommandPurpose
    status: CommandStatus
    sent: datetime
    acked: datetime | None


@dataclass
class ComplaintPlan:
    key: str
    trip: uuid.UUID  # id Chuyến trong lịch sử
    renter: uuid.UUID
    category: ComplaintCategory
    content: str
    summary: str
    requested_share: float  # phần Cước xin hoàn; số tiền tính ở `trips` khi đã có Cước
    status: ComplaintStatus
    refund_share: float | None  # phần số tiền xin hoàn được chấp nhận
    created: datetime
    decided: datetime | None


@dataclass
class ReservationPlan:
    key: str
    code: str
    renter: uuid.UUID
    status: ReservationStatus
    created: datetime
    ended: datetime


@dataclass
class OpsPlan:
    now: datetime
    window_start: datetime
    trips: list[dict[str, Any]]
    removed: int
    scenario: dict[str, str]
    episodes: list[Episode] = field(default_factory=list)
    damages: list[DamagePlan] = field(default_factory=list)
    maintenance: list[tuple[str, datetime, datetime, str | None]] = field(default_factory=list)
    commands: list[CommandPlan] = field(default_factory=list)
    reservations: list[ReservationPlan] = field(default_factory=list)
    violations: dict[uuid.UUID, tuple[ViolationStatus, datetime | None]] = field(
        default_factory=dict
    )
    ratings: dict[uuid.UUID, tuple[int, str | None]] = field(default_factory=dict)
    complaints: list[ComplaintPlan] = field(default_factory=list)
    battery: dict[str, int] = field(default_factory=dict)
    last_seen: dict[str, datetime] = field(default_factory=dict)
    added: dict[str, datetime] = field(default_factory=dict)
    station: dict[str, str] = field(default_factory=dict)  # bãi Xe đang đỗ lúc `now`


class _Busy:
    """Khoảng bận của từng Xe, để đặt đợt pin yếu, mất kết nối, Đặt giữ vào chỗ trống."""

    def __init__(self) -> None:
        self.spans: dict[str, list[tuple[datetime, datetime]]] = defaultdict(list)

    def add(self, code: str, a: datetime, b: datetime) -> None:
        bisect.insort(self.spans[code], (a, b))

    def free(self, code: str, a: datetime, b: datetime) -> bool:
        return all(b <= s or a >= e for s, e in self.spans[code])

    def gaps(self, code: str, lo: datetime, hi: datetime) -> list[tuple[datetime, datetime]]:
        out, cur = [], lo
        for s, e in self.spans[code]:
            if e <= cur:
                continue
            if s >= hi:
                break
            if s > cur:
                out.append((cur, s))
            cur = max(cur, e)
        if cur < hi:
            out.append((cur, hi))
        return out


def _no_overlap(trips: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Bỏ Chuyến chồng lên Chuyến trước của cùng Người thuê hay cùng Xe. Trình sinh không cấm một
    người đi hai Chuyến cùng lúc (khoảng 17 cặp mỗi 63 ngày), còn bảng `trip` thì cấm (AD-8). Sửa ở
    đây, không ở trình sinh, để `hist_*` giữ nguyên."""
    busy_until: dict[Any, datetime] = {}
    out = []
    for t in trips:
        keys = (("renter", t["renter_id"]), ("vehicle", t["vehicle_code"]))
        if any(k in busy_until and t["started_at"] < busy_until[k] for k in keys):
            continue
        for k in keys:
            busy_until[k] = t["ended_at"]
        out.append(t)
    return out


def plan(
    history: History,
    window_start: datetime,
    now: datetime,
    key: str,
    *,
    exclude: frozenset[str] = frozenset(),
) -> OpsPlan:
    """Kế hoạch tuần vận hành từ lịch sử sinh sẵn. `key` cố định luồng số (seed, ngày kết thúc).
    `exclude`: Xe không được chọn cho tình huống gài sẵn (đang bảo trì thật trong CSDL)."""
    rng = random.Random(f"ops:{key}")
    specs = fleet_specs()
    trips = sorted(
        [t for t in history.trips if t["started_at"] >= window_start] + today(history, now),
        key=lambda t: (t["started_at"], str(t["id"])),
    )
    maint = [
        m
        for m in history.maintenance
        if m["ended_at"] > window_start and m["started_at"] < history.end
    ]

    def in_maint(code: str, a: datetime, b: datetime) -> bool:
        return any(
            m["vehicle_code"] == code and m["started_at"] < b and m["ended_at"] > a for m in maint
        )

    # Xe cho tình huống: không đang bảo trì thật, không có đợt bảo trì của trình sinh 3 ngày qua.
    used: set[str] = set(exclude)
    used |= {c for c in specs if in_maint(c, now - 3 * D, now)}

    def pick(cands: list[str]) -> str:
        cands = sorted(c for c in cands if c not in used)
        code = rng.choice(cands)
        used.add(code)
        return code

    cut: dict[str, datetime] = {}  # Xe → bỏ Chuyến kết thúc sau mốc này
    n_campus = [c for c, s in specs.items() if s.campus == "N"]
    electric_n = [c for c in n_campus if specs[c].vtype is not VehicleType.BIKE]

    # Xe bảo trì hơn hai ngày: Chuyến cuối kết thúc trước now − 50 giờ, phiếu Báo hỏng ngay sau,
    # nên phiếu nặng đã quá hạn xử lý 48 giờ.
    down = pick([c for c in n_campus if specs[c].vtype is VehicleType.E_SCOOTER])
    cut[down] = now - 50 * H
    # Hai Xe nằm không quá 48 giờ, ở hai Cơ sở ít khách.
    idle = [pick([c for c, s in specs.items() if s.campus == campus]) for campus in ("A", "B")]
    for code in idle:
        cut[code] = now - timedelta(hours=rng.uniform(50, 60))
    low = pick(electric_n)
    low_since = now - timedelta(hours=rng.uniform(2.5, 3.5))
    cut[low] = low_since - 10 * M
    offline = pick(n_campus)
    offline_since = now - timedelta(hours=rng.uniform(4, 6))
    cut[offline] = offline_since - 10 * M

    def keep(t: dict[str, Any]) -> bool:
        c = cut.get(t["vehicle_code"])
        return c is None or t["ended_at"] <= c

    kept = _no_overlap([t for t in trips if keep(t)])
    removed = len(trips) - len(kept)
    by_code: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for t in kept:
        by_code[t["vehicle_code"]].append(t)

    # Xe mở khóa hỏng: gần đúng 2 Chuyến trong 24 giờ qua, để 3 lần hỏng trên 5 lần thử.
    day_ago = now - D
    recent = {c: sum(t["ended_at"] > day_ago for t in by_code[c]) for c in n_campus}
    unlock = min(sorted(c for c in n_campus if c not in used), key=lambda c: abs(recent[c] - 2))
    used.add(unlock)

    out = OpsPlan(
        now=now,
        window_start=window_start,
        trips=kept,
        removed=removed,
        scenario={
            "down": down,
            "idle_a": idle[0],
            "idle_b": idle[1],
            "low_battery": low,
            "offline": offline,
            "unlock_failures": unlock,
        },
        added=dict(history.vehicles_added),
    )
    busy = _Busy()
    for t in kept:
        busy.add(t["vehicle_code"], t["started_at"] - 10 * M, t["ended_at"] + M)

    _damages(out, history, maint, kept, cut, rng, busy, down)
    _episodes(out, specs, rng, busy, low, low_since, offline, offline_since)
    _commands(out, kept, rng, busy, unlock, specs, history)
    _reservations(out, kept, rng, busy, specs, history)
    _trip_extras(out, kept, history, rng)
    _complaints(out, kept, random.Random(f"complaints:{key}"))
    _vehicle_now(out, specs, by_code, low, offline, offline_since)
    return out


_COPY_NS = uuid.UUID("7c0d1e55-14de-4c12-9a26-1d2c0b0e5eed")
REPLAY_LAG = 7 * D


def today(history: History, now: datetime) -> list[dict[str, Any]]:
    """Chuyến từ lúc lịch sử dừng (0 giờ ngày kết thúc) tới `now`: chép các Chuyến cùng giờ của
    cùng thứ tuần trước (dời 7 ngày, id mới, `copy_of` là id gốc). Không rút số ngẫu nhiên."""
    out = []
    for t in history.trips:
        start, end = t["started_at"] + REPLAY_LAG, t["ended_at"] + REPLAY_LAG
        if start >= history.end and end <= now:
            c = dict(t)
            c.update(
                id=uuid.uuid5(_COPY_NS, str(t["id"])),
                started_at=start,
                ended_at=end,
                copy_of=t["id"],
                scenario=None,
            )
            out.append(c)
    return out


def _description(rng: random.Random, category: str) -> str:
    return rng.choice(_DESCRIPTIONS[category])


def _damages(
    out: OpsPlan,
    history: History,
    maint: list[dict[str, Any]],
    kept: list[dict[str, Any]],
    cut: dict[str, datetime],
    rng: random.Random,
    busy: _Busy,
    down: str,
) -> None:
    trip_of = {t["id"]: t for t in kept}
    now = out.now
    # Phiếu đã xong theo hỏng hóc của trình sinh, kèm đợt bảo trì của nó.
    for i, d in enumerate(history.damages):
        code, at = d["vehicle_code"], d["reported_at"]
        if at < out.window_start or (code in cut and at > cut[code]):
            continue
        fix = next(
            (m for m in maint if m["vehicle_code"] == code and at <= m["started_at"] <= at + 4 * H),
            None,
        )
        trip = trip_of.get(d["trip_id"]) if d["trip_id"] else None
        created = at
        if fix is not None:
            begin, finish = fix["started_at"], fix["ended_at"]
            claimed = max(created + 5 * M, begin - timedelta(minutes=rng.uniform(5, 30)))
            closed = finish
        else:
            begin = finish = None
            claimed = created + timedelta(minutes=rng.uniform(20, 90))
            closed = claimed + timedelta(minutes=rng.uniform(20, 60))
        if closed > now:
            continue
        key = f"hist:{i}"
        out.damages.append(
            DamagePlan(
                key=key,
                code=code,
                trip=trip["id"] if trip else None,
                reporter=trip["renter_id"] if trip else None,
                category=d["category"],
                severity=d["severity"],
                status=DamageStatus.RESOLVED,
                created=created,
                claimed=claimed,
                closed=closed,
                description=_description(rng, d["category"]),
            )
        )
        if begin is not None:
            out.maintenance.append((code, begin, finish, key))
            busy.add(code, begin, finish)

    # Xe bảo trì hơn hai ngày: Người thuê báo ngay sau Chuyến cuối, nhân viên nhận và đặt mức nặng.
    last = [t for t in kept if t["vehicle_code"] == down][-1:]
    trip = last[0] if last else None
    created = (trip["ended_at"] if trip else now - 51 * H) + 3 * M
    claimed = created + 25 * M
    out.damages.append(
        DamagePlan(
            key="down",
            code=down,
            trip=trip["id"] if trip else None,
            reporter=trip["renter_id"] if trip else None,
            category=DamageCategory.BROKEN.value,
            severity=DamageSeverity.MAJOR.value,
            status=DamageStatus.IN_PROGRESS,
            created=created,
            claimed=claimed,
            closed=None,
            description="Khung sau nứt, xe rung mạnh khi chạy.",
        )
    )
    out.maintenance.append((down, claimed, now + 365 * D, "down"))
    busy.add(down, claimed, now + 365 * D)

    # Phiếu chưa ai nhận quá 24 giờ và một phiếu mới: Người thuê vừa đi Xe đó báo.
    reported: set[str] = set()
    for key, age, category in (("stale", 27 * H, "brake"), ("fresh", 50 * M, "tire")):
        at = now - age
        before = [
            t
            for t in kept
            if t["ended_at"] <= at and t["vehicle_code"] not in cut.keys() | reported
        ]
        if not before:  # cửa sổ quá ngắn: không có Chuyến nào trước mốc
            continue
        trip = before[-1]
        reported.add(trip["vehicle_code"])
        out.damages.append(
            DamagePlan(
                key=key,
                code=trip["vehicle_code"],
                trip=trip["id"],
                reporter=trip["renter_id"],
                category=category,
                severity=None,
                status=DamageStatus.NEW,
                created=at,
                claimed=None,
                closed=None,
                description=_description(rng, category),
            )
        )


def _episodes(
    out: OpsPlan,
    specs: dict[str, Spec],
    rng: random.Random,
    busy: _Busy,
    low: str,
    low_since: datetime,
    offline: str,
    offline_since: datetime,
) -> None:
    now = out.now
    local = now.astimezone(TZ)  # "ban ngày" theo giờ Việt Nam, kể cả khi `now` ở UTC
    out.episodes.append(Episode(low, VehicleStatus.LOW_BATTERY, low_since, None))
    out.episodes.append(Episode(offline, VehicleStatus.OFFLINE, offline_since, None))
    busy.add(low, low_since, now + D)
    busy.add(offline, offline_since, now + D)
    # Đợt lẻ tẻ ban ngày trong 7 ngày qua: pin yếu 1,5–4 giờ, mất kết nối 20–80 phút.
    electric = sorted(c for c, s in specs.items() if s.vtype is not VehicleType.BIKE)
    every = sorted(specs)
    for status, pool, count, lo_min, hi_min in (
        (VehicleStatus.LOW_BATTERY, electric, 6, 90, 240),
        (VehicleStatus.OFFLINE, every, 4, 20, 80),
    ):
        made = tries = 0
        while made < count and tries < 500:
            tries += 1
            code = rng.choice(pool)
            day = (local - timedelta(days=rng.randint(1, 7))).replace(
                hour=rng.randint(8, 17), minute=rng.randrange(60), second=0, microsecond=0
            )
            length = timedelta(minutes=rng.uniform(lo_min, hi_min))
            a, b = day, day + length
            if b >= now - 6 * H or not busy.free(code, a - 15 * M, b + 15 * M):
                continue
            out.episodes.append(Episode(code, status, a, b))
            busy.add(code, a, b)
            made += 1


def _commands(
    out: OpsPlan,
    kept: list[dict[str, Any]],
    rng: random.Random,
    busy: _Busy,
    unlock: str,
    specs: dict[str, Spec],
    history: History,
) -> None:
    now = out.now
    week = now - 7 * D
    for t in kept:
        if t["started_at"] < week:
            continue
        sid = str(t["id"])
        sent = t["started_at"] - timedelta(seconds=rng.uniform(2, 6))
        out.commands.append(
            CommandPlan(
                f"open:{sid}",
                t["vehicle_code"],
                t["renter_id"],
                CommandKind.UNLOCK,
                CommandPurpose.TRIP_START,
                CommandStatus.SUCCEEDED,
                sent,
                t["started_at"],
            )
        )
        sent = t["ended_at"] - timedelta(seconds=rng.uniform(3, 8))
        out.commands.append(
            CommandPlan(
                f"close:{sid}",
                t["vehicle_code"],
                t["renter_id"],
                CommandKind.LOCK,
                CommandPurpose.TRIP_END,
                CommandStatus.SUCCEEDED,
                sent,
                t["ended_at"],
            )
        )
    renters = [r["id"] for r in history.renters]
    # Xe mở khóa hỏng: 3 lần hỏng trong 24 giờ qua, sau Chuyến cuối của Xe.
    trips = [t for t in kept if t["vehicle_code"] == unlock]
    after = max(trips[-1]["ended_at"] if trips else now - 20 * H, now - 20 * H)
    span = now - after
    for i in range(3):
        at = after + span * (i + 1) / 4
        busy.add(unlock, at - M, at + M)
        out.commands.append(
            CommandPlan(
                f"fail:{i}",
                unlock,
                rng.choice(renters),
                CommandKind.UNLOCK,
                CommandPurpose.TRIP_START,
                CommandStatus.FAILED,
                at,
                None,
            )
        )
    # Vài lần hỏng lẻ tẻ 2–6 ngày trước: không đủ để cờ (chỉ xét 24 giờ).
    made = 0
    for i in range(200):
        if made == 4:
            break
        code = rng.choice(sorted(specs))
        at = (now - timedelta(days=rng.uniform(2, 6))).astimezone(TZ)
        at = at.replace(hour=rng.randint(7, 19))
        if not busy.free(code, at - 10 * M, at + 10 * M):
            continue
        busy.add(code, at - M, at + M)
        out.commands.append(
            CommandPlan(
                f"noise:{i}",
                code,
                rng.choice(renters),
                CommandKind.UNLOCK,
                CommandPurpose.TRIP_START,
                CommandStatus.FAILED,
                at,
                None,
            )
        )
        made += 1


def _reservations(
    out: OpsPlan,
    kept: list[dict[str, Any]],
    rng: random.Random,
    busy: _Busy,
    specs: dict[str, Spec],
    history: History,
) -> None:
    now = out.now
    week = now - 7 * D
    prev_end: dict[str, datetime] = {}
    for t in kept:
        code = t["vehicle_code"]
        last = prev_end.get(code)
        prev_end[code] = t["ended_at"]
        if t["started_at"] < week or rng.random() >= RESERVED_SHARE:
            continue
        created = t["started_at"] - timedelta(minutes=rng.uniform(1.5, 8))
        if last is not None and created <= last + M:
            continue
        out.reservations.append(
            ReservationPlan(
                f"used:{t['id']}",
                code,
                t["renter_id"],
                ReservationStatus.USED,
                created,
                t["started_at"],
            )
        )
    renters = [r["id"] for r in history.renters]
    for status, count in ((ReservationStatus.EXPIRED, 7), (ReservationStatus.CANCELLED, 4)):
        made = 0
        for i in range(300):
            if made == count:
                break
            code = rng.choice(sorted(specs))
            at = (now.astimezone(TZ) - timedelta(days=rng.randint(1, 7))).replace(
                hour=rng.randint(7, 19), minute=rng.randrange(60), second=0, microsecond=0
            )
            hold = (
                RESERVATION_HOLD
                if status is ReservationStatus.EXPIRED
                else timedelta(minutes=rng.uniform(1, 7))
            )
            if not busy.free(code, at - 5 * M, at + hold + 5 * M):
                continue
            busy.add(code, at, at + hold)
            out.reservations.append(
                ReservationPlan(
                    f"{status.value}:{i}", code, rng.choice(renters), status, at, at + hold
                )
            )
            made += 1


def _trip_extras(
    out: OpsPlan, kept: list[dict[str, Any]], history: History, rng: random.Random
) -> None:
    """Đánh giá, bình luận, cờ vi phạm (cờ cũ hơn một ngày trước ngày kết thúc đã được xét)."""
    reviewed_before = history.end - D
    for t in kept:
        rated = rng.random() < 0.55
        if rated:
            rating = rng.choices([5, 4, 3, 2], weights=[50, 30, 14, 6])[0]
            comment = rng.choice(_COMMENTS) if rng.random() < 0.35 else None
            out.ratings[t["id"]] = (rating, comment)
        roll = rng.random()
        if roll >= 0.04:
            continue
        status = (
            ViolationStatus.PENDING
            if roll < 0.02
            else ViolationStatus.CONFIRMED
            if roll < 0.03
            else ViolationStatus.DISMISSED
        )
        if status is ViolationStatus.PENDING and t["started_at"] < reviewed_before:
            status = ViolationStatus.CONFIRMED if roll < 0.01 else ViolationStatus.DISMISSED
        reviewed = None
        if status is not ViolationStatus.PENDING:
            reviewed = t["ended_at"] + timedelta(hours=rng.uniform(1, 18))
            if reviewed > out.now - 5 * M:  # chưa tới lúc có người xét
                status, reviewed = ViolationStatus.PENDING, None
        out.violations[t["id"]] = (status, reviewed)
    # Hàng việc lúc demo luôn có vài cờ chờ xét: ít nhất hai cờ trong ngày cuối.
    recent = [
        t for t in kept if t["started_at"] >= reviewed_before and t["id"] not in out.violations
    ]
    pending = sum(s is ViolationStatus.PENDING for s, _ in out.violations.values())
    for t in rng.sample(recent, min(len(recent), max(0, 2 - pending))):
        out.violations[t["id"]] = (ViolationStatus.PENDING, None)


COMPLAINT_SHARE = 0.01
# Loại khiếu nại: (trọng số, khả năng được chấp nhận, phần Cước xin hoàn, lời Người thuê, tóm tắt).
_COMPLAINTS: dict[ComplaintCategory, tuple[int, float, float, tuple[str, ...], str]] = {
    ComplaintCategory.GPS_ROUTE: (
        35,
        0.7,
        0.5,
        (
            "Tôi đi thẳng từ bãi này sang bãi kia mà bị tính quãng đường dài gấp đôi.",
            "Bản đồ chuyến đi vẽ tuyến vòng, tôi không đi đường đó.",
        ),
        "Người thuê cho rằng quãng đường bị tính dư do tuyến GPS lệch.",
    ),
    ComplaintCategory.WRONG_TIME: (
        20,
        0.6,
        0.3,
        (
            "Tôi đã khóa xe nhưng đồng hồ vẫn chạy thêm vài phút.",
            "Bị tính dư thời gian so với lúc tôi trả xe.",
        ),
        "Người thuê cho rằng thời gian thuê bị tính dài hơn thực tế.",
    ),
    ComplaintCategory.BROKEN_MID_TRIP: (
        15,
        0.8,
        0.8,
        (
            "Xe tắt máy giữa đường, tôi phải dắt về bãi.",
            "Phanh có vấn đề giữa chuyến nên tôi phải dừng và đi bộ.",
        ),
        "Xe gặp sự cố giữa chuyến, người thuê xin hoàn phần cước.",
    ),
    ComplaintCategory.CANNOT_END: (
        15,
        0.7,
        0.4,
        (
            "Đỗ đúng bãi mà ứng dụng báo ngoài bãi, thử mấy lần mới trả được xe.",
            "Không kết thúc chuyến được, phải chờ gần mười phút.",
        ),
        "Người thuê không trả xe được ngay dù đã ở trong bãi.",
    ),
    ComplaintCategory.DOUBLE_CHARGE: (
        5,
        0.9,
        1.0,
        ("Ví bị trừ hai lần cho cùng một chuyến.",),
        "Người thuê báo bị trừ tiền hai lần cho một chuyến.",
    ),
    ComplaintCategory.OTHER: (
        10,
        0.3,
        0.5,
        ("Cước lần này cao hơn mọi khi dù tôi đi cùng quãng.",),
        "Người thuê thắc mắc cước cao hơn thường lệ, chưa rõ nguyên nhân.",
    ),
}


def _complaints(out: OpsPlan, kept: list[dict[str, Any]], rng: random.Random) -> None:
    """Khiếu nại Cước của Người thuê và quyết định của Quản trị viên (luồng số riêng)."""
    now = out.now
    cats = list(_COMPLAINTS)
    weights = [_COMPLAINTS[c][0] for c in cats]

    def make(t: dict[str, Any], created: datetime, decided: datetime | None) -> ComplaintPlan:
        cat = rng.choices(cats, weights=weights)[0]
        _, accept_p, share, contents, summary = _COMPLAINTS[cat]
        status, refund = ComplaintStatus.PENDING, None
        if decided is not None:
            accepted = rng.random() < accept_p
            status = ComplaintStatus.ACCEPTED if accepted else ComplaintStatus.REJECTED
            refund = rng.choice((1.0, 1.0, 0.5)) if accepted else 0.0
        return ComplaintPlan(
            key=f"complaint:{t['id']}",
            trip=t["id"],
            renter=t["renter_id"],
            category=cat,
            content=rng.choice(contents),
            summary=summary,
            requested_share=share,
            status=status,
            refund_share=refund,
            created=created,
            decided=decided,
        )

    for t in kept:
        if rng.random() >= COMPLAINT_SHARE:
            continue
        created = t["ended_at"] + timedelta(hours=rng.uniform(0.5, 30))
        decided = created + timedelta(hours=rng.uniform(3, 60))
        if created >= now - 10 * M:
            continue
        out.complaints.append(make(t, created, decided if decided <= now - 10 * M else None))
    # Một khiếu nại chờ đã năm ngày: hàng việc của Quản trị viên luôn có việc tồn.
    taken = {c.trip for c in out.complaints}
    old = [
        t
        for t in kept
        if now - 5 * D - 6 * H <= t["ended_at"] <= now - 5 * D and t["id"] not in taken
    ]
    if old:
        t = rng.choice(old)
        out.complaints.append(make(t, t["ended_at"] + timedelta(hours=rng.uniform(0.5, 2)), None))


def _vehicle_now(
    out: OpsPlan,
    specs: dict[str, Spec],
    by_code: dict[str, list[dict[str, Any]]],
    low: str,
    offline: str,
    offline_since: datetime,
) -> None:
    for code, spec in specs.items():
        out.last_seen[code] = offline_since if code == offline else out.now
        trips = by_code.get(code, [])
        # Trình sinh điều Xe về bãi nhà mỗi đêm; Chuyến hôm nay (chép tuần trước) dời Xe đi.
        today_trips = [t for t in trips if "copy_of" in t]
        out.station[code] = today_trips[-1]["end_station"] if today_trips else spec.station
        if spec.vtype is VehicleType.BIKE:
            continue
        last = trips[-1]["battery_end"] if trips else None
        # Pin dưới 70% coi như đã sạc (trình sinh sạc đêm), kể cả Chuyến hôm nay: chỉ Xe gài sẵn
        # mới ở trạng thái pin yếu.
        out.battery[code] = 100 if last is None or last < 70 else int(last)
    out.battery[low] = LOW_BATTERY_NOW


# ---------- Lịch sử trạng thái ----------

_ORDER = {  # cùng thời điểm: kết thúc trước, bắt đầu sau
    VehicleStatus.AVAILABLE: 0,
    VehicleStatus.RESERVED: 1,
    VehicleStatus.IN_TRIP: 2,
    VehicleStatus.LOW_BATTERY: 3,
    VehicleStatus.OFFLINE: 4,
    VehicleStatus.MAINTENANCE: 5,
}


def status_rows(p: OpsPlan) -> list[tuple[str, datetime, VehicleStatus, VehicleStatus | None]]:
    """Dòng `vehicle_status_history` (mã Xe, lúc, trạng thái, trạng thái trước), theo thời gian."""
    events: dict[str, list[tuple[datetime, VehicleStatus]]] = defaultdict(list)
    used = {
        r.key.removeprefix("used:"): r for r in p.reservations if r.status is ReservationStatus.USED
    }
    for t in p.trips:
        code = t["vehicle_code"]
        r = used.get(str(t["id"]))
        if r is not None:
            events[code].append((r.created, VehicleStatus.RESERVED))
        events[code].append((t["started_at"], VehicleStatus.IN_TRIP))
        events[code].append((t["ended_at"], VehicleStatus.AVAILABLE))
    for r in p.reservations:
        if r.status is not ReservationStatus.USED:
            events[r.code].append((r.created, VehicleStatus.RESERVED))
            events[r.code].append((r.ended, VehicleStatus.AVAILABLE))
    for code, a, b, _ in p.maintenance:
        events[code].append((a, VehicleStatus.MAINTENANCE))
        if b <= p.now:
            events[code].append((b, VehicleStatus.AVAILABLE))
    for e in p.episodes:
        events[e.code].append((e.start, e.status))
        if e.end is not None:
            events[e.code].append((e.end, VehicleStatus.AVAILABLE))
    rows = []
    for code in sorted(fleet_specs()):
        # Trạng thái lúc đầu cửa sổ: sự kiện trước mốc đó (bảo trì bắt đầu sớm hơn, Đặt giữ ngay
        # trước Chuyến đầu) chỉ đổi trạng thái đầu, không thành dòng riêng.
        seq = sorted(events.get(code, []), key=lambda e: (e[0], _ORDER[e[1]]))
        first = VehicleStatus.AVAILABLE
        for at, status in seq:
            if at <= p.window_start:
                first = status
        rows.append((code, p.window_start, first, None))
        prev: VehicleStatus | None = first
        for at, status in seq:
            if at <= p.window_start or at > p.now or status == prev:
                continue
            rows.append((code, at, status, prev))
            prev = status
    return rows


# ---------- Ghi CSDL ----------


def _val(x: Any) -> Any:
    if isinstance(x, uuid.UUID):
        return str(x)
    if isinstance(x, datetime):
        return x.isoformat()
    return x


async def write(
    session: AsyncSession,
    p: OpsPlan,
    *,
    key: str,
    vehicles: dict[str, uuid.UUID],
    users: dict[uuid.UUID, uuid.UUID],
    trip_ids: dict[uuid.UUID, uuid.UUID],
    staff: uuid.UUID,
) -> dict[str, int]:
    """Ghi phần vận hành. `users`, `trip_ids` đổi id lịch sử sang id thật; `staff` là nhân viên
    nhận việc, xét cờ."""

    def sid(kind: str, k: str) -> uuid.UUID:
        return seed_uuid(kind, f"{key}:{k}")

    counts: dict[str, int] = {}

    # Phiếu Báo hỏng và lịch sử sửa phiếu.
    reports, changes = [], []
    report_id: dict[str, uuid.UUID] = {}
    for d in p.damages:
        rid = sid("damage", d.key)
        report_id[d.key] = rid
        reporter = users[d.reporter] if d.reporter else staff
        updated = d.closed or d.claimed or d.created
        reports.append(
            {
                "id": rid,
                "vehicle_id": vehicles[d.code],
                "trip_id": trip_ids.get(d.trip) if d.trip else None,
                "reporter_id": reporter,
                "description": d.description,
                "category": d.category,
                "severity": d.severity if d.claimed else None,
                "status": d.status.value,
                "assignee_id": staff if d.claimed else None,
                "created_at": d.created,
                "claimed_at": d.claimed,
                "updated_at": updated,
                "closed_at": d.closed,
            }
        )
        if d.claimed is not None:
            ch: dict[str, Any] = {
                "assignee_id": {"from": None, "to": _val(staff)},
                "claimed_at": {"from": None, "to": _val(d.claimed)},
                "status": {"from": "new", "to": "in_progress"},
            }
            if d.severity:
                ch["severity"] = {"from": None, "to": d.severity}
            changes.append(
                {
                    "id": sid("damage_change", f"{d.key}:claim"),
                    "report_id": rid,
                    "actor_id": staff,
                    "at": d.claimed,
                    "changes": ch,
                }  # fmt: skip
            )
        if d.closed is not None:
            changes.append(
                {
                    "id": sid("damage_change", f"{d.key}:close"),
                    "report_id": rid,
                    "actor_id": staff,
                    "at": d.closed,
                    "changes": {
                        "status": {"from": "in_progress", "to": "resolved"},
                        "closed_at": {"from": None, "to": _val(d.closed)},
                    },
                }
            )
    if reports:
        await session.execute(insert(DamageReport), reports)
    if changes:
        await session.execute(insert(DamageReportChange), changes)
    counts["damage_report"] = len(reports)

    periods = []
    for i, (code, a, b, dkey) in enumerate(p.maintenance):
        periods.append(
            {
                "id": sid("maintenance", f"{code}:{i}"),
                "vehicle_id": vehicles[code],
                "started_at": a,
                "ended_at": b if b <= p.now else None,
                "started_by": staff,
                "ended_by": staff if b <= p.now else None,
                "note": f"damage:{report_id[dkey]}" if dkey in report_id else None,
            }
        )
    if periods:
        await session.execute(insert(MaintenancePeriod), periods)
    counts["maintenance_period"] = len(periods)

    commands = [
        {
            "id": sid("command", c.key),
            "vehicle_id": vehicles[c.code],
            "kind": c.kind.value,
            "purpose": c.purpose.value,
            "requested_by": users.get(c.renter) if c.renter else None,
            "status": c.status.value,
            "sent_at": c.sent,
            "deadline_at": c.sent + COMMAND_DEADLINE,
            "acked_at": c.acked,
        }
        for c in p.commands
    ]
    for i in range(0, len(commands), _CHUNK):
        await session.execute(insert(VehicleCommand), commands[i : i + _CHUNK])
    counts["vehicle_command"] = len(commands)

    reservations = [
        {
            "id": sid("reservation", r.key),
            "renter_id": users[r.renter],
            "vehicle_id": vehicles[r.code],
            "status": r.status.value,
            "created_at": r.created,
            "expires_at": r.created + RESERVATION_HOLD,
            "ended_at": r.ended,
        }
        for r in p.reservations
    ]
    if reservations:
        await session.execute(insert(Reservation), reservations)
    counts["reservation"] = len(reservations)

    srows = status_rows(p)
    rows = [
        {
            "id": sid("status", f"{code}:{i}"),
            "vehicle_id": vehicles[code],
            "status": status.value,
            "prev_status": prev.value if prev else None,
            "changed_at": at,
        }
        for i, (code, at, status, prev) in enumerate(srows)
    ]
    for i in range(0, len(rows), _CHUNK):
        await session.execute(insert(VehicleStatusHistory), rows[i : i + _CHUNK])
    counts["vehicle_status_history"] = len(rows)

    # Trạng thái lúc này: bãi, pin, lần nghe cuối; rồi để `recompute_status` tự suy ra (AD-7).
    final = {code: status for code, _, status, _ in srows}
    geom = cast(Station.location, Geometry)
    stations = {
        name: (sid_, lon, lat)
        for sid_, name, lon, lat in (
            await session.execute(
                select(Station.id, Station.name, func.ST_X(geom), func.ST_Y(geom))
            )
        ).all()
    }
    fleet = fleet_specs()
    for v in (await session.execute(select(Vehicle))).scalars():
        if v.code not in fleet:  # Xe thêm tay, thiết bị thật: không đụng
            continue
        if (at := stations.get(p.station.get(v.code, ""))) is not None:
            v.station_id = at[0]
            v.last_location = WKTElement(f"POINT({at[1]} {at[2]})", srid=4326)
        if v.code in p.battery:
            v.battery_pct = p.battery[v.code]
        v.last_seen_at = p.last_seen.get(v.code, p.now)
        # Xe có từ trước lịch sử (ngày thêm của trình sinh), không phải lúc nạp danh mục.
        if v.code in p.added and p.added[v.code] < v.added_at:
            v.added_at = p.added[v.code]
        v.lock_state = LockState.LOCKED.value
        v.speed_kmh = 0.0
        # Ghi thẳng trạng thái cuối của lịch sử mẫu (ngoại lệ của AD-7, chỉ ở seed) để
        # `recompute_status` bên dưới chỉ thêm dòng lịch sử khi suy ra khác.
        if v.code in final:
            v.status = final[v.code].value
    await session.flush()
    # Suy lại theo đúng `now` của kế hoạch: lệnh chạy cả phút, không để Xe thành mất kết nối.
    prev = clock._now
    clock.set_clock(clock.FakeClock(p.now))
    try:
        for code in sorted(fleet):
            await fleet_status.recompute_status(session, vehicles[code])
    finally:
        clock.set_clock(prev)
    return counts
