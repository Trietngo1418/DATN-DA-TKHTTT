"""Bộ sinh lịch sử cho học máy (story 11.1): tất định, đủ kiểu Người thuê, luật hao mòn và hỏng."""

import hashlib
from datetime import date, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import pytest

from app.core.enums import RenterKind, VehicleType
from app.ml.data import frames_from_history
from app.ml.models import forecast, risk
from app.ml.models.base import split_point
from app.modules.catalog.pricing import TariffRates, compute_fare
from app.seed import catalog_data
from app.seed.history import (
    DEFAULT_SEED,
    RUSH_RENTERS,
    RUSH_STATION,
    Generator,
    History,
    generate,
)

END = date(2026, 12, 14)
TZ = ZoneInfo("Asia/Ho_Chi_Minh")


@pytest.fixture(scope="module")
def ml() -> History:
    return generate("ml", DEFAULT_SEED, END)


def test_cung_seed_ra_cung_du_lieu(ml: History) -> None:
    again = generate("ml", DEFAULT_SEED, END)
    assert again.trips == ml.trips
    assert again.events == ml.events
    assert again.damages == ml.damages
    assert again.renters == ml.renters
    other = generate("ml", DEFAULT_SEED + 1, END)
    assert other.trips != ml.trips


def test_vai_nghin_chuyen_moc_thoi_gian_truoc_ngay_ket_thuc(ml: History) -> None:
    assert 4000 <= len(ml.trips) <= 9000
    for t in ml.trips:
        assert ml.start <= t["started_at"] < t["ended_at"] < ml.end
    assert all(e["ts"] < ml.end for e in ml.events)
    assert all(d["reported_at"] < ml.end for d in ml.damages)
    assert all(m["started_at"] < m["ended_at"] < ml.end for m in ml.maintenance)


def test_pin_chi_xe_dien_va_cuoc_tinh_bang_ham_cuoc_duy_nhat(ml: History) -> None:
    kinds = {r["id"]: r["renter_kind"] for r in ml.renters}
    for t in ml.trips[:500]:
        if t["vehicle_type"] == VehicleType.BIKE:
            assert t["battery_start"] is None and t["battery_end"] is None
        else:
            assert 0 < t["battery_end"] <= t["battery_start"] <= 100
        rates = TariffRates(
            *catalog_data.TARIFFS[RenterKind(kinds[t["renter_id"]])][VehicleType(t["vehicle_type"])]
        )
        seconds = int((t["ended_at"] - t["started_at"]).total_seconds())
        assert t["fare"] == compute_fare(rates, seconds, t["distance_m"]).total


def test_pin_hao_theo_quang_duong(ml: History) -> None:
    trips = pd.DataFrame(ml.trips)
    e = trips[trips.vehicle_type == "e_bike"]
    corr = e.distance_m.corr(e.battery_start - e.battery_end)
    assert corr > 0.8


def test_ba_kieu_gai_san_moi_kieu_tu_20_nguoi_va_3_chuyen_trong_30_ngay(ml: History) -> None:
    renters = pd.DataFrame(ml.renters)
    trips = pd.DataFrame(ml.trips)
    last30 = trips[trips.started_at >= ml.end - timedelta(days=30)]
    n30 = last30.groupby("renter_id").size()
    for persona in ("inter_campus_peak", "short_on_campus", "weekend"):
        ids = renters[renters.persona == persona].id
        assert len(ids) >= 20
        assert (ids.map(n30).fillna(0) >= 3).all(), persona
    night = renters[renters.persona == "night_owl"].id
    assert len(night) == 3
    assert (night.map(n30).fillna(0) >= 3).all()


def test_dung_10_tinh_huong_bat_thuong_o_tuan_cuoi(ml: History) -> None:
    marked = [t for t in ml.trips if t["scenario"] is not None]
    assert sorted(t["scenario"] for t in marked) == list(range(1, 11))
    assert all(t["started_at"] >= ml.end - timedelta(days=7) for t in marked)
    kinds = pd.Series([t["anomaly"] for t in marked]).value_counts().to_dict()
    assert kinds == {"fall": 4, "odd_route": 3, "odd_battery_drain": 3}


def test_bao_hong_tang_theo_km_va_do_xe(ml: History) -> None:
    frames = frames_from_history(ml)
    # Xe chạy nhiều km từ lần bảo trì gần nhất hỏng trong 7 ngày nhiều hơn hẳn Xe vừa bảo trì.
    x, y = risk.training_set(frames, split_point(frames))
    high_km = x.km_since_maintenance >= x.km_since_maintenance.quantile(0.75)
    low_km = x.km_since_maintenance <= x.km_since_maintenance.quantile(0.25)
    assert y[high_km].mean() > 2 * y[low_km].mean()
    # Chuyến có đổ xe hay kèm Báo hỏng; Xe hay bị đổ (cả khi đỗ) có nhiều Báo hỏng.
    events, trips, damages = frames.events, frames.trips, frames.damages
    fell = trips.id.isin(events[(events.kind == "fall") & events.trip_id.notna()].trip_id)
    broke = trips.id.isin(damages.trip_id.dropna())
    assert broke[fell].mean() > 10 * broke[~fell].mean()
    per_vehicle = pd.DataFrame(
        {
            "falls": events[events.kind == "fall"].groupby("vehicle_code").size(),
            "damages": damages.groupby("vehicle_code").size(),
        }
    ).fillna(0)
    assert per_vehicle.falls.corr(per_vehicle.damages) > 0.5


def test_ho_so_bao_cao_khoang_mot_nghin_chuyen_khong_gai_bat_thuong() -> None:
    report = generate("report", DEFAULT_SEED, END)
    assert 700 <= len(report.trips) <= 2000
    assert all(t["scenario"] is None for t in report.trips)
    assert (report.end - report.start).days == 21


def _fingerprint(h: History) -> str:
    m = hashlib.sha256()
    for name in ("renters", "trips", "events", "damages", "maintenance"):
        for row in getattr(h, name):
            m.update(repr(sorted(row.items())).encode())
    m.update(repr(sorted(h.vehicles_added.items())).encode())
    return m.hexdigest()[:16]


def test_luong_so_chinh_khong_doi_khi_them_kich_ban(ml: History) -> None:
    """Kịch bản demo, dữ liệu phụ (B0, C1, C3) chạy luồng số riêng: bộ mặc định giữ nguyên."""
    assert (len(ml.trips), _fingerprint(ml)) == (6049, "af46a7253f70aeca")
    report = generate("report", DEFAULT_SEED, END)
    assert (len(report.trips), _fingerprint(report)) == (1091, "2c4bbf470e2e3193")


def test_kich_ban_demo_tan_lop_o_toa_n1_chi_ngay_thuong(ml: History) -> None:
    demo = generate("ml", DEFAULT_SEED, END, demo=True)
    added = {r["id"] for r in demo.renters} - {r["id"] for r in ml.renters}
    assert len(added) == RUSH_RENTERS
    assert demo.renters[: len(ml.renters)] == ml.renters
    rush = [t for t in demo.trips if t["renter_id"] in added]
    assert rush and all(t["start_station"] == RUSH_STATION for t in rush)
    local = [t["started_at"].astimezone(TZ) for t in rush]
    assert all(at.weekday() < 5 and 15 <= at.hour <= 17 for at in local)

    # Cao điểm 16–17 giờ ngày thường ở N1 đông hơn hẳn bộ thường: nhóm tan lớp lấy gần hết Xe.
    def peak(h: History) -> float:
        days = {t["started_at"].astimezone(TZ).date() for t in h.trips}
        weekdays = sum(d.weekday() < 5 for d in days)
        n = sum(
            t["start_station"] == RUSH_STATION
            and t["started_at"].astimezone(TZ).weekday() < 5
            and t["started_at"].astimezone(TZ).hour == 16
            for t in h.trips
        )
        return n / weekdays

    assert peak(demo) > peak(ml) + 3


def test_luot_mat_ghi_du_moi_yeu_cau_khong_xe(monkeypatch: pytest.MonkeyPatch) -> None:
    """C1: mỗi yêu cầu thành đúng một Chuyến, hoặc một lượt mất, hoặc bị cắt ở cuối lịch sử."""
    outcomes = {"trip": 0, "lost": 0, "cut": 0}
    original = Generator._trip

    def counted(self: Generator, req) -> None:  # noqa: ANN001
        trips, lost = len(self.history.trips), len(self.history.lost)
        original(self, req)
        grew = (len(self.history.trips) - trips, len(self.history.lost) - lost)
        if grew == (1, 0):
            outcomes["trip"] += 1
        elif grew == (0, 1):
            outcomes["lost"] += 1
        else:
            assert grew == (0, 0)
            assert req.at > self.end - timedelta(hours=3)  # Chuyến chưa kịp trả trước khi hết
            outcomes["cut"] += 1

    monkeypatch.setattr(Generator, "_trip", counted)
    h = generate("ml", DEFAULT_SEED, END)
    assert outcomes["trip"] == len(h.trips) == 6049
    assert outcomes["lost"] == len(h.lost)
    assert outcomes["cut"] < 10
    for row in h.lost:
        assert h.start <= row["at"] < h.end
        assert row["renter_id"] in {r["id"] for r in h.renters}


def test_luot_mat_khoang_4_phan_tram_don_o_cong_b_buoi_sang(ml: History) -> None:
    frames = frames_from_history(ml)
    share = len(ml.lost) / (len(ml.trips) + len(ml.lost))
    assert 0.02 <= share <= 0.07
    grid = forecast.counts(frames)
    grid["lost"] = forecast.lost_counts(frames, grid)
    gate_b = grid[(grid.station == "Bãi cổng chính B") & (grid.slot == 0)]
    assert gate_b.lost.sum() / (gate_b.n + gate_b.lost).sum() > 0.30
    # Lượt mất lọc theo mốc thời gian như mọi khung khác.
    cut = frames.until(split_point(frames).to_pydatetime())
    assert len(cut.lost) < len(frames.lost)
    assert (cut.lost["at"] <= split_point(frames)).all()


def test_danh_gia_du_bao_bao_nhu_cau_that_khi_biet_luot_mat(ml: History) -> None:
    frames = frames_from_history(ml)
    metrics = {m.key: m for m in forecast.evaluate(frames, DEFAULT_SEED).metrics}
    # Số đã báo cáo giữ nguyên; hai chỉ số mới chỉ thêm vào.
    assert (metrics["mape"].model, metrics["mape"].baseline) == (0.1777, 0.2218)
    assert 0.0 < metrics["lost_share"].model < 0.1
    assert metrics["mape_demand"].model > metrics["mape"].model  # đoán thấp nơi thiếu xe
    no_lost = frames_from_history(ml)
    no_lost.lost = no_lost.lost.iloc[0:0]
    keys = {m.key for m in forecast.evaluate(no_lost, DEFAULT_SEED).metrics}
    assert "lost_share" not in keys and "mape_demand" not in keys
