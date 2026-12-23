"""Lượt chạy khách mô phỏng (NPC): khách ảo thuê Xe ảo qua đúng nghiệp vụ mà app Người thuê gọi.

- Mỗi khách là một tài khoản Người thuê thật trong CSDL, nhận ra bằng khóa (`npc_marks`), đi qua các
  trạng thái: đến → đi bộ → mở khóa → đang đi → trả xe → xong; hoặc bỏ đi vì hết xe, hoặc lỗi.
- Mở khóa và trả xe gọi `rides.unlock`, `rides.end`, nên bản đồ, Chuyến, Việc cần làm tự cập nhật.
  Xe chạy theo Tuyến gợi ý của Chuyến (`simcontrol.mqtt` đã gửi khi Chuyến bắt đầu).
- Không gọi AI: lượt Ảnh đội mũ ghi thẳng vào bảng, không qua `trips.photos` (mỗi lần gọi mất tiền).
- Một tiến trình một lượt chạy (AD-1), giữ trong bộ nhớ. Đồng hồ kịch bản chạy nhanh `pace` lần; mọi
  mốc ghi CSDL vẫn là giờ thật. Mỗi giây `tick` đẩy từng khách tới hạn đi một bước, mỗi bước vài
  giao dịch ngắn, tối đa `MAX_STEPS` bước cùng lúc để web còn kết nối CSDL.
- Lượt "lai rai" không có khung giờ: giữ vài người luôn đang đi tới khi bấm dừng (`_invite`), bấm
  dừng thì xe đang đi được tua nhanh về bãi.
- api khởi động lại giữa chừng: `recover` nhận các Chuyến còn mở và đưa về bãi đích.
"""

import asyncio
import logging
import math
import random
import uuid
from collections import Counter, deque
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import StrEnum
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.core.enums import (
    AccountStatus,
    CommandKind,
    CommandPurpose,
    CommandStatus,
    PhotoKind,
    PhotoVerdict,
    RenterKind,
    UnlockRefusal,
    UserRole,
    VehicleStatus,
    VehicleType,
    WalletTxnKind,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.modules.accounts.models import UserAccount
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import service as catalog_service
from app.modules.catalog.models import Station
from app.modules.discovery import service as discovery
from app.modules.fleet import commands, parking, positions
from app.modules.fleet import status as fleet_status
from app.modules.fleet.models import DrivingEvent, Vehicle, VehicleCommand
from app.modules.maintenance.models import DamageReport
from app.modules.simcontrol import npc_model as model
from app.modules.simcontrol import service
from app.modules.simcontrol.npc_marks import is_npc_id, npc_uuid
from app.modules.simcontrol.npc_model import NpcScenario
from app.modules.simcontrol.service import Scenario
from app.modules.support.models import Notification
from app.modules.trips import photos, rides
from app.modules.trips.models import HelmetCheck, Reservation, Trip, TripPhoto, UnlockPlan
from app.modules.wallet import service as wallet
from app.modules.wallet.models import Complaint, Wallet, WalletTxn

log = logging.getLogger(__name__)

ACCOUNTS = 40
TOPUP_TO = 500_000
TICK_S = 1.0
MAX_STEPS = 6
EVENTS_MAX = 30
UNLOCK_TRIES = 3
RETURN_TRIES = 12
STEP_ERRORS = 5
# Không có khách nào đang đi thì đồng hồ kịch bản chạy nhanh thêm từng này lần tới khách kế tiếp.
IDLE_SPEEDUP = 6
RETRY = timedelta(seconds=5)
# Lượt lai rai chạy đúng tốc độ thật; Xe báo vị trí mỗi 2 giây (`dense`) để chấm trượt liền mạch.
STEADY_PACE = 1
# Giây trung bình giữa hai khách: lúc còn vắng, và lúc đã đủ người đang đi.
STEADY_GAP_LOW, STEADY_GAP = 6.0, 40.0
STEADY_TIDY = timedelta(minutes=5)
_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ACK_GRACE = timedelta(seconds=10)
FALL_PAUSE = timedelta(seconds=10)
# Xe đứng yên ngoài bãi đích lâu chừng này sau khi đã gửi đường: lệnh lạc (Trình giả lập vừa khởi
# động lại), gửi lại đường.
STALL = timedelta(seconds=20)
RESEND_MAX = 5
# Tốc độ chạy thường của Xe ảo (km/h, `simulator/sim/vehicle.py`), Xe chậm nhất bằng 0,9 lần.
CRUISE_KMH = {"e_scooter": 13.0, "e_bike": 17.0, "bike": 12.0}
SLOWEST = 0.9
_RETRY_UNLOCK = frozenset({"VEHICLE_UNAVAILABLE", "COMMAND_PENDING"})
_RETRY_REASONS = frozenset({UnlockRefusal.BATTERY_LOW.value, UnlockRefusal.MAJOR_DAMAGE_OPEN.value})
_RETRY_END = frozenset(
    {"OUTSIDE_STATION", "LOCATION_STALE", "IN_NO_PARKING_ZONE", "COMMAND_PENDING"}
)

Sm = async_sessionmaker[AsyncSession]


class RunStatus(StrEnum):
    IDLE = "idle"
    RUNNING = "running"
    DRAINING = "draining"  # hết nhận khách, chờ các Chuyến còn mở về bãi
    DONE = "done"


class NpcEventKind(StrEnum):
    ARRIVE = "arrive"
    UNLOCK = "unlock"
    RETURN = "return"
    WALK = "walk"
    LOST = "lost"
    FAILED = "failed"


class NpcState(StrEnum):
    ARRIVED = "arrived"
    WALKING = "walking"
    UNLOCKING = "unlocking"
    RIDING = "riding"
    RETURNING = "returning"
    DONE = "done"
    LOST = "lost"
    FAILED = "failed"


_ENDED = frozenset({NpcState.DONE, NpcState.LOST, NpcState.FAILED})


@dataclass(frozen=True, slots=True)
class StationRef:
    id: uuid.UUID
    name: str
    lon: float
    lat: float


@dataclass(frozen=True, slots=True)
class Account:
    user: CurrentUser
    label: str


@dataclass(slots=True)
class RunEvent:
    id: int
    at: float  # giờ của kịch bản
    kind: NpcEventKind
    renter: str | None
    station: str
    to_station: str | None = None
    vehicle_id: uuid.UUID | None = None
    vehicle_code: str | None = None
    trip_id: uuid.UUID | None = None


@dataclass(slots=True)
class StationTally:
    arrived: int = 0
    served: int = 0
    walked_away: int = 0
    lost: int = 0


@dataclass(eq=False, slots=True)
class Npc:
    arrival: model.Arrival
    account: Account | None
    rng: random.Random
    at: str  # bãi khách đang đứng, hoặc bãi lấy Xe
    dest: str
    next_at: datetime
    state: NpcState = NpcState.ARRIVED
    busy: bool = False
    errors: int = 0
    tries: int = 0
    refused: set[str] = field(default_factory=set)
    walked: bool = False
    vehicle_id: uuid.UUID | None = None
    vehicle_code: str | None = None
    vehicle_kind: str = ""
    command_id: uuid.UUID | None = None
    trip_id: uuid.UUID | None = None
    metres: float = 0.0
    eta: datetime | None = None
    check_from: datetime | None = None
    resume_at: datetime | None = None
    rerouted: bool = False
    went_at: datetime | None = None  # lần gửi đường gần nhất
    resent: int = 0
    hurry: bool = False  # bấm dừng lượt lai rai: tua nhanh về bãi
    moments: list[tuple[datetime, str]] = field(default_factory=list)


class Run:
    """Một lượt chạy. `code` trống là lượt chỉ dọn các Chuyến còn mở sau khi api khởi động lại."""

    def __init__(
        self,
        sm: Sm,
        *,
        code: NpcScenario | None,
        pace: int,
        seed: int,
        hold_back: int,
        stations: dict[str, StationRef],
        accounts: list[Account],
        arrivals: list[model.Arrival] | None = None,
        expected_lost: model.Range | None = None,
        interrupted: bool = False,
    ) -> None:
        self.sm = sm
        self.code = code
        self.spec = model.SCENARIOS[code] if code is not None else None
        self.pace = pace
        self.seed = seed
        self.hold_back = hold_back
        self.stations = stations
        self.expected_lost = expected_lost
        self.interrupted = interrupted
        self.started_at = clock.now()
        self.status = RunStatus.RUNNING if code is not None else RunStatus.DRAINING
        self.start = self.spec.start if self.spec else 0.0
        self.until = self.spec.end if self.spec else 0.0  # sau mốc này không nhận khách nữa
        self.endless = self.spec is not None and self.spec.endless
        if self.endless:  # đồng hồ là giờ thật
            at = self.started_at.astimezone(_TZ)
            self.start, self.until = at.hour + at.minute / 60 + at.second / 3600, math.inf
        self._guests = random.Random(f"lai-rai:{seed}")
        self._next_guest = self.started_at
        self._next_tidy = self.started_at + STEADY_TIDY
        self._retired: Counter[NpcState] = Counter()  # khách đã xong, bỏ khỏi `npcs`
        self.ended_t: float | None = None
        self.skipping = False
        self._skipped = 0.0  # số giờ đã tua qua lúc vắng khách
        self._ticked_at = self.started_at
        self.npcs: list[Npc] = []
        self.adopted: list[Npc] = []
        self.arrived_at: list[float] = []
        self.tally = {name: StationTally() for name in stations}
        self.events: deque[RunEvent] = deque(maxlen=EVENTS_MAX)
        self.served = 0
        self.walked = 0
        self._arrivals = deque(arrivals or [])
        self._pool = deque(accounts)
        self._claimed: set[uuid.UUID] = set()
        self._n_events = 0
        self._sem = asyncio.Semaphore(MAX_STEPS)
        self._tasks: set[asyncio.Task[None]] = set()
        self._loop: asyncio.Task[None] | None = None

    # --- đồng hồ và số đếm ---

    @property
    def active(self) -> bool:
        return self.status in (RunStatus.RUNNING, RunStatus.DRAINING)

    def t(self) -> float:
        """Giờ của kịch bản lúc này."""
        if self.ended_t is not None:
            return self.ended_t
        real = (clock.now() - self.started_at).total_seconds()
        return self.start + real * (1 if self.endless else self.pace) / 3600 + self._skipped

    def _skip_idle(self, now: datetime) -> None:
        """Vắng khách khi đang tua nhanh: đẩy đồng hồ tới gần khách kế tiếp (hết khách thì cuối
        khung giờ), không bao giờ vượt qua. Không ai đang đi nên không Chuyến nào bị ảnh hưởng."""
        seconds, self._ticked_at = (now - self._ticked_at).total_seconds(), now
        self.skipping = False
        # Xe của lượt trước đang về bãi không tính: đồng hồ của lượt này không ảnh hưởng tới Xe đó.
        waiting = any(n.state not in _ENDED for n in self.npcs)
        if self.endless or self.pace <= 1 or self.status != RunStatus.RUNNING or waiting:
            return
        target = min(self._arrivals[0].t, self.until) if self._arrivals else self.until
        gap = target - self.t()
        if gap > 0:
            self._skipped += min(gap, seconds * self.pace * (IDLE_SPEEDUP - 1) / 3600)
            self.skipping = True

    def _anyone(self) -> bool:
        return any(n.state not in _ENDED for n in (*self.npcs, *self.adopted))

    def count(self, *states: NpcState) -> int:
        return sum(n.state in states for n in self.npcs) + sum(self._retired[s] for s in states)

    @property
    def arrived(self) -> int:
        return len(self.npcs) + self._retired.total()

    def pending_adopted(self) -> int:
        """Chuyến nhận lại từ lượt trước còn chưa về bãi."""
        return sum(n.state not in _ENDED for n in self.adopted)

    def stop(self) -> None:
        """Thôi nhận khách mới; khách đang đi vẫn đi hết Chuyến."""
        if self.status == RunStatus.RUNNING:
            self.until = min(self.until, self.t())
            self._arrivals.clear()
            self.skipping = False
            self.status = RunStatus.DRAINING
            if self.endless:
                # Chuyến liên cơ sở còn cả chục phút: tua nhanh để người bấm dừng khỏi chờ.
                self.pace = service.PACE_FAST
                for n in (*self.npcs, *self.adopted):
                    n.hurry = n.state not in _ENDED

    # --- vòng chính ---

    def begin(self) -> None:
        self._loop = asyncio.create_task(self._run())

    async def _run(self) -> None:
        while self.active:
            try:
                await self.tick()
            except Exception:
                log.exception("npc tick failed")
            await asyncio.sleep(TICK_S)

    def cancel(self) -> None:
        for t in (self._loop, *self._tasks):
            if t is not None:
                t.cancel()

    async def tick(self, *, wait: bool = False) -> None:
        """Nhận khách tới giờ rồi đẩy mỗi khách tới hạn một bước. `wait` chờ các bước xong (kiểm
        thử); chạy thật thì không, để một bước chậm không chặn khách khác."""
        now = clock.now()
        self._skip_idle(now)
        t = self.t()
        while self._arrivals and self._arrivals[0].t <= min(t, self.until):
            self._admit(self._arrivals.popleft(), now)
        if self.endless and self.status == RunStatus.RUNNING:
            await self._keep_going(now)
        if self.status == RunStatus.RUNNING and t >= self.until:
            self.status = RunStatus.DRAINING
        for n in (*self.npcs, *self.adopted):
            due = n.next_at <= now or (n.hurry and n.state == NpcState.RIDING)
            if n.state not in _ENDED and not n.busy and due:
                n.busy = True
                task = asyncio.create_task(self._step(n))
                self._tasks.add(task)
                task.add_done_callback(self._tasks.discard)
        if wait and self._tasks:
            await asyncio.gather(*self._tasks)
        if self.status != RunStatus.RUNNING or any(n.state not in _ENDED for n in self.npcs):
            self.skipping = False
        if self.status == RunStatus.DRAINING and not self._anyone():
            self.ended_t = t
            self.status = RunStatus.DONE
            log.info("npc run done", extra={"scenario": self.code, "arrived": self.arrived})

    async def _keep_going(self, now: datetime) -> None:
        """Lượt lai rai: mời khách kế tiếp khi tới giờ; định kỳ nạp Ví và nhận lại Chuyến lỗi dở."""
        for n in [n for n in self.npcs if n.state in _ENDED and not n.busy]:
            self.npcs.remove(n)
            self._retired[n.state] += 1
        if now >= self._next_tidy:
            self._next_tidy = now + STEADY_TIDY
            await self._tidy()
        if now < self._next_guest:
            return
        # Chuyến dở của lượt trước đang về bãi không tính, để bật lên là có khách mới ngay.
        live = [n for n in self.npcs if n.state not in _ENDED]
        gap = STEADY_GAP_LOW if len(live) < model.STEADY_LOW else STEADY_GAP
        self._next_guest = now + timedelta(seconds=min(self._guests.expovariate(1 / gap), 3 * gap))
        if len(live) >= model.STEADY_HIGH or not self._pool:
            return
        async with self.sm() as s, s.begin():
            fleet = await free_fleet(s)
            closed = {
                x.name
                for x in self.stations.values()
                if await catalog_service.in_no_parking_zone(s, x.lon, x.lat)
            }
        units = [u for vid, u in fleet.items() if vid not in self._claimed]
        offers = {
            name: model.steady_offer((u for u in units if u.station == name), self.hold_back)
            for name in self.stations
        }
        p = model.profile()
        away = sum(p.inter(n.arrival.origin, n.dest) for n in live)
        guest = model.next_guest(
            self.t(),
            offers,
            Counter(u.station for u in fleet.values()),
            self._guests,
            inter_ok=away < model.STEADY_INTER,
            closed=closed,
        )
        if guest is not None and self.status == RunStatus.RUNNING:
            self._admit(guest, now)

    async def _tidy(self) -> None:
        live = [n for n in (*self.npcs, *self.adopted) if n.state not in _ENDED]
        holding = {n.account.user.id for n in live if n.account is not None}
        async with self.sm() as s, s.begin():
            await _top_up(s, list(self._pool))
            left = await _open_trips(s, self.stations, self.pace)
        self.adopted = [n for n in self.adopted if n.state not in _ENDED]
        self.adopted += [n for n in left if n.account and n.account.user.id not in holding]

    def _admit(self, a: model.Arrival, now: datetime) -> None:
        n = Npc(
            arrival=a,
            account=self._pool.popleft() if self._pool else None,
            rng=random.Random(f"{a.key}:di"),
            at=a.origin,
            dest=a.dest,
            next_at=now,
        )
        self.npcs.append(n)
        if not self.endless:
            self.arrived_at.append(a.t)
        self.tally[a.origin].arrived += 1
        self._log(n, NpcEventKind.ARRIVE, at=a.t)

    async def _step(self, n: Npc) -> None:
        try:
            async with self._sem:
                await _STEPS[n.state](self, n)
        except Exception:
            log.exception("npc step failed", extra={"state": n.state, "code": n.vehicle_code})
            n.errors += 1
            # Đang giữ Chuyến thì thử lại vài lần, để không bỏ Xe giữa đường vì một lỗi thoáng qua.
            if n.trip_id is not None and n.errors < STEP_ERRORS:
                n.next_at = clock.now() + RETRY
            else:
                await self._fail(n, "error")
        finally:
            n.busy = False

    def _log(
        self,
        n: Npc,
        kind: NpcEventKind,
        *,
        station: str | None = None,
        to: str | None = None,
        at: float | None = None,
    ) -> None:
        self._n_events += 1
        self.events.append(
            RunEvent(
                id=self._n_events,
                at=self.t() if at is None else at,
                kind=kind,
                renter=n.account.label if n.account else None,
                station=station or n.at,
                to_station=n.dest if to is None else to,
                vehicle_id=n.vehicle_id,
                vehicle_code=n.vehicle_code,
                trip_id=n.trip_id,
            )
        )

    # --- kết thúc một khách ---

    def _release(self, n: Npc, *, vehicle: bool = True) -> None:
        if vehicle and n.vehicle_id is not None:
            self._claimed.discard(n.vehicle_id)
        if n.account is not None and n not in self.adopted:
            self._pool.append(n.account)

    def _lose(self, n: Npc) -> None:
        n.state = NpcState.LOST
        n.vehicle_id = n.vehicle_code = None
        if self.endless:
            # Xe vừa bị người khác lấy, không phải bãi thiếu xe: bản đồ không báo đỏ.
            self._release(n)
            return
        tally = self.tally[n.arrival.origin]
        tally.lost += 1
        if n.walked:  # đã đi bộ sang bãi khác mà vẫn không có Xe: chỉ tính là bỏ đi
            tally.walked_away -= 1
        self._log(n, NpcEventKind.LOST)
        self._release(n)

    async def _fail(self, n: Npc, reason: str) -> None:
        """Lỗi kỹ thuật, tách khỏi khách bỏ đi vì hết xe. Chuyến còn mở thì tài khoản và Xe không
        dùng lại; lượt chạy sau hoặc nút xóa Chuyến mô phỏng sẽ dọn."""
        n.state = NpcState.FAILED
        log.warning("npc failed", extra={"reason": reason, "code": n.vehicle_code})
        self._log(n, NpcEventKind.FAILED)
        if n.trip_id is None:
            if n.command_id is not None:
                await self._scenario(n, Scenario.PACE, {"factor": 1})
            self._release(n)

    async def _scenario(self, n: Npc, scenario: Scenario, params: dict[str, object]) -> bool:
        assert n.vehicle_code is not None
        try:
            async with self.sm() as s:
                await service.send_scenario(s, scenario, n.vehicle_code, params)
        except AppError as e:
            log.warning(
                "npc scenario skipped",
                extra={"code": n.vehicle_code, "scenario": scenario.value, "err": e.code},
            )
            return False
        return True

    # --- các bước ---

    async def _arrive(self, n: Npc) -> None:
        if n.account is None:
            await self._fail(n, "no_account")
            return
        async with self.sm() as s, s.begin():
            fleet = await free_fleet(s)
        # Từ đây tới lúc giữ Xe không có `await`, nên hai khách không chọn trùng một Xe.
        units = [
            u
            for vid, u in fleet.items()
            if vid not in self._claimed and u.code not in n.refused and u.station in self.stations
        ]
        offer = model.steady_offer if self.endless else model.offered
        got = model.choose(
            n.arrival,
            lambda name: offer((u for u in units if u.station == name), self.hold_back),
            n.rng,
            at=n.at,
        )
        if got is None:
            self._lose(n)
            return
        n.vehicle_id = next(vid for vid, u in fleet.items() if u is got.unit)
        n.vehicle_code, n.vehicle_kind = got.unit.code, got.unit.kind
        self._claimed.add(n.vehicle_id)
        now = clock.now()
        if got.walked_m > 0:
            if not n.walked:
                n.walked = True
                self.walked += 1
                self.tally[n.arrival.origin].walked_away += 1
            self._log(n, NpcEventKind.WALK, to=got.station)
            n.at = got.station
            n.state = NpcState.WALKING
            n.next_at = now + timedelta(seconds=got.walked_m / model.WALK_M_S / self.pace)
        else:
            n.state = NpcState.UNLOCKING
            n.next_at = now

    async def _walk(self, n: Npc) -> None:
        n.state = NpcState.UNLOCKING
        await self._unlock(n)

    async def _unlock(self, n: Npc) -> None:
        if n.command_id is not None:
            await self._await_trip(n)
            return
        assert n.account is not None and n.vehicle_id is not None and n.vehicle_code is not None
        user = n.account.user
        if not await self._check_route(n):
            await self._fail(n, "no_route")
            return
        try:
            async with self.sm() as s:
                helmet = None
                if n.vehicle_kind == VehicleType.E_BIKE.value:
                    async with s.begin():
                        helmet = await _helmet_pass(s, user.id, n.vehicle_id)
                cmd = await rides.unlock(
                    s,
                    user,
                    code=n.vehicle_code,
                    qr_token=None,
                    destination_station_id=self.stations[n.dest].id,
                    helmet_check_id=helmet,
                )
        except AppError as e:
            reasons = set((e.details or {}).get("reasons", []))
            taken = e.code in _RETRY_UNLOCK or (bool(reasons) and reasons <= _RETRY_REASONS)
            if not taken:
                await self._fail(n, e.code)
                return
            # Người khác vừa lấy mất Xe: chọn lại từ bãi đang đứng.
            self._claimed.discard(n.vehicle_id)
            n.refused.add(n.vehicle_code)
            n.tries += 1
            if n.tries >= UNLOCK_TRIES:
                self._lose(n)
            else:
                n.vehicle_id = n.vehicle_code = None
                n.state = NpcState.ARRIVED
            return
        n.command_id = cmd.command_id
        n.eta = cmd.deadline_at + ACK_GRACE
        # Gửi sau khi đã giữ được Xe, để không tua nhanh Xe vừa bị người khác lấy; Xe chỉ bắt đầu
        # chạy khi Chuyến đã tạo.
        await self._scenario(n, Scenario.PACE, self._pace())

    def _pace(self) -> dict[str, object]:
        return {"factor": self.pace, "dense": True} if self.endless else {"factor": self.pace}

    async def _check_route(self, n: Npc) -> bool:
        """Đi sang Cơ sở khác cần Tuyến gợi ý. Dịch vụ tìm đường không trả lời thì đổi sang bãi có
        tuyến lưu sẵn, không có thì chịu."""
        if not model.profile().inter(n.at, n.dest):
            return True
        assert n.vehicle_id is not None
        st = self.stations[n.dest]
        try:
            async with self.sm() as s, s.begin():
                here = await positions.vehicle_position(s, n.vehicle_id)
                # Kết quả vào `route_cache`, lệnh mở ngay sau đó đọc lại, không gọi ra ngoài nữa.
                if here is not None and await discovery.suggested_route(s, here, (st.lon, st.lat)):
                    return True
        except Exception:
            log.exception("npc route lookup failed")
        other = model.stored_destination(n.at, n.dest, n.vehicle_kind)
        if other is None or other not in self.stations:
            return False
        n.dest = other
        return True

    async def _await_trip(self, n: Npc) -> None:
        assert n.account is not None and n.command_id is not None and n.eta is not None
        async with self.sm() as s:
            got = await rides.unlock_status(s, n.account.user, n.command_id)
            if got.trip_id is not None:
                trip = await s.get(Trip, got.trip_id)
                metres = trip.suggested_route_m if trip is not None else None
        now = clock.now()
        if got.trip_id is None:
            if got.status != CommandStatus.PENDING.value or now > n.eta:
                await self._fail(n, "no_ack")
            else:
                n.next_at = now + timedelta(seconds=TICK_S)
            return
        n.trip_id, n.command_id = got.trip_id, None
        n.metres = float(metres or n.arrival.distance_m)
        n.tries = 0
        n.state = NpcState.RIDING
        self.served += 1
        if not n.walked:
            self.tally[n.arrival.origin].served += 1
        self._log(n, NpcEventKind.UNLOCK)
        n.went_at = now
        travel = self._set_eta(n, now)
        n.moments = [
            (now + travel * part, kind)
            for part, kind in model.driving_events(n.arrival, n.metres, n.rng)
            # Đổ xe sinh việc cho nhân viên; lượt lai rai chỉ để bản đồ sống động.
            if not (self.endless and kind == Scenario.FALL.value)
        ]
        self._next_look(n, now)

    def _set_eta(self, n: Npc, now: datetime) -> timedelta:
        """Đặt mốc chắc chắn tới nơi (Xe chậm nhất) và mốc bắt đầu ngó xem Xe đã tới chưa. Trả thời
        gian đi ở tốc độ thường."""
        metres_s = CRUISE_KMH[n.vehicle_kind] / 3.6 * self.pace
        travel = timedelta(seconds=n.metres / metres_s)
        n.eta = now + travel / SLOWEST + timedelta(seconds=3)
        n.check_from = now + travel * 0.8
        return travel

    def _next_look(self, n: Npc, now: datetime) -> None:
        assert n.check_from is not None
        due = [n.check_from if n.check_from > now else now + RETRY]
        if n.moments:
            due.append(n.moments[0][0])
        n.next_at = min(due)

    async def _ride(self, n: Npc) -> None:
        now = clock.now()
        if n.hurry:
            n.hurry = False
            n.moments = []
            await self._go(n)
            return
        if n.resume_at is not None:
            if now >= n.resume_at:
                n.resume_at = None
                await self._scenario(n, Scenario.RESET, {})
                await self._go(n)
            return
        if n.moments and n.moments[0][0] <= now:
            _, kind = n.moments.pop(0)
            await self._scenario(n, Scenario(kind), {})
            if kind == Scenario.FALL.value:
                # Khách dựng xe, nghỉ một lát rồi đi tiếp; Sự kiện lái còn lại lùi theo.
                n.resume_at = n.next_at = now + FALL_PAUSE
                n.moments = [(at + FALL_PAUSE, k) for at, k in n.moments]
                return
            self._next_look(n, now)
            return
        assert n.eta is not None and n.check_from is not None
        if now < n.check_from:
            self._next_look(n, now)
            return
        inside, stopped = await self._at_destination(n)
        if inside and (stopped or now >= n.eta):
            n.tries = 0
            n.state = NpcState.RETURNING
            await self._return(n)
            return
        stalled = stopped and not inside and n.went_at is not None and now - n.went_at > STALL
        if stalled and n.resent < RESEND_MAX:
            n.resent += 1
            await self._go(n)
            return
        if now >= n.eta:
            n.tries += 1
            if n.tries >= RETURN_TRIES // 2 and not n.rerouted:
                # Không tới nơi (Trình giả lập khởi động lại, lạc tin): gửi lại đường một lần.
                n.rerouted = True
                await self._go(n)
                return
            if n.tries >= RETURN_TRIES:
                # Lần cuối thử trả ở bãi bất kỳ Xe đang đứng.
                n.tries = RETURN_TRIES - 1
                n.state = NpcState.RETURNING
                await self._return(n)
                return
        self._next_look(n, now)

    async def _go(self, n: Npc) -> None:
        """Tua nhanh và gửi lại đường tới bãi đích từ chỗ Xe đang đứng."""
        await self._scenario(n, Scenario.PACE, self._pace())
        await self._scenario(n, Scenario.ROUTE, {"to": n.dest})
        now = clock.now()
        n.tries = 0
        n.went_at = now
        self._set_eta(n, now)
        n.check_from = now + RETRY
        self._next_look(n, now)

    async def _at_destination(self, n: Npc) -> tuple[bool, bool]:
        """(Xe đang trong bãi đích, Xe đã dừng) theo bản tin mới nhất."""
        assert n.vehicle_id is not None
        async with self.sm() as s, s.begin():
            fix = await positions.last_fix(s, n.vehicle_id)
            if fix is None or clock.now() - fix.received_at > rides.STALE_AFTER:
                return False, False
            inside = await catalog_repo.within_station(
                s, self.stations[n.dest].id, fix.lon, fix.lat
            )
            speed = await s.scalar(select(Vehicle.speed_kmh).where(Vehicle.id == n.vehicle_id))
        return inside, (speed or 0.0) < 1.0

    async def _return(self, n: Npc) -> None:
        assert n.account is not None and n.trip_id is not None
        now = clock.now()
        async with self.sm() as s, s.begin():
            trip = await s.get(Trip, n.trip_id)
            ended = trip is None or trip.ended_at is not None
            end_station = trip.end_station_id if trip is not None else None
        if ended:
            await self._finish(n, end_station)
            return
        if n.command_id is None:
            async with self.sm() as s:
                try:
                    n.command_id = (await rides.end(s, n.account.user)).command_id
                except AppError as e:
                    if e.code not in _RETRY_END and e.code != "TRIP_NOT_FOUND":
                        raise
                    await self._again(n, e.code)
                    return
            n.next_at = now + timedelta(seconds=TICK_S)
            return
        async with self.sm() as s:
            status = (await rides.end_status(s, n.account.user, n.command_id)).status
        if status == CommandStatus.FAILED.value:
            n.command_id = None
            await self._again(n, "lock_failed")
        else:
            n.next_at = now + timedelta(seconds=TICK_S)

    async def _again(self, n: Npc, reason: str) -> None:
        n.tries += 1
        if n.tries >= RETURN_TRIES:
            await self._fail(n, reason)
        else:
            n.next_at = clock.now() + RETRY

    async def _finish(self, n: Npc, end_station: uuid.UUID | None) -> None:
        # Về tốc độ thường trước khi nhả Xe cho người khác.
        await self._scenario(n, Scenario.PACE, {"factor": 1})
        n.state = NpcState.DONE
        end = next((s.name for s in self.stations.values() if s.id == end_station), n.dest)
        self._log(n, NpcEventKind.RETURN, station=n.at, to=end)
        self._release(n)


_STEPS: dict[NpcState, Callable[[Run, Npc], Awaitable[None]]] = {
    NpcState.ARRIVED: Run._arrive,
    NpcState.WALKING: Run._walk,
    NpcState.UNLOCKING: Run._unlock,
    NpcState.RIDING: Run._ride,
    NpcState.RETURNING: Run._return,
}


# --- Đọc, ghi CSDL -------------------------------------------------------------------------------


async def free_fleet(session: AsyncSession) -> dict[uuid.UUID, model.Unit]:
    """Xe ảo sẵn sàng (không giữ chỗ, không bảo trì) đang đỗ trong một Bãi, theo vị trí thật."""
    rows = await session.execute(
        select(Vehicle.id, Vehicle.code, Vehicle.vehicle_type, Vehicle.battery_pct, Station.name)
        .join(Station, catalog_service.parked_in_station(Vehicle.last_location))
        .where(Vehicle.status == VehicleStatus.AVAILABLE.value, Vehicle.is_simulated)
        .order_by(Vehicle.code)
    )
    return {
        vid: model.Unit(code, kind, name, None if kind == VehicleType.BIKE.value else battery)
        for vid, code, kind, battery, name in rows.all()
    }


async def _helmet_pass(
    session: AsyncSession, renter_id: uuid.UUID, vehicle_id: uuid.UUID
) -> uuid.UUID:
    """Lượt Ảnh đội mũ đạt của khách mô phỏng: ghi thẳng, không có ảnh, không gọi AI."""
    now = clock.now()
    photo = TripPhoto(
        media_key=f"npc/{uuid.uuid4()}",
        kind=PhotoKind.HELMET.value,
        renter_id=renter_id,
        vehicle_id=vehicle_id,
        verdict=PhotoVerdict.PASS.value,
        ai_meta={"npc": True},
        created_at=now,
        deleted_at=now,
    )
    session.add(photo)
    await session.flush()
    check = HelmetCheck(
        renter_id=renter_id,
        vehicle_id=vehicle_id,
        photo_id=photo.id,
        verdict=PhotoVerdict.PASS.value,
        expires_at=now + photos.HELMET_TTL,
        created_at=now,
    )
    session.add(check)
    await session.flush()
    return check.id


async def ensure_accounts(session: AsyncSession) -> None:
    """Tạo các tài khoản khách mô phỏng còn thiếu. Không có mật khẩu nên không đăng nhập được."""
    have = await session.scalar(
        select(func.count()).select_from(UserAccount).where(is_npc_id(UserAccount.id))
    )
    if int(have or 0) >= ACCOUNTS:
        return
    now = clock.now()
    staff = round(ACCOUNTS * model.profile().staff_share)
    rows = []
    for n in range(1, ACCOUNTS + 1):
        kind = RenterKind.STAFF if n > ACCOUNTS - staff else RenterKind.STUDENT
        domain = "ueh.edu.vn" if kind is RenterKind.STAFF else "st.ueh.edu.vn"
        rows.append(
            {
                "id": npc_uuid(n),
                "email": f"npc{n:03d}.mophong@{domain}",
                "role": UserRole.RENTER.value,
                "renter_kind": kind.value,
                "status": AccountStatus.ACTIVE.value,
                "full_name": f"Khách mô phỏng {n:03d}",
                "activated_at": now,
                "created_at": now,
            }
        )
    await session.execute(insert(UserAccount).values(rows).on_conflict_do_nothing())


async def _top_up(session: AsyncSession, accounts: list[Account]) -> None:
    """Đưa Ví khách mô phỏng về `TOPUP_TO` khi đã vơi quá nửa."""
    for a in accounts:
        b = await wallet.balance_of(session, a.user.id)
        short = TOPUP_TO - b.balance + b.debt
        if short > TOPUP_TO // 2:
            await wallet.apply_txn(
                session, a.user.id, WalletTxnKind.TOPUP, short, f"npc:topup:{uuid.uuid4().hex}"
            )


async def _accounts(session: AsyncSession) -> list[Account]:
    """Tài khoản dùng được: chưa bị khóa, không có Chuyến mở."""
    open_trip = select(Trip.id).where(Trip.renter_id == UserAccount.id, Trip.ended_at.is_(None))
    rows = await session.execute(
        select(UserAccount)
        .where(
            is_npc_id(UserAccount.id),
            UserAccount.status == AccountStatus.ACTIVE.value,
            ~UserAccount.account_locked,
            ~open_trip.exists(),
        )
        .order_by(UserAccount.full_name)
    )
    return [_account(u) for u in rows.scalars()]


def _account(u: UserAccount) -> Account:
    user = CurrentUser(
        id=u.id,
        email=u.email,
        role=UserRole.RENTER,
        renter_kind=u.renter_kind,
        account_locked=u.account_locked,
        token_version=u.token_version,
    )
    return Account(user, u.full_name or u.email)


async def _stations(session: AsyncSession) -> dict[str, StationRef]:
    known = model.profile().stations
    out = {
        s.name: StationRef(s.id, s.name, s.lon, s.lat)
        for s in await catalog_repo.list_stations(session)
        if s.name in known
    }
    if missing := sorted(set(known) - set(out)):
        raise AppError(
            "NPC_STATION_MISSING",
            "demand history refers to a station that no longer exists",
            status_code=409,
            details={"stations": missing},
        )
    return out


async def _open_trips(
    session: AsyncSession, stations: dict[str, StationRef], pace: int
) -> list[Npc]:
    """Chuyến còn mở của khách mô phỏng từ lượt trước: nhận lại để đưa Xe về bãi đích."""
    rows = (
        await session.execute(
            select(Trip, UserAccount, Vehicle.code, Vehicle.vehicle_type)
            .join(UserAccount, UserAccount.id == Trip.renter_id)
            .join(Vehicle, Vehicle.id == Trip.vehicle_id)
            .where(is_npc_id(Trip.renter_id), Trip.ended_at.is_(None))
        )
    ).all()
    names = {s.id: s.name for s in stations.values()}
    now = clock.now()
    out = []
    for trip, u, code, kind in rows:
        dest = names.get(trip.destination_station_id) if trip.destination_station_id else None
        dest = dest or next(iter(stations))
        metres = float(trip.suggested_route_m or 1000)
        out.append(
            Npc(
                arrival=model.Arrival(0.0, dest, dest, kind, metres, 1.0, True, 1.0, str(trip.id)),
                account=_account(u),
                rng=random.Random(str(trip.id)),
                at=dest,
                dest=dest,
                next_at=now,
                state=NpcState.RIDING,
                vehicle_id=trip.vehicle_id,
                vehicle_code=code,
                vehicle_kind=kind,
                trip_id=trip.id,
                metres=metres,
                # Gửi lại đường ngay ở bước đầu, trừ khi Xe đã đứng ở bãi đích.
                tries=RETURN_TRIES // 2,
                eta=now,
                check_from=now,
            )
        )
    return out


# --- Điều khiển ----------------------------------------------------------------------------------

_sm: Sm | None = None
_run: Run | None = None
_starting = False
_recovered = False


def configure(sm: Sm | None) -> None:
    global _sm
    _sm = sm


def _sessions() -> Sm:
    if _sm is not None:
        return _sm
    from app.core.db import get_sessionmaker

    return get_sessionmaker()


def current() -> Run | None:
    return _run


def _busy() -> bool:
    """Đang có lượt chạy thật. Lượt chỉ đưa Xe về bãi sau khi api khởi động lại thì không cản lượt
    mới: `start` nhận tiếp các Chuyến đó."""
    return _starting or (_run is not None and _run.active and _run.code is not None)


def _active_error() -> AppError:
    return AppError("NPC_RUN_ACTIVE", "a simulated renter run is active", status_code=409)


def _dry_runs(
    code: NpcScenario, seed: int, fleet: list[model.Unit], hold_back: int
) -> tuple[list[model.Arrival], model.Range | None]:
    if model.SCENARIOS[code].endless:
        return [], None
    model.curve(code)  # tính sẵn cho màn hình
    runs = model.replicate(code, fleet, seed=f"{seed}-khô", hold_back=hold_back)
    return model.arrivals(code, seed), model.lost_range(runs)


async def start(
    code: NpcScenario,
    *,
    pace: int = service.PACE_FAST,
    seed: int | None = None,
    hold_back: int = 1,
    autorun: bool = True,
) -> Run:
    global _run, _starting
    if _busy():
        raise _active_error()
    if model.SCENARIOS[code].endless:
        pace = STEADY_PACE
    if not service.current_status().online:
        raise AppError("MQTT_UNAVAILABLE", "simulator is offline", status_code=503)
    _starting = True
    try:
        if _run is not None and _run.active:
            _run.cancel()
        sm = _sessions()
        # Sinh lịch sử mất vài phần mười giây: để ở luồng phụ, không chặn bộ nhận MQTT.
        await asyncio.to_thread(model.profile)
        run_id = uuid.uuid4().hex[:12]
        seed = random.randrange(1, 1_000_000) if seed is None else seed
        async with sm() as s, s.begin():
            stations = await _stations(s)
            await ensure_accounts(s)
            accounts = await _accounts(s)
            for n, a in enumerate(accounts, 1):
                b = await wallet.balance_of(s, a.user.id)
                if (short := TOPUP_TO - b.balance + b.debt) > 0:
                    await wallet.apply_txn(
                        s, a.user.id, WalletTxnKind.TOPUP, short, f"npc:topup:{run_id}:{n}"
                    )
            adopted = await _open_trips(s, stations, pace)
            fleet = list((await free_fleet(s)).values())
        arrivals, lost = await asyncio.to_thread(_dry_runs, code, seed, fleet, hold_back)
        run = Run(
            sm,
            code=code,
            pace=pace,
            seed=seed,
            hold_back=hold_back,
            stations=stations,
            accounts=accounts,
            arrivals=arrivals,
            expected_lost=lost,
        )
        run.adopted = adopted
        # Xe nhận lại của lượt trước vẫn có người đi: khách mới không được lấy.
        run._claimed = {n.vehicle_id for n in adopted if n.vehicle_id is not None}
        _run = run
    finally:
        _starting = False
    log.info("npc run started", extra={"scenario": code.value, "pace": pace, "seed": seed})
    if autorun:
        run.begin()
    return run


def stop() -> Run | None:
    if _run is not None:
        _run.stop()
    return _run


async def recover(sm: Sm, *, autorun: bool = True) -> None:
    """Chạy một lần sau khi nối broker: khách mô phỏng còn đi dở từ trước khi api khởi động lại thì
    đưa về bãi đích. Số đếm của lượt cũ đã mất."""
    global _run, _recovered
    if _recovered or _busy():
        return
    _recovered = True
    async with sm() as s, s.begin():
        left = await s.scalar(
            select(func.count())
            .select_from(Trip)
            .where(is_npc_id(Trip.renter_id), Trip.ended_at.is_(None))
        )
    if not left:
        return
    await asyncio.to_thread(model.profile)
    async with sm() as s, s.begin():
        stations = await _stations(s)
        adopted = await _open_trips(s, stations, service.PACE_FAST)
    if _busy():
        return
    run = Run(
        sm,
        code=None,
        pace=service.PACE_FAST,
        seed=0,
        hold_back=0,
        stations=stations,
        accounts=[],
        interrupted=True,
    )
    run.adopted = adopted
    _run = run
    log.info("npc run recovered", extra={"trips": len(adopted)})
    if autorun:
        run.begin()


def shutdown() -> None:
    """Dừng hẳn khi api tắt hoặc giữa các kiểm thử; Chuyến còn mở để `recover` lần sau lo."""
    global _run, _recovered, _starting
    if _run is not None:
        _run.cancel()
    _run = None
    _starting = _recovered = False


async def cleanup(session: AsyncSession) -> int:
    """Xóa mọi Chuyến của khách mô phỏng và thứ gắn vào, đưa Ví của họ về 0. Giữ tài khoản, bản tin,
    Cảnh báo, lịch sử trạng thái: các dòng đó nói về Xe. Xe ở nguyên chỗ khách để lại. Trả số
    Chuyến đã xóa."""
    global _run, _starting
    if _busy():
        raise _active_error()
    # Giữ chỗ suốt lúc xóa: lượt chạy bắt đầu xen vào thì Chuyến của nó bị xóa dở.
    _starting = True
    try:
        removed, riding = await _remove_trips(session)
        for code in riding:
            # Lệnh khóa không đổi tốc độ: thiếu bước này thì người thuê sau gặp Xe chạy x10.
            try:
                await service.send_scenario(session, Scenario.PACE, code, {"factor": 1})
            except AppError as e:
                log.warning("npc pace reset skipped", extra={"code": code, "err": e.code})
        _run = None
    finally:
        _starting = False
    log.info("npc trips removed", extra={"trips": removed})
    return removed


async def _remove_trips(session: AsyncSession) -> tuple[int, list[str]]:
    """Phần CSDL của `cleanup`: số Chuyến đã xóa và mã những Xe còn đang chạy dở."""
    global _run
    if _run is not None and _run.active:  # lượt chỉ đưa Xe về bãi: sắp xóa Chuyến của nó
        _run.cancel()
        _run = None
    async with session.begin():
        mine = select(Trip.id).where(is_npc_id(Trip.renter_id))
        removed = await session.scalar(
            select(func.count()).select_from(Trip).where(is_npc_id(Trip.renter_id))
        )
        riding = list(
            (
                await session.execute(
                    select(Trip.vehicle_id, Vehicle.code)
                    .join(Vehicle, Vehicle.id == Trip.vehicle_id)
                    .where(is_npc_id(Trip.renter_id), Trip.ended_at.is_(None))
                )
            ).all()
        )
        # Các bảng trỏ vòng vào nhau: cắt liên kết trước rồi mới xóa.
        await session.execute(
            update(Trip).where(is_npc_id(Trip.renter_id)).values(helmet_check_id=None)
        )
        await session.execute(
            update(DamageReport).where(DamageReport.trip_id.in_(mine)).values(trip_id=None)
        )
        npc_commands = select(VehicleCommand.id).where(is_npc_id(VehicleCommand.requested_by))
        for stmt in (
            delete(WalletTxn).where(is_npc_id(WalletTxn.user_id)),
            delete(Complaint).where(
                or_(is_npc_id(Complaint.renter_id), Complaint.trip_id.in_(mine))
            ),
            delete(DrivingEvent).where(DrivingEvent.trip_id.in_(mine)),
            delete(UnlockPlan).where(UnlockPlan.command_id.in_(npc_commands)),
            delete(HelmetCheck).where(is_npc_id(HelmetCheck.renter_id)),
            delete(TripPhoto).where(is_npc_id(TripPhoto.renter_id)),
            delete(Trip).where(is_npc_id(Trip.renter_id)),
            delete(VehicleCommand).where(is_npc_id(VehicleCommand.requested_by)),
            delete(Reservation).where(is_npc_id(Reservation.renter_id)),
            delete(Notification).where(is_npc_id(Notification.recipient_id)),
            update(Wallet).where(is_npc_id(Wallet.user_id)).values(balance=0, debt=0),
        ):
            await session.execute(stmt.execution_options(synchronize_session=False))
        for vid, _ in riding:
            # Chuyến lỗi còn mở: khóa Xe lại rồi tính lại trạng thái.
            if await commands.pending_locking(session, vid) is None:
                await commands.send_command(
                    session, vid, CommandKind.LOCK, CommandPurpose.COMPENSATE
                )
            await fleet_status.recompute_status(session, vid)
    return int(removed or 0), [code for _, code in riding]


async def trips_left(session: AsyncSession) -> int:
    """Số Chuyến của khách mô phỏng còn trong CSDL, kể cả của những lượt trước."""
    async with session.begin():
        return int(
            await session.scalar(
                select(func.count()).select_from(Trip).where(is_npc_id(Trip.renter_id))
            )
            or 0
        )


async def available(session: AsyncSession) -> dict[uuid.UUID, int]:
    async with session.begin():
        return await parking.parked_counts(session, available_only=True)
