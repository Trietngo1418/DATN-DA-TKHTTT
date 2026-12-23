"""Mô hình khách mô phỏng: khách đến đúng phân bố đã cho, luật chọn Xe, chạy khô. Không cần CSDL."""

import math
import random
from collections import Counter
from statistics import mean

import pytest

from app.modules.simcontrol import npc_model as m
from app.modules.simcontrol.npc_model import NpcScenario as S

RUNS = 30
TIMED = [c for c in S if not m.SCENARIOS[c].endless]


def _bin(code: S, t: float) -> int:
    return int((t - m.SCENARIOS[code].start) / m.BIN_H)


def _chi_critical(df: int) -> float:
    """Phân vị 95% của khi bình phương (xấp xỉ Wilson–Hilferty)."""
    k = 2 / (9 * df)
    return df * (1 - k + 1.645 * math.sqrt(k)) ** 3


def test_cung_hat_giong_cung_khach_va_khong_ai_den_ngoai_khung_gio() -> None:
    p = m.profile()
    for code in TIMED:
        sc = m.SCENARIOS[code]
        a = m.arrivals(code, 7)
        assert a == m.arrivals(code, 7) and a != m.arrivals(code, 8)
        assert [x.t for x in a] == sorted(x.t for x in a)
        for x in a:
            assert sc.start <= x.t < sc.end
            assert p.rate_at(x.origin, x.t) > 0
            assert x.dest != x.origin and x.distance_m > 0
            assert not (p.inter(x.origin, x.dest) and x.want == "e_scooter")


def test_so_khach_trung_binh_khop_du_kien() -> None:
    for code in TIMED:
        want = m.expected(code).total
        got = mean(len(m.arrivals(code, i)) for i in range(200))
        assert abs(got - want) < 3 * math.sqrt(want / 200), code


@pytest.mark.parametrize("code", TIMED)
def test_khach_den_theo_bai_va_15_phut_qua_khi_binh_phuong_va_ks(code: S) -> None:
    e = m.expected(code)
    seen: Counter[tuple[str, int]] = Counter()
    times: list[float] = []
    for i in range(RUNS):
        for a in m.arrivals(code, i):
            seen[(a.origin, _bin(code, a.t))] += 1
            times.append(e.at(a.t) / e.total)
    big = [c for c, v in e.cells.items() if v * RUNS >= 5]
    chi = sum((seen[c] - e.cells[c] * RUNS) ** 2 / (e.cells[c] * RUNS) for c in big)
    df = len(big)
    rest = sum(v for c, v in e.cells.items() if c not in set(big)) * RUNS
    if rest >= 5:
        chi += (sum(n for c, n in seen.items() if c not in set(big)) - rest) ** 2 / rest
        df += 1
    assert chi < _chi_critical(df)
    # Đổi thang thời gian: Λ(t)/Λ(T) phải đều trên (0, 1).
    times.sort()
    n = len(times)
    d = max(max((i + 1) / n - u, u - i / n) for i, u in enumerate(times))
    assert d < 1.358 / math.sqrt(n)


def test_mua_la_tap_con_cua_tan_lop_cung_hat_giong() -> None:
    dry = {(a.t, a.origin, a.dest) for a in m.arrivals(S.CLASS_END, 3)}
    wet = {(a.t, a.origin, a.dest) for a in m.arrivals(S.RAIN, 3)}
    assert wet and wet < dry


def test_xac_suat_di_bo_dung_cac_diem_cong_bo() -> None:
    for d, want in ((45.7, 0.90), (182.9, 0.75), (320.0, 0.50), (457.2, 0.0), (1000, 0.0)):
        assert m.walk_accept(d) == pytest.approx(want)
    assert m.walk_accept(457.1) == pytest.approx(0.05, abs=0.001)


def _arrival(**kw) -> m.Arrival:
    base = dict(
        t=7.0,
        origin="Bãi quảng trường",
        dest="Bãi ký túc xá",
        want="bike",
        distance_m=300.0,
        walk_u=0.0,
        strict=False,
        aggressiveness=1.0,
        key="x",
    )
    return m.Arrival(**{**base, **kw})


def _pick(a: m.Arrival, units: list[m.Unit], hold: int = 0) -> m.Pick | None:
    return m.choose(
        a, lambda s: m.offered((u for u in units if u.station == s), hold), random.Random(1)
    )


def test_chon_xe_dung_loai_roi_loai_khac_roi_di_bo_khong_co_thi_bo_di() -> None:
    here, n1 = "Bãi quảng trường", "Bãi tòa N1"
    bike, scooter = m.Unit("B", "bike", here, None), m.Unit("S", "e_scooter", here, 80)
    away = m.Unit("X", "bike", n1, None)
    assert _pick(_arrival(), [bike, scooter, away]).unit is bike
    assert _pick(_arrival(), [scooter, away]).unit is scooter
    got = _pick(_arrival(), [away])
    assert got.unit is away and got.station == n1 and got.walked_m > 0
    # Không chịu đi bộ, hoặc chỉ lấy Xe ở đúng bãi.
    assert _pick(_arrival(walk_u=0.99), [away]) is None
    assert _pick(_arrival(strict=True), [away]) is None
    # Pin không đủ; scooter không sang Cơ sở khác; Xe chừa cho khách thật.
    assert _pick(_arrival(), [m.Unit("S", "e_scooter", here, 25.5)]) is None
    assert _pick(_arrival(dest="Bãi cổng chính B"), [scooter]) is None
    assert _pick(_arrival(), [bike], hold=1) is None


def test_chua_xe_nhieu_pin_nhat_moi_loai() -> None:
    units = [m.Unit(c, "e_bike", "x", b) for c, b in (("a", 50), ("b", 90), ("c", 70))]
    assert [u.code for u in m.offered(units, 1)] == ["a", "c"]
    assert m.offered(units, 3) == []


def test_chay_kho_can_bang_so_dem_va_nhieu_khach_hon_thi_mat_nhieu_hon() -> None:
    fleet = m.home_fleet()
    rush = m.replicate(S.MORNING_RUSH, fleet, RUNS)
    assert all(0 <= r.lost <= r.arrived and r.lost == r.lost_by.total() for r in rush)
    # Đội xe truyền vào không bị đổi.
    assert fleet == m.home_fleet()
    lost = {c: mean(r.lost for r in m.replicate(c, fleet, RUNS)) for c in TIMED}
    assert lost[S.RAIN] < lost[S.CLASS_END] < lost[S.EVENT_B]
    # Buổi sáng thiếu Xe rõ nhất ở Cơ sở B.
    by = sum((r.lost_by for r in rush), Counter())
    assert by.most_common(1)[0][0] == "Bãi cổng chính B"
    r = m.lost_range(rush)
    assert r.low <= r.mean <= r.high


def test_duong_du_kien_tang_dan_va_dai_95() -> None:
    for code in TIMED:
        c = m.curve(code)
        assert len(c) == m.CURVE_POINTS + 1
        assert c[0].expected == 0 and c[-1].t == m.SCENARIOS[code].minutes
        assert c[-1].expected == pytest.approx(m.expected(code).total, abs=0.01)
        assert all(p.low <= p.expected <= p.high for p in c if p.expected >= 1)
        assert all(a.expected <= b.expected for a, b in zip(c, c[1:], strict=False))


def test_su_kien_lai_ti_le_theo_quang_duong() -> None:
    rng = random.Random(5)
    many = [m.driving_events(_arrival(), 2000, rng) for _ in range(4000)]
    brakes = sum(k == "hard_brake" for ev in many for _, k in ev) / len(many)
    assert brakes == pytest.approx(0.22 * 1.5, abs=0.04)
    assert all(0 < part < 1 for ev in many for part, _ in ev)


def test_khong_co_duong_thi_doi_sang_bai_co_tuyen_luu_san() -> None:
    n1, a, b = "Bãi tòa N1", "Bãi cổng chính A", "Bãi cổng chính B"
    assert m.stored_destination("Bãi giảng đường", b, "e_bike") == b
    assert m.stored_destination(n1, a, "e_bike") == b
    assert m.stored_destination(a, n1, "bike") == "Bãi quảng trường"
    # Scooter không có tuyến ra khỏi Cơ sở B.
    assert m.stored_destination(b, a, "e_scooter") is None


def test_khach_lai_rai_chi_toi_bai_con_xe_chua_phan_cho_nguoi_thue_that() -> None:
    fleet = [m.Unit(u.code, u.kind, u.station, u.battery) for u in m.home_fleet()]
    rng = random.Random(3)
    seen: Counter[str] = Counter()
    for i in range(600):
        by = {s: [u for u in fleet if u.station == s] for s in m.profile().stations}
        offers = {s: m.steady_offer(us, 1) for s, us in by.items()}
        a = m.next_guest(12.0, offers, {s: len(us) for s, us in by.items()}, rng)
        if a is None:
            continue
        got = m.choose(a, lambda s, o=offers: o[s], random.Random(i))
        assert got is not None and got.walked_m == 0 and got.station == a.origin
        same = [u for u in by[a.origin] if u.kind == got.unit.kind]
        assert len(same) > (2 if got.unit.kind == "e_scooter" else 1)
        assert got.unit.battery is None or got.unit.battery >= m.STEADY_BATTERY
        got.unit.station = a.dest
        seen[a.dest] += 1
    # Chạy lâu mà xe vẫn rải ở mọi bãi, không dồn về một chỗ.
    left = Counter(u.station for u in fleet)
    assert set(left) == set(m.profile().stations) and max(left.values()) <= len(fleet) * 0.4
    assert seen.total() > 500


def test_khach_lai_rai_het_xe_thi_khong_ai_toi_va_chan_chuyen_lien_co_so() -> None:
    p, rng = m.profile(), random.Random(1)
    assert m.next_guest(9.0, {s: [] for s in p.stations}, {}, rng) is None
    offers = {s: [m.Unit(f"{s}-{i}", "bike", s, None) for i in range(3)] for s in p.stations}
    got = [m.next_guest(9.0, offers, {}, rng, inter_ok=False) for _ in range(80)]
    assert any(got) and not any(p.inter(a.origin, a.dest) for a in got if a)
    assert all(p.distance_m(a.origin, a.dest) >= m.STEADY_MIN_M for a in got if a)
    shut = [m.next_guest(9.0, offers, {}, rng, closed={"Bãi tòa N1"}) for _ in range(80)]
    assert any(shut) and not any(a.dest == "Bãi tòa N1" for a in shut if a)
