"""Thẩm định đầu vào trình sinh và độ nhạy theo ngày mưa (C3)."""

from datetime import date
from pathlib import Path

import pytest

from app.ml.data import frames_from_history
from app.ml.eval import input_check as ic
from app.ml.features import TZ
from app.seed.history import DEFAULT_SEED, RAIN_KEEP, History, generate

END = date(2026, 12, 14)


@pytest.fixture(scope="module")
def ml() -> History:
    return generate("ml", DEFAULT_SEED, END)


@pytest.fixture(scope="module")
def rainy() -> History:
    return generate("ml", DEFAULT_SEED, END, rain_p=0.5)


def test_tat_co_mua_thi_du_lieu_y_het(ml: History) -> None:
    again = generate("ml", DEFAULT_SEED, END, rain_p=0.0)
    assert again.trips == ml.trips and again.lost == ml.lost
    assert ml.rain_days == []


def test_ngay_mua_bot_khoang_40_phan_tram_yeu_cau(ml: History, rainy: History) -> None:
    assert 20 <= len(rainy.rain_days) <= 43  # nhị thức(63; 0,5)
    wet = set(rainy.rain_days)

    def per_day(h: History) -> dict[date, int]:
        out: dict[date, int] = {}
        for t in [*h.trips, *h.lost]:
            d = t["started_at" if "started_at" in t else "at"].astimezone(TZ).date()
            out[d] = out.get(d, 0) + 1
        return out

    before, after = per_day(ml), per_day(rainy)
    dry_days = [d for d in before if d not in wet]
    wet_days = [d for d in before if d in wet]
    kept = sum(after.get(d, 0) for d in wet_days) / sum(before[d] for d in wet_days)
    assert abs(kept - RAIN_KEEP) < 0.05
    # Ngày khô không giữ nguyên từng yêu cầu: bỏ bớt Chuyến làm luồng số chính lệch đi từ ngày mưa
    # đầu tiên. Đây là một lần sinh mới, nên chỉ tổng số yêu cầu ngày khô là xấp xỉ như cũ.
    dry = sum(after.get(d, 0) for d in dry_days) / sum(before[d] for d in dry_days)
    assert abs(dry - 1) < 0.05


def test_so_luot_moi_o_phan_tan_duoi_muc_poisson(ml: History, rainy: History) -> None:
    calm = ic.dispersion(frames_from_history(ml))
    assert calm.cells >= 20
    assert calm.median_ratio < 0.5 and calm.p_under < 0.001
    wet = ic.dispersion(frames_from_history(rainy))
    # Hướng đúng: mưa làm số lượt dao động hơn. So chỉ số gộp chia bậc tự do (0,26 → 0,60).
    assert wet.statistic / wet.df > calm.statistic / calm.df + 0.2
    assert ic._spread(calm) == "ít hơn"


def test_gio_den_buoi_sang_khong_deu(ml: History) -> None:
    u = ic.rush_uniformity(frames_from_history(ml))
    assert u.n > 500 and u.p < 0.001
    assert u.early_share > u.early_expected + 0.2


def test_do_nhay_tach_do_phu_ngay_mua_ngay_kho() -> None:
    sv = ic.sensitivity([DEFAULT_SEED, DEFAULT_SEED + 1], 1, END, 0.5)
    assert sv.coverage_wet is not None and 0 < sv.coverage_wet <= 1
    assert 0 < sv.coverage_dry <= 1
    lo, hi = sv.model_ci
    assert lo < sv.summary.model_mape < hi
    calm = ic.sensitivity([DEFAULT_SEED, DEFAULT_SEED + 1], 1, END, 0.0)
    assert calm.coverage_wet is None


def test_lenh_ghi_bao_cao(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    out = tmp_path / "c3.md"
    assert ic.main(["--out", str(out)]) == 0
    text = out.read_text(encoding="utf-8")
    assert "phân phối đều" in text and "Poisson" in text and "## Kết luận" in text
    assert ic.main(["--sensitivity", "--seeds", "1"]) == 1
    assert "--seeds ≥ 2" in capsys.readouterr().err
