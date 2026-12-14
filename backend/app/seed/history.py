"""Sinh dữ liệu lịch sử cho học máy và báo cáo (story 11.1; AD-30).

Hàm thuần, tất định: cùng `seed`, cùng ngày kết thúc thì ra đúng cùng dữ liệu (kể cả id, sinh bằng
uuid5). Không cần CSDL: dùng danh mục nạp sẵn (`catalog_data`, `vehicle_codes()`) và hàm Cước
duy nhất `compute_fare`. Bộ ghi CSDL ở `app/seed/history_db.py`.

Luật sinh (chi tiết, kèm rủi ro "mô hình học lại đúng luật gài sẵn", ở
`docs/du-lieu-lich-su-hoc-may.md`):
- Người thuê theo kiểu gài sẵn: đi liên cơ sở giờ cao điểm, đi ngắn trong khuôn viên, dùng cuối
  tuần, đạp xe đường dài buổi tối (3 người, để có nhóm "Khác"), và người thuê lẻ tẻ. Mỗi người có
  lịch riêng (giờ đi, bãi đi, bãi đến), mỗi ngày đi hay không theo xác suất.
- Xe điện hao pin theo km × hệ số riêng từng Xe × hao mòn × cách lái; sạc đêm khi dưới 70%.
- Sự kiện lái theo độ "mạnh tay" của người lái và quãng đường; đổ xe hiếm, cả khi đang đỗ.
- Báo hỏng: nguy cơ tăng theo km, số lần đổ, phanh gấp kể từ lần bảo trì gần nhất; hỏng thì vào
  bảo trì, ra bảo trì thì bộ đếm về 0. Sáu Xe "hay bị đổ" (đổ khi đỗ nhiều, được chọn nhiều).
- Tuần cuối có đúng 10 tình huống bất thường gài sẵn (cột `scenario` 1–10): 4 đổ xe, 3 lộ trình
  lạ, 3 hao pin bất thường.
"""

import math
import uuid
from collections.abc import Iterator
from dataclasses import dataclass, field, replace
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np

from app.core.enums import (
    CampusCode,
    DamageCategory,
    DamageSeverity,
    DrivingEventKind,
    RenterKind,
    VehicleType,
)
from app.core.settings_registry import REGISTRY
from app.modules.catalog.pricing import TariffRates, compute_fare
from app.seed import catalog_data as data
from app.seed.catalog import vehicle_codes

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
DEFAULT_SEED = 20261214
_NS = uuid.UUID("4f6d1c0e-11a1-4d7e-9a51-0c1b5e2d1101")

ET, EB, BK = VehicleType.E_SCOOTER, VehicleType.E_BIKE, VehicleType.BIKE
N, A, B = CampusCode.N, CampusCode.A, CampusCode.B

# Phần trăm pin mỗi km lúc Xe mới: tầm xa đầy pin 25 km (scooter điện), 40 km (xe đạp điện).
DRAIN_PER_KM = {ET: 4.0, EB: 2.5}
SPEED_KMH = {ET: (12.0, 1.5, 8.0, 15.5), EB: (19.0, 2.0, 12.0, 25.0), BK: (13.0, 1.5, 8.0, 18.0)}
MIN_BATTERY = 25.0  # dưới mức này Xe không được chọn tới lúc sạc đêm
SCENARIOS = ("fall",) * 4 + ("odd_route",) * 3 + ("odd_battery_drain",) * 3
# Bất thường lẻ tẻ trong suốt lịch sử (ngoài 10 tình huống gài sẵn), để mô hình có mẫu để học.
BACKGROUND_ANOMALY_P = 0.002
# Nguy cơ Báo hỏng mỗi Chuyến: (HAZARD_PER_KM × km × (1 + hao mòn^WEAR_POWER) + HAZARD_FALL × số lần
# đổ) × độ dễ hỏng; hao mòn = km/WEAR_KM + WEAR_FALL × lần đổ + WEAR_BRAKE × phanh gấp, đếm từ lần
# bảo trì gần nhất. Hao mòn lũy thừa nên Xe càng lâu chưa bảo trì càng dễ hỏng nhanh.
WEAR_POWER = 2.0
HAZARD_PER_KM = 0.0008
WEAR_KM = 150.0
WEAR_FALL = 0.8
WEAR_BRAKE = 0.03
HAZARD_FALL = 0.35
# Khi đỗ qua đêm: nguy cơ nền + PARKED_FALL × số lần bị đổ khi đỗ.
PARKED_BASE = 0.001
PARKED_FALL = 0.45
PARKED_FALL_RATE = {True: 0.35, False: 0.015}  # lần đổ khi đỗ mỗi ngày: Xe hay bị đổ / Xe thường
# Độ "dễ hỏng" ẩn của từng Xe (lognormal), nhân vào mọi nguy cơ hỏng: Xe hay hỏng thì có lịch sử
# Báo hỏng dày, là tín hiệu mà luật "kiểm tra sau mỗi N km" không thấy.
FRAGILITY_SIGMA = 0.3
ABUSED = {EB: 2, ET: 2, BK: 2}  # số Xe hay bị đổ theo loại, đều ở Cơ sở N


@dataclass(frozen=True)
class Profile:
    """Quy mô một lần sinh: số ngày và số Người thuê mỗi kiểu."""

    name: str
    days: int
    personas: dict[str, int]
    scenarios: bool = True
    # Phân tích độ nhạy (C3): xác suất một ngày là ngày mưa. Mặc định 0 để dữ liệu y hệt trước.
    rain_p: float = 0.0


PROFILES: dict[str, Profile] = {
    # Vài nghìn Chuyến cho học máy: 8 tuần huấn luyện + 1 tuần kiểm thử.
    "ml": Profile(
        "ml",
        63,
        {
            "inter_campus_peak": 24,
            "short_on_campus": 30,
            "weekend": 22,
            "night_owl": 3,
            "casual": 80,
        },
    ),
    # Khoảng 1.000 Chuyến mẫu cho báo cáo (Epic 12).
    "report": Profile(
        "report",
        21,
        {
            "inter_campus_peak": 12,
            "short_on_campus": 16,
            "weekend": 12,
            "night_owl": 0,
            "casual": 40,
        },
        scenarios=False,
    ),
}


# ---------- Danh mục ----------


@dataclass(frozen=True)
class Station:
    name: str
    campus: CampusCode
    lon: float
    lat: float


def stations() -> dict[str, Station]:
    out = {}
    for spec in data.STATIONS:
        lon, lat = data.offset(data.CAMPUS_CENTERS[spec.campus], spec.x, spec.z)
        out[spec.name] = Station(spec.name, spec.campus, lon, lat)
    return out


def _haversine_m(a: Station, b: Station) -> float:
    r = 6_371_000.0
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp, dl = p2 - p1, math.radians(b.lon - a.lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def route_m(a: Station, b: Station) -> float:
    """Quãng đường theo tuyến giữa hai bãi (đường chim bay × hệ số đường phố)."""
    if a.campus != b.campus:
        return _haversine_m(a, b) * 1.32
    return _haversine_m(a, b) * 1.3 + 120.0


# ---------- Trạng thái ----------


@dataclass
class Renter:
    id: uuid.UUID
    code: str
    kind: RenterKind
    persona: str
    home_campus: CampusCode
    home: str
    dest: str
    prefs: list[tuple[VehicleType, float]]
    times: list[float]
    aggressiveness: float


@dataclass
class Vehicle:
    code: str
    vtype: VehicleType
    home: str
    station: str
    factor: float
    abuse: bool
    fragility: float
    battery: float | None
    busy_until: datetime
    maint_until: datetime | None = None
    km_total: float = 0.0
    km_since: float = 0.0
    falls_since: int = 0
    brakes_since: int = 0


@dataclass
class History:
    seed: int
    profile: str
    start: datetime
    end: datetime
    renters: list[dict[str, Any]] = field(default_factory=list)
    vehicles_added: dict[str, datetime] = field(default_factory=dict)
    trips: list[dict[str, Any]] = field(default_factory=list)
    events: list[dict[str, Any]] = field(default_factory=list)
    damages: list[dict[str, Any]] = field(default_factory=list)
    maintenance: list[dict[str, Any]] = field(default_factory=list)
    # Lượt thuê bị mất (C1): yêu cầu không tìm được Xe phù hợp. Chỉ ghi lại, không rút thêm số
    # ngẫu nhiên, nên Chuyến và mọi bảng khác giữ nguyên. Nhu cầu thật = đã phục vụ + bị mất.
    lost: list[dict[str, Any]] = field(default_factory=list)
    # Ngày mưa (C3), giờ Việt Nam; rỗng khi rain_p = 0.
    rain_days: list[date] = field(default_factory=list)


@dataclass(order=True)
class _Request:
    at: datetime
    renter_idx: int
    origin: str = field(compare=False)
    dest: str = field(compare=False)
    leisure_m: float | None = field(compare=False, default=None)
    # Chỉ lấy Xe đang đỗ ở đúng bãi đi (kịch bản demo "Bãi tòa N1 hết xe").
    strict: bool = field(compare=False, default=False)


# Kịch bản demo (cờ `demo`, mặc định tắt): ngày thường, lớp ở tòa N1 tan khoảng 16–17 giờ, một nhóm
# sinh viên lấy Xe ngay tại Bãi tòa N1 về ký túc xá, quảng trường. Bãi chỉ có 10 Xe nên hết xe; ai
# tới sau không có Xe thì lượt thuê bị mất. Mọi ngẫu nhiên của kịch bản lấy từ luồng số riêng
# `default_rng([seed, 2])`; tắt cờ thì dữ liệu y hệt bản trước.
RUSH_STATION = "Bãi tòa N1"
RUSH_RENTERS = 14
RUSH_P = 0.9
# Ngày mưa giữ mỗi yêu cầu với xác suất này (làm mỏng quá trình đến; Lewis và Shedler, 1979).
RAIN_KEEP = 0.6
RUSH_HOURS = (16.0, 16.9)


class Generator:
    def __init__(self, profile: Profile, seed: int, end: date, *, demo: bool = False) -> None:
        self.profile = profile
        self.seed = seed
        self.demo = demo
        self.rng = np.random.default_rng(seed)
        self.end = datetime.combine(end, datetime.min.time(), TZ)
        self.start = self.end - timedelta(days=profile.days)
        self.stations = stations()
        self.by_campus: dict[CampusCode, list[str]] = {}
        for s in self.stations.values():
            self.by_campus.setdefault(s.campus, []).append(s.name)
        self.tariffs = {
            (kind, vt): TariffRates(*rates)
            for kind, by_type in data.TARIFFS.items()
            for vt, rates in by_type.items()
        }
        self.weights = {
            DrivingEventKind(k.removeprefix("score_weight_")): REGISTRY[k].default
            for k in REGISTRY
            if k.startswith("score_weight_")
        }
        self.counters: dict[str, int] = {}
        self.history = History(seed, profile.name, self.start, self.end)
        self.vehicles = self._vehicles()
        self.renters = self._renters()
        self.scenarios = self._scenarios() if profile.scenarios else []
        self.demo_rng = np.random.default_rng([seed, 2])
        self.rain_rng = np.random.default_rng([seed, 3])
        if demo:
            self._rush_renters()

    def _id(self, kind: str) -> uuid.UUID:
        n = self.counters.get(kind, 0) + 1
        self.counters[kind] = n
        return uuid.uuid5(_NS, f"{self.seed}:{self.profile.name}:{kind}:{n}")

    def _u(self, lo: float, hi: float) -> float:
        return float(self.rng.uniform(lo, hi))

    # ----- khởi tạo -----

    def _vehicles(self) -> dict[str, Vehicle]:
        out: dict[str, Vehicle] = {}
        added0 = datetime(2025, 8, 15, 8, 0, tzinfo=TZ)
        for i, (spec, (code, vt)) in enumerate(_flat(vehicle_codes())):
            battery = None if vt is BK else self._u(60, 100)
            out[code] = Vehicle(
                code=code,
                vtype=vt,
                home=spec.name,
                station=spec.name,
                factor=self._u(0.85, 1.2),
                abuse=False,
                fragility=float(np.clip(self.rng.lognormal(0.0, FRAGILITY_SIGMA), 0.4, 3.0)),
                battery=battery,
                busy_until=self.start,
            )
            self.history.vehicles_added[code] = added0 + timedelta(days=7 * i + self._u(0, 6))
        # Vài Xe ở Cơ sở N hay bị đổ (để sai chỗ, bị xô ngã khi đỗ).
        for vt, n in ABUSED.items():
            pool = sorted(c for c, v in out.items() if v.vtype is vt and c.startswith("N-"))
            for code in self.rng.choice(pool, size=int(n), replace=False):
                out[str(code)].abuse = True
        return out

    def _pick(self, options: list[tuple[Any, float]]) -> Any:
        weights = np.array([w for _, w in options], dtype=float)
        i = int(self.rng.choice(len(options), p=weights / weights.sum()))
        return options[i][0]

    def _renters(self) -> list[Renter]:
        renters: list[Renter] = []
        n_stations = [s for s in self.by_campus[N] if s != "Bãi ký túc xá"]
        for persona, count in self.profile.personas.items():
            for _ in range(count):
                staff = False
                prefs: list[tuple[VehicleType, float]]
                if persona == "inter_campus_peak":
                    if self.rng.random() < 0.7:
                        campus = N
                        home = self._pick([("Bãi ký túc xá", 0.6), ("Bãi quảng trường", 0.4)])
                        dest = self._pick([("Bãi cổng chính A", 0.5), ("Bãi cổng chính B", 0.5)])
                    else:
                        campus, home, dest = B, "Bãi cổng chính B", "Bãi giảng đường"
                    prefs = [(EB, 0.75), (BK, 0.25)]
                    times = [self._u(6.4, 7.6), self._u(16.4, 18.0)]
                    staff = self.rng.random() < 0.1
                elif persona == "short_on_campus":
                    campus = N
                    home = self._pick([("Bãi ký túc xá", 0.5), *((s, 0.5 / 3) for s in n_stations)])
                    dest = str(self.rng.choice([s for s in self.by_campus[N] if s != home]))
                    prefs = [(ET, 0.7), (BK, 0.2), (EB, 0.1)]
                    slots = [6.9, 9.3, 11.8, 12.9, 15.2, 17.1]
                    k = int(self.rng.integers(2, 5))
                    times = sorted(float(t) for t in self.rng.choice(slots, size=k, replace=False))
                elif persona == "weekend":
                    campus = self._pick([(N, 0.5), (B, 0.3), (A, 0.2)])
                    home = str(self.rng.choice(self.by_campus[campus]))
                    dest = home
                    prefs = [(BK, 0.45), (ET, 0.35), (EB, 0.2)]
                    k = int(self.rng.integers(2, 4))
                    times = sorted(self._u(8.5, 19.5) for _ in range(k))
                elif persona == "night_owl":
                    campus, home, dest = N, "Bãi quảng trường", "Bãi quảng trường"
                    prefs = [(EB, 0.7), (BK, 0.3)]
                    times = [self._u(21.0, 22.3)]
                    staff = True
                else:  # casual
                    campus = self._pick([(N, 0.7), (A, 0.15), (B, 0.15)])
                    home = str(self.rng.choice(self.by_campus[campus]))
                    dest = home
                    prefs = [(ET, 0.4), (EB, 0.3), (BK, 0.3)]
                    times = []
                    staff = self.rng.random() < 0.15
                rid = self._id("renter")
                code = f"HR-{len(renters) + 1:04d}"
                renters.append(
                    Renter(
                        id=rid,
                        code=code,
                        kind=RenterKind.STAFF if staff else RenterKind.STUDENT,
                        persona=persona,
                        home_campus=campus,
                        home=home,
                        dest=dest,
                        prefs=prefs,
                        times=times,
                        aggressiveness=float(self.rng.lognormal(0.0, 0.45)),
                    )
                )
                self.history.renters.append(
                    {
                        "id": rid,
                        "code": code,
                        "renter_kind": renters[-1].kind.value,
                        "persona": persona,
                        "home_campus": campus.value,
                    }
                )
        return renters

    def _rush_renters(self) -> None:
        """Nhóm "tan lớp ở tòa N1" của kịch bản demo; chỉ dùng luồng số `demo_rng`."""
        rng = self.demo_rng
        for _ in range(RUSH_RENTERS):
            rid = self._id("renter")
            code = f"HR-{len(self.renters) + 1:04d}"
            home = "Bãi ký túc xá" if rng.random() < 0.7 else "Bãi quảng trường"
            self.renters.append(
                Renter(
                    id=rid,
                    code=code,
                    kind=RenterKind.STUDENT,
                    persona="n1_rush",
                    home_campus=N,
                    home=home,
                    dest=RUSH_STATION,
                    prefs=[(EB, 0.4), (ET, 0.4), (BK, 0.2)],
                    times=[float(rng.uniform(*RUSH_HOURS))],
                    aggressiveness=float(rng.lognormal(0.0, 0.45)),
                )
            )
            # Bảng `hist_renter` chỉ nhận năm kiểu gài sẵn; nhóm này là đi ngắn trong khuôn viên.
            self.history.renters.append(
                {
                    "id": rid,
                    "code": code,
                    "renter_kind": RenterKind.STUDENT.value,
                    "persona": "short_on_campus",
                    "home_campus": N.value,
                }
            )

    def _scenarios(self) -> list[tuple[datetime, str, int]]:
        """10 mốc trong tuần cuối, mỗi mốc gắn vào Chuyến hợp lệ đầu tiên sau đó."""
        last_week = self.end - timedelta(days=7)
        out = []
        for i, kind in enumerate(SCENARIOS):
            day = last_week + timedelta(days=i % 7)
            at = day.replace(hour=0) + timedelta(hours=self._u(7.0, 18.0))
            out.append((at, kind, i + 1))
        return sorted(out)

    # ----- mỗi ngày -----

    def _requests(self, day: datetime) -> list[_Request]:
        weekday = day.weekday()
        weekend = weekday >= 5
        reqs: list[_Request] = []

        def at(hour: float, jitter_h: float) -> datetime:
            return day + timedelta(hours=hour + float(self.rng.normal(0, jitter_h)))

        for i, r in enumerate(self.renters):
            if r.persona == "n1_rush":
                # Luồng số riêng: không rút gì từ `self.rng` cho nhóm này.
                if not weekend and self.demo_rng.random() < RUSH_P:
                    t = r.times[0] + float(self.demo_rng.normal(0, 0.1))
                    reqs.append(_Request(day + timedelta(hours=t), i, r.dest, r.home, strict=True))
                continue
            if r.persona == "inter_campus_peak":
                if not weekend:
                    if self.rng.random() < 0.88:
                        reqs.append(_Request(at(r.times[0], 0.12), i, r.home, r.dest))
                    if self.rng.random() < 0.85:
                        reqs.append(_Request(at(r.times[1], 0.15), i, r.dest, r.home))
                elif self.rng.random() < 0.05:
                    reqs.append(self._leisure(day, i, r.home))
            elif r.persona == "short_on_campus":
                if not weekend:
                    for k, t in enumerate(r.times):
                        if self.rng.random() < 0.82:
                            a, b = (r.home, r.dest) if k % 2 == 0 else (r.dest, r.home)
                            reqs.append(_Request(at(t - 0.1, 0.08), i, a, b))
                elif self.rng.random() < 0.1:
                    reqs.append(self._leisure(day, i, r.home))
            elif r.persona == "weekend":
                if weekend:
                    for t in r.times:
                        if self.rng.random() < 0.85:
                            req = self._leisure(day, i, r.home)
                            req.at = at(t, 0.3)
                            reqs.append(req)
                elif self.rng.random() < 0.06:
                    reqs.append(self._leisure(day, i, r.home))
            elif r.persona == "night_owl":
                if self.rng.random() < 0.75:
                    loop_m = self._u(14000, 20000)
                    reqs.append(_Request(at(r.times[0], 0.2), i, r.home, r.home, leisure_m=loop_m))
            else:
                for _ in range(int(self.rng.poisson(0.03))):
                    reqs.append(self._casual(day, i, r))
        return sorted(reqs)

    def _leisure(self, day: datetime, i: int, home: str) -> _Request:
        campus = self.stations[home].campus
        end = str(self.rng.choice(self.by_campus[campus]))
        at = day + timedelta(hours=self._u(8.5, 19.5))
        return _Request(at, i, home, end, leisure_m=self._u(1500, 4500))

    def _casual(self, day: datetime, i: int, r: Renter) -> _Request:
        at = day + timedelta(hours=self._u(7.0, 21.0))
        if self.rng.random() < 0.05:
            others = [s for c, names in self.by_campus.items() if c != r.home_campus for s in names]
            return _Request(at, i, r.home, str(self.rng.choice(others)))
        same = [s for s in self.by_campus[r.home_campus] if s != r.home] or [r.home]
        return _Request(at, i, r.home, str(self.rng.choice(same)))

    def run(self) -> History:
        day = self.start
        while day < self.end:
            for req in self._rain(day, self._requests(day)):
                if req.strict:
                    self._strict_trip(req)
                else:
                    self._trip(req)
            self._night(day)
            day += timedelta(days=1)
        return self.history

    def _rain(self, day: datetime, reqs: list[_Request]) -> list[_Request]:
        """Ngày mưa bỏ bớt yêu cầu. Mọi lần rút lấy từ `rain_rng`, nên rain_p = 0 không đổi gì."""
        if self.profile.rain_p <= 0 or self.rain_rng.random() >= self.profile.rain_p:
            return reqs
        self.history.rain_days.append(day.date())
        keep = self.rain_rng.random(len(reqs)) < RAIN_KEEP
        return [r for r, k in zip(reqs, keep, strict=True) if k]

    def _strict_trip(self, req: _Request) -> None:
        """Chuyến của kịch bản demo: mọi lần rút số trong Chuyến lấy từ `demo_rng`."""
        main, self.rng = self.rng, self.demo_rng
        try:
            self._trip(req)
        finally:
            self.rng = main

    # ----- một Chuyến -----

    def _choose(self, req: _Request, r: Renter, need_km: float) -> Vehicle | None:
        origin = self.stations[req.origin]
        inter = origin.campus != self.stations[req.dest].campus
        order = [vt for vt, _ in sorted(r.prefs, key=lambda p: -p[1] * self._u(0.5, 1.5))]
        for vt in order:
            if inter and vt is ET:  # scooter điện chỉ chạy trong khuôn viên
                continue
            pool = []
            for v in self.vehicles.values():
                if v.vtype is not vt or v.busy_until > req.at:
                    continue
                if v.maint_until is not None and v.maint_until > req.at:
                    continue
                if self.stations[v.station].campus != origin.campus:
                    continue
                if req.strict and v.station != req.origin:
                    continue
                if v.battery is not None and v.battery < MIN_BATTERY + need_km * DRAIN_PER_KM[vt]:
                    continue
                weight = (3.0 if v.station == req.origin else 1.0) * (2.0 if v.abuse else 1.0)
                pool.append((v, weight))
            if pool:
                return self._pick(pool)
        return None

    def _trip(self, req: _Request) -> None:
        r = self.renters[req.renter_idx]
        a, b = self.stations[req.origin], self.stations[req.dest]
        base_m = req.leisure_m if req.leisure_m is not None else route_m(a, b)
        v = self._choose(req, r, base_m / 1000)
        if v is None:  # hết xe phù hợp: lượt thuê bị mất
            self.history.lost.append(
                {
                    "at": req.at,
                    "renter_id": r.id,
                    "persona": r.persona,
                    "start_station": req.origin,
                    "end_station": req.dest,
                }
            )
            return
        scenario: tuple[datetime, str, int] | None = None
        # Tình huống hao pin bất thường chỉ gắn vào Xe điện; xe đạp thường thì để Chuyến sau.
        due = self.scenarios and not req.strict and req.at >= self.scenarios[0][0]
        if due and not (self.scenarios[0][1] == "odd_battery_drain" and v.battery is None):
            scenario = self.scenarios.pop(0)
        kind = scenario[1] if scenario else None
        if kind is None and self.rng.random() < BACKGROUND_ANOMALY_P * 2:
            kind = (
                "odd_route" if v.battery is None or self.rng.random() < 0.5 else "odd_battery_drain"
            )

        ratio = 1.0 + abs(float(self.rng.normal(0.04, 0.03)))
        if kind == "odd_route":
            ratio = self._u(2.2, 3.2)
        distance = max(150.0, base_m * ratio)
        mean, sd, lo, hi = SPEED_KMH[v.vtype]
        speed = float(np.clip(self.rng.normal(mean, sd), lo, hi))
        seconds = int(distance / 1000 / speed * 3600 + self._u(30, 120))
        started = req.at
        ended = started + timedelta(seconds=seconds)
        if ended >= self.end:
            return
        dist_km = distance / 1000

        aggr = r.aggressiveness
        counts = {
            DrivingEventKind.HARD_BRAKE: int(self.rng.poisson(0.22 * aggr * (dist_km / 2 + 0.5))),
            DrivingEventKind.HARD_ACCEL: int(self.rng.poisson(0.16 * aggr * (dist_km / 2 + 0.5))),
            DrivingEventKind.OVERSPEED: 0,
            DrivingEventKind.FALL: 0,
        }
        if v.vtype is not BK:
            lam = 0.12 * aggr**2 * (dist_km / 2 + 0.3)
            counts[DrivingEventKind.OVERSPEED] = int(self.rng.poisson(lam))
        fall_p = 0.0015 * aggr * (2.5 if v.abuse else 1.0)
        if kind == "fall" or (kind is None and self.rng.random() < fall_p):
            counts[DrivingEventKind.FALL] = 1
        falls = counts[DrivingEventKind.FALL]

        trip_id = self._id("trip")
        battery_start = battery_end = None
        if v.battery is not None:
            wear = 1 + 0.0004 * v.km_total
            style = 1 + 0.03 * (
                counts[DrivingEventKind.HARD_ACCEL] + counts[DrivingEventKind.OVERSPEED]
            )
            drain = dist_km * DRAIN_PER_KM[v.vtype] * v.factor * wear * style
            drain *= float(self.rng.normal(1.0, 0.04))
            if kind == "odd_battery_drain":
                drain *= self._u(2.5, 3.5)
            battery_start = round(v.battery)
            v.battery = max(1.0, v.battery - drain)
            battery_end = min(battery_start, round(v.battery))
        tilt = float(np.clip(self.rng.normal(9, 3), 2, 25))
        if falls:
            tilt = self._u(65, 88)
        penalty = sum(self.weights[k] * n for k, n in counts.items())
        rates = self.tariffs[(r.kind, v.vtype)]
        fare = compute_fare(rates, seconds, round(distance))
        anomaly = kind or ("fall" if falls else None)
        self.history.trips.append(
            {
                "id": trip_id,
                "renter_id": r.id,
                "vehicle_code": v.code,
                "vehicle_type": v.vtype.value,
                "renter_kind": r.kind.value,
                "start_station": a.name,
                "end_station": b.name,
                "start_campus": a.campus.value,
                "end_campus": b.campus.value,
                "started_at": started,
                "ended_at": ended,
                "distance_m": round(distance),
                "fare": fare.total,
                "battery_start": battery_start,
                "battery_end": battery_end,
                "max_tilt_deg": round(tilt, 1),
                "route_ratio": round(ratio, 3),
                "driving_score": max(0, 100 - penalty),
                "anomaly": anomaly,
                "scenario": scenario[2] if scenario else None,
            }
        )
        for ev_kind, n in counts.items():
            for _ in range(n):
                ts = started + timedelta(seconds=self._u(5, max(6, seconds - 5)))
                self._event(v.code, trip_id, ev_kind, ts)

        v.station = b.name
        v.busy_until = ended + timedelta(minutes=1)
        v.km_total += dist_km
        v.km_since += dist_km
        v.falls_since += falls
        v.brakes_since += counts[DrivingEventKind.HARD_BRAKE]
        # Nguy cơ hỏng trong Chuyến: theo km, có hệ số hao mòn tích lũy từ lần bảo trì gần nhất.
        wear = v.km_since / WEAR_KM + WEAR_FALL * v.falls_since + WEAR_BRAKE * v.brakes_since
        hazard = HAZARD_PER_KM * dist_km * (1 + wear**WEAR_POWER) + HAZARD_FALL * falls
        hazard *= v.fragility
        if self.rng.random() < 1 - math.exp(-hazard):
            self._damage(v, ended - timedelta(seconds=self._u(0, seconds / 2)), trip_id, falls > 0)

    def _event(self, code: str, trip_id: uuid.UUID | None, kind: DrivingEventKind, ts: datetime):
        self.history.events.append(
            {
                "id": self._id("event"),
                "vehicle_code": code,
                "trip_id": trip_id,
                "kind": kind.value,
                "ts": ts,
            }
        )

    def _damage(self, v: Vehicle, at: datetime, trip_id: uuid.UUID | None, fell: bool) -> None:
        if fell or v.falls_since >= 2:
            options = [
                (DamageCategory.BROKEN, 0.55),
                (DamageCategory.HANDLEBAR, 0.3),
                (DamageCategory.OTHER, 0.15),
            ]
        else:
            brake_w = 0.2 + min(0.3, 0.01 * v.brakes_since)
            options = [
                (DamageCategory.TIRE, 0.3),
                (DamageCategory.BRAKE, brake_w),
                (DamageCategory.HANDLEBAR, 0.1),
                (DamageCategory.OTHER, 0.15),
            ]
            if v.vtype is not ET:
                options.append((DamageCategory.CHAIN_PEDAL, 0.25))
        category = self._pick(options)
        major_p = 0.6 if category is DamageCategory.BROKEN else 0.25
        severity = DamageSeverity.MAJOR if self.rng.random() < major_p else DamageSeverity.MINOR
        self.history.damages.append(
            {
                "id": self._id("damage"),
                "vehicle_code": v.code,
                "trip_id": trip_id,
                "reported_at": at,
                "category": category.value,
                "severity": severity.value,
            }
        )
        begin = at + timedelta(hours=self._u(0.5, 3.0))
        days = self._u(2, 3) if severity is DamageSeverity.MAJOR else self._u(0.5, 1.2)
        finish = begin + timedelta(days=days)
        if finish >= self.end:
            finish = self.end - timedelta(minutes=1)
        if finish > begin:
            self.history.maintenance.append(
                {
                    "id": self._id("maintenance"),
                    "vehicle_code": v.code,
                    "started_at": begin,
                    "ended_at": finish,
                    "reason": "damage",
                }
            )
        v.maint_until = finish
        v.km_since = 0.0
        v.falls_since = 0
        v.brakes_since = 0
        if v.battery is not None:
            v.battery = 100.0

    def _night(self, day: datetime) -> None:
        """Cuối ngày: đổ xe khi đỗ, hỏng khi đỗ, điều xe về bãi nhà, sạc Xe dưới 70%."""
        for v in self.vehicles.values():
            if v.maint_until is not None and v.maint_until > day + timedelta(hours=23):
                continue
            parked_falls = int(self.rng.poisson(PARKED_FALL_RATE[v.abuse]))
            for _ in range(parked_falls):
                ts = day + timedelta(hours=self._u(6, 23))
                self._event(v.code, None, DrivingEventKind.FALL, ts)
            v.falls_since += parked_falls
            hazard = (PARKED_BASE + PARKED_FALL * parked_falls) * v.fragility
            if self.rng.random() < 1 - math.exp(-hazard):
                self._damage(v, day + timedelta(hours=self._u(22, 23.5)), None, parked_falls > 0)
            v.station = v.home
            if v.battery is not None and v.battery < 70:
                v.battery = 100.0


def _flat(groups: list) -> Iterator[tuple[Any, tuple[str, VehicleType]]]:
    for spec, rows in groups:
        for row in rows:
            yield spec, row


def default_end() -> date:
    """Ngày kết thúc mặc định: hôm nay theo giờ Việt Nam; dữ liệu dừng trước 0 giờ hôm nay."""
    from app.core import clock

    return clock.now().astimezone(TZ).date()


def generate(
    profile: str = "ml",
    seed: int = DEFAULT_SEED,
    end: date | None = None,
    *,
    demo: bool = False,
    rain_p: float = 0.0,
) -> History:
    """`demo` bật kịch bản "Bãi tòa N1 hết xe 16–17 giờ ngày thường" (luồng số riêng).

    `rain_p` > 0 bật ngày mưa cho phân tích độ nhạy (C3), cũng trên luồng số riêng.
    """
    chosen = PROFILES[profile]
    if rain_p:
        chosen = replace(chosen, rain_p=rain_p)
    return Generator(chosen, seed, end or default_end(), demo=demo).run()


def to_utc(at: datetime) -> datetime:
    return at.astimezone(UTC)
