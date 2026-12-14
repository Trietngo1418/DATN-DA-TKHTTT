"""Khoảng dự báo 80% cho lượt thuê (C4): cùng một hàm cho API và cho phép đo độ phủ."""

import math
from datetime import date

import numpy as np
import pytest
from scipy import stats

from app.ml.api import _forecast_evaluation
from app.ml.data import frames_from_history
from app.ml.models import forecast
from app.ml.results import poisson_interval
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
    real, nominal = metrics["interval_coverage"].model, metrics["interval_nominal"].model
    assert nominal >= 0.8
    # Trình sinh phân tán dưới mức Poisson nên khoảng phủ nhiều hơn hứa (research B3).
    assert real > nominal
