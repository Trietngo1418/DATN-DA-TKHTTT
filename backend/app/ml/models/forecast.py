"""Dự báo lượt thuê theo Bãi xe và khung giờ cho 7 ngày tới (FR-43, NFR-21 MAPE ≤ 30%;
bản đầu cho story 11.6).

Lượt thuê là số Chuyến bắt đầu ở một Bãi xe trong một khung 3 giờ (6:00–9:00, …, 21:00–24:00,
giờ Việt Nam). Gradient boosting (hàm mất mát Poisson) trên: Bãi xe, khung giờ, thứ trong tuần,
lượt thuê cùng khung tuần trước và trung bình cùng khung bốn tuần trước. Mốc so sánh bắt buộc:
"cùng khung giờ tuần trước". MAPE tính trên các ô có từ 5 lượt thật trở lên (ô ít lượt làm phần trăm
sai số vô nghĩa); WAPE tính trên mọi ô.

Lịch sử sinh trong bộ nhớ còn biết lượt thuê bị mất vì hết xe (C1). Khi đó `evaluate` báo thêm tỉ lệ
mất ở tuần kiểm thử và MAPE so với nhu cầu thật (đã phục vụ + bị mất): số Chuyến là nhu cầu đã bị
cắt bởi số xe, nên mô hình học từ Chuyến sẽ đoán thấp đúng ở chỗ thiếu xe.
"""

import math
from datetime import date, timedelta

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_poisson_deviance

from app.ml.data import HistoryFrames
from app.ml.features import TZ, day_start, local
from app.ml.models.base import Evaluation, Fitted, Metric, require, split_point
from app.ml.results import FORECAST_INTERVAL, poisson_interval

NAME = "forecast"
FIRST_HOUR = 6
SLOT_HOURS = 3
N_SLOTS = 6
LAGS_WEEKS = 4
MIN_ACTUAL = 5
TARGET_MAPE = 0.30
# Độ lệch Poisson không xác định khi dự báo bằng 0; mốc "tuần trước" có nhiều ô 0 nên chặn dưới.
DEVIANCE_FLOOR = 0.1
# Khoảng dự báo: phân vị 10% và 90% của Poisson với trung bình bằng lượt dự báo (C4).
INTERVAL = FORECAST_INTERVAL
FEATURES = ["station_idx", "slot", "weekday", "lag7", "mean4w"]


def _per_cell(at: pd.Series, station: pd.Series) -> pd.Series:
    """Đếm theo (Bãi xe, ngày, khung giờ) giờ Việt Nam."""
    t = local(at)
    hours = t.dt.hour + t.dt.minute / 60
    slot = ((hours - FIRST_HOUR) // SLOT_HOURS).clip(0, N_SLOTS - 1).astype(int)
    df = pd.DataFrame({"station": station, "day": t.dt.date, "slot": slot})
    return df.groupby(["station", "day", "slot"]).size().rename("n")


def counts(frames: HistoryFrames) -> pd.DataFrame:
    """Lưới đủ (Bãi xe × ngày × khung giờ) với số lượt thuê, ô trống là 0."""
    got = _per_cell(frames.trips.started_at, frames.trips.start_station)
    # Bãi lấy cả từ Chuyến: đọc từ CSDL thì `home_station` là bãi Xe đang đỗ, có bãi có thể trống.
    named = set(frames.vehicles.home_station.dropna()) | set(frames.trips.start_station)
    stations = sorted(named)
    first = pd.Timestamp(frames.start).tz_convert(TZ).date()
    days = [
        first + timedelta(days=i)
        for i in range((pd.Timestamp(frames.end) - pd.Timestamp(frames.start)).days)
    ]
    grid = pd.MultiIndex.from_product(
        [stations, days, range(N_SLOTS)], names=["station", "day", "slot"]
    )
    out = got.reindex(grid, fill_value=0).reset_index()
    out["station_idx"] = out.station.map({s: i for i, s in enumerate(stations)})
    out["weekday"] = day_start(out.day).dt.day_of_week
    return out


def add_lags(grid: pd.DataFrame) -> pd.DataFrame:
    """lag7 = cùng khung tuần trước; mean4w = trung bình cùng khung 1–4 tuần trước."""
    g = grid.sort_values(["station", "slot", "day"]).copy()
    keyed = g.set_index(["station", "slot", "day"]).n
    lags = []
    for w in range(1, LAGS_WEEKS + 1):
        shifted = keyed.copy()
        shifted.index = shifted.index.set_levels(
            [d + timedelta(days=7 * w) for d in shifted.index.levels[2]], level=2
        )
        lags.append(shifted.reindex(keyed.index))
    g["lag7"] = lags[0].to_numpy()
    g["mean4w"] = pd.concat(lags, axis=1).mean(axis=1, skipna=False).to_numpy()
    return g.sort_values(["day", "station", "slot"]).reset_index(drop=True)


def _model(seed: int) -> HistGradientBoostingRegressor:
    return HistGradientBoostingRegressor(
        loss="poisson",
        max_iter=300,
        learning_rate=0.05,
        max_leaf_nodes=15,
        categorical_features=[0, 1, 2],
        random_state=seed,
    )


def _errors(actual: np.ndarray, pred: np.ndarray) -> tuple[float, float]:
    mask = actual >= MIN_ACTUAL
    require(bool(mask.any()), f"Tập kiểm thử không có ô nào từ {MIN_ACTUAL} lượt thuê để tính MAPE")
    mape = float(np.mean(np.abs(pred[mask] - actual[mask]) / actual[mask]))
    wape = float(np.abs(pred - actual).sum() / max(1.0, actual.sum()))
    return mape, wape


def lost_counts(frames: HistoryFrames, cells: pd.DataFrame) -> np.ndarray:
    """Số lượt bị mất vì hết xe ở từng ô của `cells` (cột station, day, slot), theo thứ tự đó."""
    lost = _per_cell(frames.lost["at"], frames.lost.start_station)
    keys = pd.MultiIndex.from_frame(cells[["station", "day", "slot"]])
    return lost.reindex(keys, fill_value=0).to_numpy(dtype=float)


def _demand_metrics(
    frames: HistoryFrames, test: pd.DataFrame, pred: np.ndarray, actual: np.ndarray
) -> list[Metric]:
    """Chỉ số so với nhu cầu thật; rỗng khi không biết lượt mất (đọc từ CSDL)."""
    if frames.lost.empty:
        return []
    demand = actual + lost_counts(frames, test)
    mape, _ = _errors(demand, pred)
    base_mape, _ = _errors(demand, test.lag7.to_numpy(dtype=float))
    return [
        Metric(
            "lost_share",
            "Lượt thuê bị mất vì hết xe",
            round(float((demand - actual).sum() / max(1.0, demand.sum())), 4),
            unit="%",
        ),
        Metric(
            "mape_demand",
            f"MAPE so với nhu cầu thật (ô có ≥ {MIN_ACTUAL} lượt)",
            round(mape, 4),
            round(base_mape, 4),
            unit="%",
        ),
    ]


def _score(
    grid: pd.DataFrame, test_start: pd.Timestamp, test_end: pd.Timestamp, seed: int
) -> tuple[pd.DataFrame, pd.DataFrame, np.ndarray]:
    """Học trên các ngày trước `test_start`, dự báo các ngày trong [test_start, test_end).

    Lag của ngày thử lấy từ 1–4 tuần trước nó, tức luôn trước `test_start`: không nhìn trước.
    """
    days = day_start(grid.day)
    train = grid[(days < test_start).to_numpy()].dropna(subset=["mean4w"])
    test = grid[((days >= test_start) & (days < test_end)).to_numpy()]
    require(len(train) >= 200, "Cần ít nhất 5 tuần lịch sử để học dự báo")
    model = _model(seed).fit(train[FEATURES], train.n)
    return train, test, model.predict(test[FEATURES])


def interval(predicted: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Cận dưới, cận trên khoảng `INTERVAL` của từng ô (cùng hàm API dùng)."""
    pairs = [poisson_interval(float(m), INTERVAL) for m in predicted]
    return np.array([lo for lo, _ in pairs]), np.array([hi for _, hi in pairs])


def coverage(actual: np.ndarray, predicted: np.ndarray) -> tuple[float, float]:
    """(độ phủ thực, độ phủ danh nghĩa) của khoảng `INTERVAL`.

    Thực: tỉ lệ ô có số thật nằm trong khoảng. Danh nghĩa: trung bình P(cận dưới ≤ X ≤ cận trên)
    với X ~ Poisson(dự báo), tức độ phủ lý thuyết nếu số lượt đúng là Poisson.
    """
    mu = np.maximum(predicted, 0.0)
    low, high = interval(mu)
    real = float(np.mean((actual >= low) & (actual <= high)))
    nominal = float(np.mean(stats.poisson.cdf(high, mu) - stats.poisson.cdf(low - 1, mu)))
    return real, nominal


def pit(actual: np.ndarray, predicted: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """PIT ngẫu nhiên hóa (Czado và cộng sự, 2009): đều trên [0, 1] nếu Poisson(dự báo) đúng.

    Dồn ở giữa là khoảng quá rộng (dữ liệu phân tán dưới mức), dồn hai đầu là quá hẹp.
    """
    mu = np.maximum(predicted, 0.0)
    below = stats.poisson.cdf(actual - 1, mu)
    upto = stats.poisson.cdf(actual, mu)
    return below + rng.uniform(size=len(actual)) * (upto - below)


def _deviance(actual: np.ndarray, pred: np.ndarray) -> float:
    return float(mean_poisson_deviance(actual, np.maximum(pred, DEVIANCE_FLOOR)))


def backtest(frames: HistoryFrames, seed: int, folds: int = 3) -> list[dict]:
    """Kiểm thử cuốn chiếu (C2): `folds` tuần cuối lần lượt làm tuần thử, cửa sổ học mở rộng.

    Tuần cuối cùng trùng `evaluate`. Ngày trong kết quả là ngày giờ Việt Nam. `frames.end` là 0 giờ
    (giờ Việt Nam) như trình sinh và `load_frames` tạo ra; nếu không, tuần cuối chỉ còn 6 ngày.
    """
    grid = add_lags(counts(frames))
    end = pd.Timestamp(frames.end)
    rows = []
    for k in range(folds, 0, -1):
        start = end - timedelta(days=7 * k)
        train, test, pred = _score(grid, start, start + timedelta(days=7), seed)
        actual = test.n.to_numpy(dtype=float)
        base = test.lag7.to_numpy(dtype=float)
        mape, wape = _errors(actual, pred)
        base_mape, base_wape = _errors(actual, base)
        row = {
            "test_start": min(test.day),
            "test_last": max(test.day),
            "train_last": max(train.day),
            "mape": mape,
            "base_mape": base_mape,
            "wape": wape,
            "base_wape": base_wape,
            "deviance": _deviance(actual, pred),
            "base_deviance": _deviance(actual, base),
            "lost_share": None,
            "mape_demand": None,
            "base_mape_demand": None,
        }
        row["coverage"], row["coverage_nominal"] = coverage(actual, pred)
        row["actual"], row["pred"], row["days"] = actual, pred, test.day.to_numpy()
        if not frames.lost.empty:
            demand = actual + lost_counts(frames, test)
            row["lost_share"] = float((demand - actual).sum() / max(1.0, demand.sum()))
            row["mape_demand"] = _errors(demand, pred)[0]
            row["base_mape_demand"] = _errors(demand, base)[0]
        rows.append(row)
    return rows


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    split = split_point(frames)
    grid = add_lags(counts(frames))
    _, test, pred = _score(grid, split, pd.Timestamp(frames.end), seed)
    actual = test.n.to_numpy(dtype=float)
    base = test.lag7.to_numpy(dtype=float)
    mape, wape = _errors(actual, pred)
    base_mape, base_wape = _errors(actual, base)
    real_cover, nominal_cover = coverage(actual, pred)
    return Evaluation(
        model=NAME,
        title="Dự báo lượt thuê theo Bãi xe và khung 3 giờ (FR-43)",
        baseline="cùng khung giờ tuần trước",
        test_start=split.to_pydatetime(),
        test_end=frames.end,
        params={
            "algorithm": "HistGradientBoostingRegressor(poisson)",
            "features": FEATURES,
            "slot_hours": SLOT_HOURS,
            "min_actual_for_mape": MIN_ACTUAL,
        },
        metrics=[
            Metric(
                "mape",
                f"MAPE (ô có ≥ {MIN_ACTUAL} lượt thật)",
                round(mape, 4),
                round(base_mape, 4),
                "≤ 30% và tốt hơn mốc",
                mape <= TARGET_MAPE and mape < base_mape,
                "%",
            ),
            Metric("wape", "WAPE (mọi ô)", round(wape, 4), round(base_wape, 4), unit="%"),
            Metric(
                "deviance",
                "Độ lệch Poisson (mọi ô)",
                round(_deviance(actual, pred), 4),
                round(_deviance(actual, base), 4),
            ),
            Metric(
                "interval_coverage",
                f"Khoảng {INTERVAL:.0%}: tỉ lệ ô có số thật nằm trong khoảng",
                round(real_cover, 4),
                unit="%",
            ),
            Metric(
                "interval_nominal",
                f"Khoảng {INTERVAL:.0%}: độ phủ lý thuyết nếu số lượt là Poisson",
                round(nominal_cover, 4),
                unit="%",
            ),
            Metric("mape_cells", "Số ô tính MAPE", float((actual >= MIN_ACTUAL).sum())),
            Metric("test_rentals", "Lượt thuê thật trong tập kiểm thử", float(actual.sum())),
            *_demand_metrics(frames, test, pred, actual),
        ],
    )


def forecast_start(frames: HistoryFrames) -> date:
    """Ngày đầu của 7 ngày dự báo: ngày hết lịch sử, hoặc hôm nay nếu lịch sử đã cũ hơn."""
    first = pd.Timestamp(frames.end).tz_convert(TZ).date()
    if frames.as_of is not None:
        first = max(first, pd.Timestamp(frames.as_of).tz_convert(TZ).date())
    return first


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    """Học trên toàn bộ lịch sử rồi dự báo 7 ngày từ `forecast_start` (lag lấy từ số thật).

    Lịch sử cũ hơn hôm nay thì "cùng khung tuần trước" là cùng thứ ở tuần gần nhất còn trong lịch
    sử (lùi bội số 7 ngày), để dự báo luôn là 7 ngày tới chứ không phải 7 ngày đã qua.
    """
    grid = add_lags(counts(frames))
    train = grid.dropna(subset=["mean4w"])
    require(len(train) >= 200, "Cần ít nhất 5 tuần lịch sử để học dự báo")
    model = _model(seed).fit(train[FEATURES], train.n)
    last = pd.Timestamp(frames.end).tz_convert(TZ).date() - timedelta(days=1)
    first = forecast_start(frames)
    future = []
    for i in range(7):
        day = first + timedelta(days=i)
        lag_day = day - timedelta(days=7 * math.ceil((day - last).days / 7))
        rows = grid[grid.day == lag_day][["station", "station_idx", "slot", "n"]]
        rows = rows.rename(columns={"n": "lag7"}).assign(day=day)
        older = [
            grid[grid.day == lag_day - timedelta(days=7 * w)].set_index(["station", "slot"]).n
            for w in range(LAGS_WEEKS)
        ]
        mean4w = pd.concat(older, axis=1).mean(axis=1)
        rows["mean4w"] = rows.set_index(["station", "slot"]).index.map(mean4w)
        rows["weekday"] = pd.Timestamp(day).weekday()
        future.append(rows)
    ahead = pd.concat(future, ignore_index=True)
    ahead["predicted"] = model.predict(ahead[FEATURES]).round(2)
    ahead["slot_start"] = [
        pd.Timestamp(d).tz_localize(TZ) + timedelta(hours=FIRST_HOUR + SLOT_HOURS * s)
        for d, s in zip(ahead.day, ahead.slot, strict=True)
    ]
    ahead = ahead.sort_values(["station", "slot_start"], kind="stable").reset_index(drop=True)
    outputs = [
        {
            "station": row.station,
            "slot_start": row.slot_start.to_pydatetime(),
            "predicted": max(0.0, float(row.predicted)),
        }
        for row in ahead.itertuples()
    ]
    return Fitted(
        artifact={
            "model": model,
            "features": FEATURES,
            "forecast": ahead[["station", "slot_start", "predicted"]],
        },
        params={
            "algorithm": "HistGradientBoostingRegressor(poisson)",
            "features": FEATURES,
            "slot_hours": SLOT_HOURS,
            "forecast_start": first.isoformat(),
        },
        summary={"train_cells": int(len(train))},
        outputs=outputs,
    )
