"""Khoảng dự báo 80% cho lượt thuê (C4): cùng một hàm cho API và cho phép đo độ phủ; mức Poisson
của khoảng hiệu chỉnh bằng conformal tách đôi."""

import math
from datetime import date

import numpy as np
import pytest
from scipy import stats

from app.ml.api import _forecast_evaluation
from app.ml.data import frames_from_history
from app.ml.models import forecast
from app.ml.results import (
    FORECAST_INTERVAL,
    MIN_INTERVAL_LEVEL,
    interval_level,
    poisson_interval,
)
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate


@pytest.mark.parametrize("level", [0.8, 0.9])
def test_khop_phan_vi_poisson_cua_scipy(level: float) -> None:
    tail = (1 - level) / 2
    for mu in np.arange(0.0, 60.0, 0.05):
        expected = (int(stats.poisson.ppf(tail, mu)), int(stats.poisson.ppf(1 - tail, mu)))
        assert poisson_interval(float(mu), level) == expected, mu


def test_khoang_chua_so_luot_lam_tron_va_khong_am() -> None:
    for mu in np.arange(0.0, 60.0, 0.01):
        low, high = poisson_interval(float(mu))
        assert 0 <= low <= math.floor(mu + 0.5) <= high
    assert poisson_interval(0.05) == (0, 0)  # P(0 lượt) = 95% > 90%
    assert poisson_interval(-1.0) == (0, 0)


def test_trung_binh_lon_hoac_dau_vao_hong_khong_lap_mai() -> None:
    # e^-mu tràn về 0 từ mu ≈ 745: vẫn khớp scipy vì cộng từ mu − 10√mu.
    for mu in (600.0, 800.0, 5000.0, 1e5):
        expected = (int(stats.poisson.ppf(0.1, mu)), int(stats.poisson.ppf(0.9, mu)))
        assert poisson_interval(mu) == expected, mu
    for bad in (math.nan, math.inf):
        with pytest.raises(ValueError):
            poisson_interval(bad)
    for level in (0.0, 1.0, 1.5):
        with pytest.raises(ValueError):
            poisson_interval(3.0, level)


def test_muc_thap_nhat_van_chua_so_luot_lam_tron() -> None:
    for mu in np.arange(0.0, 60.0, 0.01):
        low, high = poisson_interval(float(mu), MIN_INTERVAL_LEVEL)
        assert low <= math.floor(mu + 0.5) <= high, mu
    # Dưới 2e^−0,5 − 1 ≈ 0,213 thì dự báo 0,5 lượt (làm tròn thành 1) cho khoảng 0–0.
    assert poisson_interval(0.5, 0.2) == (0, 0)


def test_muc_cua_lan_chay_cu_hoac_hong_thi_dung_80() -> None:
    assert interval_level({"interval_level": 0.35}) == 0.35
    for params in (
        {},
        {"interval_level": None},
        {"interval_level": "0.35"},
        {"interval_level": 0.1},
        {"interval_level": 1.0},
        {"interval_level": math.nan},
    ):
        assert interval_level(params) == FORECAST_INTERVAL, params


def _draw(kind: str, mu: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    if kind == "poisson":
        return rng.poisson(mu).astype(float)
    if kind == "under":  # nhị thức 20 lần thử: phương sai nhỏ hơn trung bình
        return rng.binomial(20, mu / 20).astype(float)
    return rng.negative_binomial(5, 5 / (5 + mu)).astype(float)  # phương sai lớn hơn trung bình


@pytest.mark.parametrize("kind", ["poisson", "under", "over"])
def test_hieu_chinh_conformal_phu_dung_80_tren_so_nguyen(kind: str) -> None:
    """Ô hoán đổi được: phủ gần đúng 80% dù cận là số nguyên và dù số lượt không phải Poisson."""
    rng = np.random.default_rng(7)
    mu_cal, mu_new = rng.uniform(0.5, 15, 5000), rng.uniform(0.5, 15, 20000)
    level = forecast.calibrate_level(_draw(kind, mu_cal, rng), mu_cal)
    real, nominal = forecast.coverage(_draw(kind, mu_new, rng), mu_new, level)
    assert abs(real - 0.8) < 0.02, (kind, level, real)
    # Khoảng Poisson 80% chưa hiệu chỉnh phủ quá 80% ngay cả khi số lượt đúng là Poisson, vì cận là
    # số nguyên.
    assert forecast.coverage(rng.poisson(mu_new).astype(float), mu_new)[0] > 0.85
    if kind == "poisson":
        assert level < 0.8 and abs(nominal - real) < 0.02
    if kind == "under":
        assert real > nominal + 0.05
    if kind == "over":
        assert real < nominal - 0.05


def test_hieu_chinh_dung_phan_vi_conformal() -> None:
    # 9 ô, mức 80%: lấy điểm thứ ⌈(9 + 1)·0,8⌉ = 8 từ nhỏ lên.
    mu = np.full(9, 4.0)
    actual = np.arange(9, dtype=float)
    scores = np.sort(forecast.conformity(actual, mu))
    level = forecast.calibrate_level(actual, mu)
    assert level == pytest.approx(scores[7], abs=1e-8) and level > scores[7]
    low, high = forecast.interval(mu, level)
    assert ((actual >= low) & (actual <= high)).sum() == 8
    with pytest.raises(forecast.NotEnoughData):
        forecast.calibrate_level(actual[:3], mu[:3])


def test_lan_chay_cu_chua_do_phu_thi_tra_null() -> None:
    old = _forecast_evaluation({"mape": {"model": 0.18, "baseline": 0.22, "passed": True}})
    assert old is not None
    assert old.interval_coverage is None and old.interval_nominal is None


def test_pit_deu_khi_so_luot_dung_la_poisson() -> None:
    rng = np.random.default_rng(1)
    mu = rng.uniform(0.5, 15, 5000)
    u = forecast.pit(rng.poisson(mu).astype(float), mu, rng)
    assert stats.kstest(u, "uniform").pvalue > 0.01
    low, high = forecast.interval(mu)
    real, nominal = forecast.coverage(rng.poisson(mu).astype(float), mu)
    assert nominal >= 0.8 and abs(real - nominal) < 0.03
    assert (low <= high).all()


def test_danh_gia_bao_do_phu_khoang_80() -> None:
    frames = frames_from_history(generate("ml", DEFAULT_SEED, date(2026, 12, 14)))
    metrics = {m.key: m for m in forecast.evaluate(frames, ML_SEED).metrics}
    cover = metrics["interval_coverage"]
    real, poisson = cover.model, cover.baseline
    nominal, level = metrics["interval_nominal"].model, metrics["interval_level"].model
    assert metrics["calibration_cells"].model == 6 * 7 * 6
    assert abs(real - 0.8) <= 0.03
    # Trình sinh phân tán dưới mức Poisson (research B3): khoảng Poisson 80% chưa hiệu chỉnh phủ
    # gần hết, nên mức sau hiệu chỉnh thấp hơn nhiều và độ phủ lý thuyết dưới độ phủ thật.
    assert poisson > 0.95
    assert MIN_INTERVAL_LEVEL <= level < 0.8
    assert nominal < real
