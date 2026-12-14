"""Kiểm thử cuốn chiếu cho dự báo lượt thuê (C2): không nhìn trước, thống kê gộp theo seed."""

import math
from datetime import date, datetime, time, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from scipy import stats

from app.ml.data import HistoryFrames, frames_from_history
from app.ml.eval import backtest as bt
from app.ml.features import TZ
from app.ml.models import forecast
from app.ml.results import MIN_INTERVAL_LEVEL
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate

END = date(2026, 12, 14)


@pytest.fixture(scope="module")
def frames() -> HistoryFrames:
    return frames_from_history(generate("ml", DEFAULT_SEED, END))


@pytest.fixture(scope="module")
def folds(frames: HistoryFrames) -> list[dict]:
    return forecast.backtest(frames, ML_SEED, 3)


def test_moi_tuan_thu_chi_hoc_cac_ngay_truoc_no(folds: list[dict]) -> None:
    assert len(folds) == 3
    last_day = END - timedelta(days=1)
    assert folds[-1]["test_last"] == last_day
    for i, f in enumerate(folds):
        assert f["train_last"] < f["test_start"]
        assert f["test_last"] - f["test_start"] == timedelta(days=6)
        if i:
            assert f["test_start"] == folds[i - 1]["test_last"] + timedelta(days=1)


def test_cat_bo_du_lieu_sau_tuan_thu_khong_doi_ket_qua(
    frames: HistoryFrames, folds: list[dict]
) -> None:
    """Không nhìn trước: xóa mọi thứ sau tuần thử thì số của tuần đó giữ nguyên."""
    first = folds[0]
    cut_at = datetime.combine(first["test_last"] + timedelta(days=1), time(), TZ)
    cut = frames.until(cut_at)
    cut.end = cut_at
    alone = forecast.backtest(cut, ML_SEED, 1)[0]
    keys = ("mape", "base_mape", "deviance", "base_deviance", "lost_share", "mape_demand")
    for key in (*keys, "coverage", "coverage_nominal", "coverage_poisson", "interval_level"):
        assert alone[key] == pytest.approx(first[key]), key
    # Mức của khoảng chỉ học từ các ngày trước tuần thử: bỏ luôn tuần thử vẫn ra cùng mức.
    start = datetime.combine(first["test_start"], time(), TZ)
    before = frames.until(start)
    before.end = start
    grid = forecast.add_lags(forecast.counts(before))
    level, cells = forecast.calibrate(grid, pd.Timestamp(start), ML_SEED)
    assert (level, cells) == (pytest.approx(first["interval_level"]), 6 * 7 * 6)


def test_tuan_cuoi_trung_so_danh_gia_hien_tai(frames: HistoryFrames, folds: list[dict]) -> None:
    last = folds[-1]
    assert (round(last["mape"], 4), round(last["base_mape"], 4)) == (0.1777, 0.2218)
    ev = forecast.evaluate(frames, ML_SEED)
    metrics = {m.key: m for m in ev.metrics}
    assert metrics["mape"].model == round(last["mape"], 4)
    assert metrics["deviance"].model == round(last["deviance"], 4)
    # Độ lệch Poisson của mốc: dự báo 0 làm độ lệch không xác định, nên chặn dưới.
    assert math.isfinite(last["base_deviance"]) and last["base_deviance"] > 0
    assert last["lost_share"] is not None and last["mape_demand"] > last["mape"]


def test_khoang_hieu_chinh_moi_tuan_thu(folds: list[dict]) -> None:
    for f in folds:
        assert MIN_INTERVAL_LEVEL <= f["interval_level"] < forecast.INTERVAL
        # Khoảng Poisson 80% chưa hiệu chỉnh phủ gần hết; khoảng đã hiệu chỉnh hẹp hơn hẳn.
        assert f["coverage_poisson"] > 0.95 > f["coverage"] > 0.75


def test_kiem_lui_10_seed_phu_gan_80_phan_tram() -> None:
    """Đúng lần đo của bảng kết quả (10 seed × 3 tuần thử): độ phủ lệch 80% không quá 3 điểm."""
    rows = bt.run(list(range(DEFAULT_SEED, DEFAULT_SEED + 10)), 3, END)
    real = float(np.mean([r["coverage"] for r in rows]))
    poisson = float(np.mean([r["coverage_poisson"] for r in rows]))
    assert abs(real - forecast.INTERVAL) <= bt.COVERAGE_TOL, real
    assert abs(poisson - forecast.INTERVAL) > bt.COVERAGE_TOL  # chưa hiệu chỉnh thì trượt
    text = bt.report(rows, bt.summarize(rows), command="x", end=END, seconds=1)
    assert "trong dung sai 3 điểm: khoảng phủ đúng như hứa" in text


def test_khoang_tin_cay_tinh_tren_trung_binh_moi_seed() -> None:
    rng = np.random.default_rng(0)
    rows = [
        {
            "seed": s,
            "mape": m,
            "base_mape": m + d,
            "deviance": 1.0,
            "base_deviance": 1.2,
        }
        for s in range(8)
        for m, d in zip(rng.uniform(0.15, 0.25, 3), rng.normal(0.02, 0.01, 3), strict=True)
    ]
    s = bt.summarize(rows)
    assert (s.seeds, s.folds) == (8, 3)
    df = pd.DataFrame(rows)
    per_seed = df.groupby("seed")[["mape", "base_mape"]].mean() * 100
    diff = per_seed.base_mape - per_seed.mape
    lo, hi = stats.t.interval(0.95, 7, loc=diff.mean(), scale=stats.sem(diff))
    assert s.ci == pytest.approx((lo, hi))
    assert s.diff_mean == pytest.approx(diff.mean())
    # Kiểm định t ghép cặp trên trung bình mỗi seed = kiểm định t một mẫu trên hiệu.
    assert s.p_value == pytest.approx(stats.ttest_1samp(diff, 0).pvalue)
    assert s.wins == int((df.mape < df.base_mape).sum())


def _rows(diffs: list[float]) -> list[dict]:
    return [
        {
            "seed": i,
            "test_start": date(2026, 12, 7),
            "test_last": date(2026, 12, 13),
            "train_last": date(2026, 12, 6),
            "mape": 0.2,
            "base_mape": 0.2 + d,
            "deviance": 1.0,
            "base_deviance": 1.0,
        }
        for i, d in enumerate(diffs)
    ]


def test_mot_seed_hoac_chenh_bang_nhau_thi_khong_co_khoang_tin_cay() -> None:
    for rows in (_rows([0.02]), _rows([0.1 / 3] * 5)):
        s = bt.summarize(rows)
        assert all(math.isnan(v) for v in (*s.ci, s.t_stat, s.p_value))
        text = bt.report(rows, s, command="x", end=END, seconds=1)
        assert "Không tính được khoảng tin cậy" in text and "nan" not in text


def test_mo_hinh_kem_hon_thi_khoang_tin_cay_cung_chieu_voi_loi_ket() -> None:
    rows = _rows([-0.01, -0.012, -0.008, -0.01])
    s = bt.summarize(rows)
    assert s.diff_mean < 0 and s.ci[1] < 0
    text = bt.report(rows, s, command="x", end=END, seconds=1)
    assert "sai nhiều hơn mốc 1,0 điểm" in text
    lo, hi = -s.ci[1], -s.ci[0]
    assert f"là {lo:.1f} đến {hi:.1f} điểm".replace(".", ",") in text


def test_so_seed_can_cho_nua_do_rong() -> None:
    # Độ lệch chuẩn 1,16 điểm: khoảng 23 seed cho nửa độ rộng 0,5 điểm.
    n = bt.seeds_for(1.16)
    assert 22 <= n <= 25
    assert stats.t.ppf(0.975, n - 1) * 1.16 / math.sqrt(n) <= 0.5
    assert stats.t.ppf(0.975, n - 2) * 1.16 / math.sqrt(n - 1) > 0.5


def test_lenh_ghi_bang_markdown(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    out = tmp_path / "backtest.md"
    code = bt.main(["forecast", "--seeds", "2", "--folds", "2", "--out", str(out)])
    assert code == 0
    text = out.read_text(encoding="utf-8")
    assert "thắng mốc" in text and "Khoảng tin cậy" in text
    assert "đến hết ngày 13/12/2026" in text
    assert "## Khoảng dự báo 80%" in text and "PIT ngẫu nhiên hóa" in text
    assert "Khoảng Poisson 80% chưa hiệu chỉnh phủ" in text and "conformal tách đôi" in text
    assert text.count(f"| {DEFAULT_SEED} |") == 3  # một dòng từng seed, hai dòng từng tuần
    assert bt.main(["forecast", "--seeds", "1"]) == 1
    assert "--seeds ≥ 2" in capsys.readouterr().err
    # 9 tuần lịch sử: 6 tuần thử thì tuần đầu không còn ngày học nào có đủ lag 4 tuần.
    assert bt.main(["forecast", "--seeds", "2", "--folds", "6"]) == 2
    assert "chưa đủ dữ liệu" in capsys.readouterr().err
