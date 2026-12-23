"""Mô hình khách mô phỏng (NPC): hàm thuần, không CSDL, không MQTT.

- Khách đến: quá trình Poisson không đồng nhất theo từng Bãi, làm mỏng (Lewis, Shedler 1979). Tốc độ
  đến λ_s(t) là số yêu cầu trung bình một ngày thường của lịch sử `history.generate`, gồm cả lượt bị
  mất vì hết xe, theo từng 15 phút.
- Kịch bản nhân λ với một hệ số theo giờ và cặp bãi (mưa, sự kiện). Mỗi Bãi một luồng số riêng, nên
  "tan lớp" và "mưa" cùng hạt giống thì gặp cùng những khách ứng viên.
- Chọn Xe: đúng loại ở bãi đi, rồi loại khác, rồi đi bộ sang bãi cùng Cơ sở với xác suất giảm theo
  khoảng cách (Belavina, Kabra); không có Xe thì bỏ đi ngay.

`choose` dùng chung cho lượt chạy thật (`npc.py`) và chạy khô (`replicate`), để khoảng "dự kiến bỏ
đi" và lượt chạy thật theo cùng một luật.
"""

import math
import random
from bisect import bisect_right
from collections import Counter, defaultdict
from collections.abc import Callable, Collection, Iterable, Mapping
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from enum import StrEnum
from functools import lru_cache

from app.core.enums import RenterKind, VehicleType
from app.ml.results import poisson_interval
from app.seed import history

# Ngày cuối của lịch sử dùng làm đầu vào: cố định để số của kịch bản không đổi theo ngày chạy.
HISTORY_END = date(2026, 12, 22)
BIN_H = 0.25
LEVEL = 0.95
CURVE_POINTS = 40
WALK_M_S = 1.4
MIN_KMH = 6.0
REPLICATIONS = 30
_TYPES = tuple(t.value for t in VehicleType)

# --- Khách ra vào lai rai: giữ số người đang đi trong khoảng này, để bản đồ luôn có xe chạy.
STEADY_LOW, STEADY_HIGH = 4, 7
# Nhiều nhất chừng này người đi sang cơ sở khác: chuyến dài giữ xe lâu.
STEADY_INTER = 2
# Chừa lại cho người thuê thật ở mỗi bãi: hai scooter để hai người lái chung được.
STEADY_KEEP = {VehicleType.E_SCOOTER.value: 2}
# Không lấy xe dưới mức pin này, để chạy lâu cũng không sinh việc "pin yếu" cho nhân viên.
STEADY_BATTERY = 40.0
# Hai bãi gần nhau hơn chừng này (đường chim bay) thì chuyến ngắn quá, không kịp thấy xe chạy.
STEADY_MIN_M = 150.0


class NpcScenario(StrEnum):
    WEEKDAY = "ngay_thuong"
    MORNING_RUSH = "cao_diem_sang"
    CLASS_END = "tan_lop"
    RAIN = "mua"
    EVENT_B = "su_kien_b"
    EVENING = "buoi_toi"
    STEADY = "lai_rai"  # chạy tới khi bấm dừng, không theo khung giờ


@dataclass(frozen=True, slots=True)
class SourceNote:
    """Một con số của kịch bản và nơi lấy; `assumed` là giả định của nhóm."""

    what: str
    source: str
    url: str | None = None
    assumed: bool = False


# --- Lịch sử -------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Profile:
    """Nhu cầu ngày thường rút từ lịch sử."""

    stations: dict[str, history.Station]
    rate: dict[tuple[str, int], float]  # (bãi, ô 15 phút) -> lượt/giờ
    strict: dict[tuple[str, int], float]  # tỉ lệ khách chỉ lấy Xe ở đúng bãi đó
    dests: dict[tuple[str, int], list[str]]  # (bãi, giờ) -> bãi đến của từng yêu cầu cũ
    dests_all: dict[str, list[str]]
    trips: dict[tuple[str, str], list[tuple[str, int]]]  # (đi, đến) -> (loại xe, mét)
    neighbours: dict[str, list[tuple[float, str]]]  # bãi khác cùng Cơ sở, gần trước
    nearest: dict[str, str]
    staff_share: float

    def campus(self, station: str) -> str:
        return self.stations[station].campus.value

    def inter(self, a: str, b: str) -> bool:
        return self.campus(a) != self.campus(b)

    def distance_m(self, a: str, b: str) -> float:
        return history._haversine_m(self.stations[a], self.stations[b])

    def rate_at(self, station: str, t: float) -> float:
        return self.rate.get((station, int(t / BIN_H)), 0.0)

    def pool(self, station: str, t: float) -> list[str]:
        return self.dests.get((station, int(t))) or self.dests_all.get(station, [])


def _hour(at: datetime) -> float:
    return at.hour + at.minute / 60 + at.second / 3600


@lru_cache(maxsize=1)
def profile() -> Profile:
    h = history.generate("ml", history.DEFAULT_SEED, HISTORY_END, demo=True)
    stations = history.stations()
    days = sum(
        date.fromordinal(d).weekday() < 5
        for d in range(h.start.date().toordinal(), h.end.date().toordinal())
    )
    rush = {x["renter_id"] for x in h.lost if x["persona"] == "n1_rush"}
    count: Counter[tuple[str, int]] = Counter()
    strict: Counter[tuple[str, int]] = Counter()
    dests: dict[tuple[str, int], list[str]] = defaultdict(list)
    dests_all: dict[str, list[str]] = defaultdict(list)
    trips: dict[tuple[str, str], list[tuple[str, int]]] = defaultdict(list)
    # Nhu cầu = đã phục vụ + bị mất: chỉ đếm Chuyến thì bãi hay hết xe bị tính thiếu.
    for x, at in [(x, x["started_at"]) for x in h.trips] + [(x, x["at"]) for x in h.lost]:
        a, b = x["start_station"], x["end_station"]
        if "vehicle_type" in x:
            trips[(a, b)].append((x["vehicle_type"], x["distance_m"]))
        if at.weekday() >= 5:
            continue
        cell = (a, int(_hour(at) / BIN_H))
        count[cell] += 1
        strict[cell] += x["renter_id"] in rush and a == history.RUSH_STATION and at.hour == 16
        dests[(a, at.hour)].append(b)
        dests_all[a].append(b)

    def dist(a: str, b: str) -> float:
        return history._haversine_m(stations[a], stations[b])

    return Profile(
        stations=stations,
        rate={k: n / days / BIN_H for k, n in count.items()},
        strict={k: strict[k] / n for k, n in count.items() if strict[k]},
        dests=dict(dests),
        dests_all=dict(dests_all),
        trips=dict(trips),
        neighbours={
            a: sorted(
                (dist(a, b), b) for b in stations if b != a and stations[b].campus == s.campus
            )
            for a, s in stations.items()
        },
        nearest={
            a: min((b for b in stations if b != a), key=lambda b: dist(a, b)) for a in stations
        },
        staff_share=sum(r["renter_kind"] == RenterKind.STAFF.value for r in h.renters)
        / len(h.renters),
    )


# --- Kịch bản ------------------------------------------------------------------------------------

Weight = Callable[[Profile, float, str, str], float]


def _same(_p: Profile, _t: float, _a: str, _b: str) -> float:
    return 1.0


# Phần lượt mất đi khi mưa theo giờ (Bakke, Tørset 2019, bảng 3): chuyến ngắn, chuyến dài.
RAIN_LOSS_SHORT = {16: 0.42, 17: 0.42}
RAIN_LOSS_LONG = {16: 0.51, 17: 0.52}
EVENT_FACTOR = 2.46  # e^0,90 (Noland 2021, bảng 6, ngày SXSW)


def _rain(p: Profile, t: float, a: str, b: str) -> float:
    return 1 - (RAIN_LOSS_LONG if p.inter(a, b) else RAIN_LOSS_SHORT)[int(t)]


def _event_b(p: Profile, _t: float, a: str, b: str) -> float:
    return EVENT_FACTOR if "B" in (p.campus(a), p.campus(b)) else 1.0


@dataclass(frozen=True)
class ScenarioSpec:
    code: NpcScenario
    label: str
    start: float  # giờ trong ngày
    end: float
    weight: Weight = _same
    max_weight: float = 1.0
    sources: tuple[SourceNote, ...] = field(default_factory=lambda: _COMMON)
    endless: bool = False  # không có khung giờ: khách do `next_guest` chọn, không do `arrivals`

    @property
    def minutes(self) -> float:
        return (self.end - self.start) * 60


_HISTORY = "Lịch sử giả lập 63 ngày của hệ thống"
_NOLAND = "Noland (2021), Transportation Research Part A 149"
_NOLAND_URL = "https://doi.org/10.1016/j.tra.2021.05.003"
_BAKKE = "Bakke, Tørset (2019), Danish Journal of Transportation Research 1, bảng 3"
_BAKKE_URL = "https://journals.aau.dk/index.php/djtr/article/view/3560/3106"

# Nguồn chung cho mọi kịch bản.
_COMMON: tuple[SourceNote, ...] = (
    SourceNote("Số khách đến từng bãi mỗi 15 phút, gồm cả lượt hết xe", _HISTORY),
    SourceNote("Giờ vào lớp và tan lớp", _HISTORY, assumed=True),
    SourceNote(
        "Khách đến ngẫu nhiên theo quá trình Poisson",
        "Lewis, Shedler (1979), Naval Research Logistics Quarterly 26(3)",
        "https://doi.org/10.1002/nav.3800260304",
    ),
    SourceNote(
        "90% khách chịu đi bộ 46 m tới bãi khác, 50% chịu 320 m",
        "Belavina, Kabra (Cornell), xe đạp công cộng Paris",
        "https://doi.org/10.1287/mnsc.2019.3407",
    ),
    SourceNote(
        "Khách đi bộ 1,4 m/s",
        "Bohannon (1997), Age and Ageing 26(1)",
        "https://doi.org/10.1093/ageing/26.1.15",
    ),
    SourceNote(
        "Không có xe thì bỏ đi ngay",
        "Jian và cộng sự (2016), Winter Simulation Conference",
        "https://doi.org/10.1109/WSC.2016.7822125",
    ),
    SourceNote("Tần suất phanh gấp, tăng tốc gấp, đổ xe", _HISTORY, assumed=True),
)
_RAIN_NOTES = (
    SourceNote("Mưa làm giảm 42% chuyến trong khuôn viên", _BAKKE, _BAKKE_URL),
    SourceNote("Mưa làm giảm 51–52% chuyến liên cơ sở", _BAKKE, _BAKKE_URL),
    SourceNote("Scooter giảm như xe đạp khi mưa", _NOLAND, _NOLAND_URL, assumed=True),
)
_EVENT_NOTES = (
    SourceNote("Ngày lễ hội lượt đi tăng 2,46 lần", f"{_NOLAND}, bảng 6", _NOLAND_URL),
    SourceNote(
        "Mức tăng cả ngày áp cho 2,5 giờ ở Cơ sở B",
        "Số gốc đo trên cả một thành phố",
        assumed=True,
    ),
)

_STEADY_NOTES = (
    SourceNote("Khách đi từ bãi nào, tới bãi nào, bằng xe gì", _HISTORY),
    SourceNote(
        f"Lúc nào cũng có khoảng {STEADY_LOW} đến {STEADY_HIGH} người đang đi",
        "Chọn để bản đồ có xe chạy, không phải nhu cầu đo được",
        assumed=True,
    ),
    SourceNote(
        "Khách xem app trước nên chỉ tới bãi còn xe",
        "Không dùng lượt này để kết luận bãi nào thiếu xe",
        assumed=True,
    ),
)

SCENARIOS: dict[NpcScenario, ScenarioSpec] = {
    s.code: s
    for s in (
        ScenarioSpec(NpcScenario.WEEKDAY, "Ngày thường", 8, 12),
        ScenarioSpec(NpcScenario.MORNING_RUSH, "Cao điểm sáng", 6.5, 7.5),
        ScenarioSpec(NpcScenario.CLASS_END, "Đổi tiết, tan lớp chiều", 16, 17.25),
        ScenarioSpec(
            NpcScenario.RAIN, "Tan lớp gặp mưa", 16, 17.25, _rain, sources=_RAIN_NOTES + _COMMON
        ),
        ScenarioSpec(
            NpcScenario.EVENT_B,
            "Sự kiện ở Cơ sở B",
            15.5,
            18,
            _event_b,
            EVENT_FACTOR,
            _EVENT_NOTES + _COMMON,
        ),
        ScenarioSpec(NpcScenario.EVENING, "Buổi tối", 17.5, 22.5),
        ScenarioSpec(
            NpcScenario.STEADY,
            "Khách ra vào lai rai",
            0,
            0,
            sources=_STEADY_NOTES,
            endless=True,
        ),
    )
}


# --- Khách đến -----------------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class Arrival:
    t: float  # giờ của kịch bản
    origin: str
    dest: str
    want: str  # Loại xe muốn đi
    distance_m: float
    walk_u: float  # chịu đi bộ `d` mét khi walk_u < walk_accept(d)
    strict: bool  # chỉ lấy Xe ở đúng bãi đi
    aggressiveness: float
    key: str  # hạt giống hành vi riêng của khách


def _person(p: Profile, seed: str, t: float, origin: str, drawn: str) -> Arrival:
    key = f"{seed}:{t:.6f}:{origin}"
    r = random.Random(key)
    # Chuyến vòng về bãi cũ coi như đi tới bãi khác gần nhất.
    dest = p.nearest[origin] if drawn == origin else drawn
    inter = p.inter(origin, dest)
    options = p.trips.get((origin, dest))
    if not options:
        metres = round(history.route_m(p.stations[origin], p.stations[dest]) * 1.04)
        options = [(k, metres) for k, _ in p.trips.get((origin, origin), [])] or [
            (VehicleType.BIKE.value, metres)
        ]
    want, metres = options[int(r.random() * len(options))]
    if inter and want == VehicleType.E_SCOOTER.value:
        want = VehicleType.E_BIKE.value
    share = p.strict.get((origin, int(t / BIN_H)), 0.0)
    return Arrival(
        t=t,
        origin=origin,
        dest=dest,
        want=want,
        distance_m=float(metres),
        walk_u=r.random(),
        strict=r.random() < share,
        aggressiveness=r.lognormvariate(0.0, 0.45),
        key=key,
    )


def arrivals(code: NpcScenario, seed: int | str) -> list[Arrival]:
    """Khách đến của một lượt chạy, theo thời gian. Cùng hạt giống thì cùng danh sách."""
    p, sc = profile(), SCENARIOS[code]
    out: list[Arrival] = []
    bins = round((sc.end - sc.start) / BIN_H)
    for station in p.stations:
        peak = max(p.rate_at(station, sc.start + i * BIN_H) for i in range(bins)) * sc.max_weight
        if peak <= 0:
            continue
        r = random.Random(f"{seed}:{station}")
        t = sc.start
        while True:
            t += r.expovariate(peak)
            u, v = r.random(), r.random()
            if t >= sc.end:
                break
            pool = p.pool(station, t)
            dest = pool[int(v * len(pool))]
            if u * peak < p.rate_at(station, t) * sc.weight(p, t, station, dest):
                out.append(_person(p, str(seed), t, station, dest))
    return sorted(out, key=lambda a: a.t)


# --- Số khách dự kiến ----------------------------------------------------------------------------


@dataclass(frozen=True)
class Expected:
    """Λ(t): số khách đến trung bình cộng dồn từ đầu khung giờ."""

    start: float
    cells: dict[tuple[str, int], float]  # (bãi, ô thứ i) -> lượt
    cum: tuple[float, ...]

    @property
    def total(self) -> float:
        return self.cum[-1]

    def by_station(self) -> dict[str, float]:
        out: dict[str, float] = defaultdict(float)
        for (s, _), v in self.cells.items():
            out[s] += v
        return dict(out)

    def at(self, t: float) -> float:
        x = max(0.0, (t - self.start) / BIN_H)
        i = int(x)
        if i >= len(self.cum) - 1:
            return self.total
        return self.cum[i] + (x - i) * (self.cum[i + 1] - self.cum[i])


@lru_cache(maxsize=16)
def expected(code: NpcScenario) -> Expected:
    p, sc = profile(), SCENARIOS[code]
    bins = round((sc.end - sc.start) / BIN_H)
    cells: dict[tuple[str, int], float] = {}
    for s in p.stations:
        for i in range(bins):
            t = sc.start + i * BIN_H
            pool = p.pool(s, t)
            if pool:
                m = sum(sc.weight(p, t, s, b) for b in pool) / len(pool)
                cells[(s, i)] = p.rate_at(s, t) * BIN_H * m
    cum = [0.0]
    for i in range(bins):
        cum.append(cum[-1] + sum(cells.get((s, i), 0.0) for s in p.stations))
    return Expected(sc.start, cells, tuple(cum))


@dataclass(frozen=True, slots=True)
class CurvePoint:
    t: float  # phút từ đầu khung giờ
    expected: float
    low: int
    high: int


@lru_cache(maxsize=16)
def curve(code: NpcScenario) -> tuple[CurvePoint, ...]:
    """Đường cộng dồn dự kiến kèm dải Poisson 95%."""
    sc, e = SCENARIOS[code], expected(code)
    out = []
    for i in range(CURVE_POINTS + 1):
        m = sc.minutes * i / CURVE_POINTS
        mean = e.at(sc.start + m / 60)
        out.append(CurvePoint(round(m, 2), round(mean, 2), *poisson_interval(mean, LEVEL)))
    return tuple(out)


# --- Chọn Xe -------------------------------------------------------------------------------------

# Xác suất chịu đi bộ `d` mét tới bãi có Xe (Belavina, Kabra), nối thẳng giữa các điểm công bố.
_WALK_X = (0.0, 45.7, 182.9, 320.0, 457.2)
_WALK_Y = (1.0, 0.90, 0.75, 0.50, 0.05)


def walk_accept(d: float) -> float:
    if d >= _WALK_X[-1]:
        return 0.0
    i = bisect_right(_WALK_X, d) - 1
    return _WALK_Y[i] + (_WALK_Y[i + 1] - _WALK_Y[i]) * (d - _WALK_X[i]) / (
        _WALK_X[i + 1] - _WALK_X[i]
    )


@dataclass(slots=True)
class Unit:
    """Một Xe có thể cho khách mô phỏng thuê."""

    code: str
    kind: str
    station: str
    battery: float | None  # xe đạp không có pin
    free_at: float = 0.0


@dataclass(frozen=True, slots=True)
class Pick:
    unit: Unit
    station: str
    walked_m: float


def offered(units: Iterable[Unit], hold_back: int) -> list[Unit]:
    """Xe của một bãi dành cho khách mô phỏng: mỗi loại chừa lại `hold_back` Xe nhiều pin nhất."""
    by_kind: dict[str, list[Unit]] = defaultdict(list)
    for u in units:
        by_kind[u.kind].append(u)
    out: list[Unit] = []
    for group in by_kind.values():
        out += sorted(group, key=lambda u: (-(u.battery or 0.0), u.code))[hold_back:]
    return sorted(out, key=lambda u: u.code)


def steady_offer(units: Iterable[Unit], hold_back: int) -> list[Unit]:
    """Xe của một bãi mà khách lai rai được lấy: chừa phần của người thuê thật, bỏ xe pin vơi."""
    by_kind: dict[str, list[Unit]] = defaultdict(list)
    for u in units:
        by_kind[u.kind].append(u)
    out: list[Unit] = []
    for kind, group in by_kind.items():
        out += offered(group, max(hold_back, STEADY_KEEP.get(kind, 1)))
    return sorted(
        (u for u in out if u.battery is None or u.battery >= STEADY_BATTERY), key=lambda u: u.code
    )


def next_guest(
    t: float,
    offers: Mapping[str, list[Unit]],
    parked: Mapping[str, int],
    rng: random.Random,
    *,
    inter_ok: bool = True,
    closed: Collection[str] = (),
) -> Arrival | None:
    """Khách lai rai kế tiếp, hoặc None khi không bãi nào còn xe hợp chuyến.

    Bãi đi theo tỉ lệ nhu cầu ngày thường, chỉ tính bãi còn xe; bãi đến theo các chuyến cũ, giảm dần
    khi bãi đó đã đông xe để chạy lâu không dồn cả đội xe về một chỗ. `closed` là bãi đang nằm
    trong Vùng cấm đỗ, tới đó không trả được."""
    p = profile()
    weight = dict.fromkeys(p.stations, 0.0)
    for (s, _), v in p.rate.items():
        weight[s] += v
    origins = [s for s in p.stations if offers.get(s) and weight[s] > 0]
    if not origins:
        return None
    fair = max(1.0, sum(parked.values()) / len(p.stations))
    for _ in range(24):
        origin = rng.choices(origins, [weight[s] for s in origins])[0]
        drawn = rng.choice(p.dests_all[origin])
        a = _person(p, f"lai-rai:{rng.random()}", t, origin, drawn)
        a = replace(a, strict=False, walk_u=1.0)
        if a.dest in closed or p.distance_m(origin, a.dest) < STEADY_MIN_M:
            continue
        if p.inter(origin, a.dest) and not inter_ok:
            continue
        if rng.random() > fair / max(fair, parked.get(a.dest, 0)):
            continue
        if choose(a, lambda s: offers.get(s, []), random.Random(a.key)) is not None:
            return a
    return None


def need_battery(kind: str, metres: float) -> float:
    return history.MIN_BATTERY + metres / 1000 * history.DRAIN_PER_KM[VehicleType(kind)]


def choose(
    a: Arrival, offer: Callable[[str], list[Unit]], rng: random.Random, *, at: str | None = None
) -> Pick | None:
    """Xe khách lấy, hoặc None là bỏ đi. `offer(bãi)` trả Xe còn cho thuê; `at` là bãi khách đang
    đứng (mặc định bãi đi)."""
    p = profile()
    here = at or a.origin
    inter = p.inter(here, a.dest)

    def usable(station: str) -> list[Unit]:
        # Khách không lấy Xe ở chính bãi mình muốn tới.
        if station == a.dest:
            return []
        ok = [
            u
            for u in offer(station)
            if not (inter and u.kind == VehicleType.E_SCOOTER.value)
            and (u.battery is None or u.battery >= need_battery(u.kind, a.distance_m))
        ]
        return [u for u in ok if u.kind == a.want] or ok

    units = usable(here)
    if units:
        return Pick(units[int(rng.random() * len(units))], here, 0.0)
    if a.strict:
        return None
    for d, station in p.neighbours[here]:
        if a.walk_u >= walk_accept(d):
            break
        units = usable(station)
        if units:
            return Pick(units[int(rng.random() * len(units))], station, d)
    return None


# --- Sự kiện lái ---------------------------------------------------------------------------------


def _poisson(mean: float, rng: random.Random) -> int:
    limit, k, p = math.exp(-mean), 0, rng.random()
    while p > limit:
        k += 1
        p *= rng.random()
    return k


def driving_events(a: Arrival, metres: float, rng: random.Random) -> list[tuple[float, str]]:
    """Sự kiện lái của một Chuyến: (phần quãng đường đã đi, loại), theo thứ tự. Tần suất lấy của bộ
    sinh lịch sử; vượt tốc độ bỏ qua vì Trình giả lập không có thao tác đó."""
    km = metres / 1000
    base = a.aggressiveness * (km / 2 + 0.5)
    kinds = ["hard_brake"] * _poisson(0.22 * base, rng) + ["hard_accel"] * _poisson(
        0.16 * base, rng
    )
    if rng.random() < 0.0015 * a.aggressiveness:
        kinds.append("fall")
    return sorted((rng.uniform(0.1, 0.8), k) for k in kinds)


# --- Chạy khô ------------------------------------------------------------------------------------


@dataclass(slots=True)
class DryRun:
    arrived: int = 0
    lost: int = 0
    walked: int = 0
    lost_by: Counter[str] = field(default_factory=Counter)


def dry_run(
    code: NpcScenario, fleet: Iterable[Unit], seed: int | str, *, hold_back: int = 0
) -> DryRun:
    """Một lượt chạy không CSDL từ đội xe cho trước."""
    units = [Unit(u.code, u.kind, u.station, u.battery) for u in fleet]
    out = DryRun()
    for a in arrivals(code, seed):
        rng = random.Random(f"{a.key}:di")

        def offer(station: str, now: float = a.t) -> list[Unit]:
            return offered(
                (u for u in units if u.station == station and u.free_at <= now), hold_back
            )

        out.arrived += 1
        got = choose(a, offer, rng)
        if got is None:
            out.lost += 1
            out.lost_by[a.origin] += 1
            continue
        out.walked += got.walked_m > 0
        u = got.unit
        mean, sd, *_ = history.SPEED_KMH[VehicleType(u.kind)]
        km = a.distance_m / 1000
        hours = km / max(MIN_KMH, rng.gauss(mean, sd)) + rng.uniform(30, 120) / 3600
        u.free_at = a.t + got.walked_m / WALK_M_S / 3600 + hours
        u.station = a.dest
        if u.battery is not None:
            u.battery -= km * history.DRAIN_PER_KM[VehicleType(u.kind)]
    return out


def replicate(
    code: NpcScenario,
    fleet: Iterable[Unit],
    n: int = REPLICATIONS,
    *,
    seed: int | str = 0,
    hold_back: int = 0,
) -> list[DryRun]:
    units = list(fleet)
    return [dry_run(code, units, f"{seed}/{i}", hold_back=hold_back) for i in range(n)]


@dataclass(frozen=True, slots=True)
class Range:
    mean: float
    low: int
    high: int


def lost_range(runs: list[DryRun]) -> Range:
    """Số khách bỏ đi: trung bình và khoảng 2,5–97,5% của các lượt chạy khô."""
    xs = sorted(r.lost for r in runs)
    tail = (1 - LEVEL) / 2 * (len(xs) - 1)
    return Range(round(sum(xs) / len(xs), 1), xs[math.floor(tail)], xs[-1 - math.floor(tail)])


def arrived_range(mean: float) -> Range:
    return Range(round(mean, 1), *poisson_interval(mean, LEVEL))


def home_fleet(seed: int = 0) -> list[Unit]:
    """Đội xe ở bãi gán trong danh mục, pin 60–100%: điểm xuất phát chuẩn để so các kịch bản."""
    from app.seed.catalog_data import STATIONS

    r = random.Random(seed)
    return [
        Unit(
            f"{s.name}/{k.value}/{i}",
            k.value,
            s.name,
            None if k is VehicleType.BIKE else r.uniform(60, 100),
        )
        for s in STATIONS
        for k, n in s.fleet.items()
        for i in range(n)
    ]


# --- Tuyến lưu sẵn giữa các Cơ sở ----------------------------------------------------------------


def stored_destination(origin: str, dest: str, kind: str) -> str | None:
    """Bãi gần `dest` nhất mà Xe ảo tới được từ `origin` bằng tuyến lưu sẵn (một tuyến, hoặc hai
    tuyến nối nhau như Trình giả lập), dùng khi dịch vụ tìm đường không trả lời. Ưu tiên bãi cùng
    Cơ sở với `dest`; không tới được bãi nào thì None."""
    from app.modules.simcontrol.service import sim_route_list

    p = profile()
    routes = [r for r in sim_route_list() if kind in r.types]
    first = {r.to_station for r in routes if r.from_station == origin}
    second = {r.to_station for r in routes if r.from_station in first}
    ends = (first | second) - {origin}
    if dest in ends:
        return dest
    if not ends:
        return None
    return min(ends, key=lambda s: (p.inter(s, dest), p.distance_m(s, dest)))
