"""Quãng đường còn đi được của Xe điện (FR-45, NFR-22 sai số ≤ 20%; bản đầu cho story 11.3).

Hồi quy dự đoán % pin hao mỗi km của một Xe từ: loại xe, mức hao trung bình của chính Xe đó
trong quá khứ, và số km Xe đã chạy (hao mòn). Quãng đường còn đi được = % pin ÷ % hao mỗi km.
Chấm theo từng "ngày chạy" của một Xe (tổng km, tổng % pin tụt trong ngày) để sai số làm tròn %
pin của các Chuyến ngắn triệt tiêu nhau. Mốc so sánh: hao danh định theo loại xe (scooter điện
25 km, xe đạp điện 40 km mỗi lần sạc đầy).
"""

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from app.ml.data import HistoryFrames
from app.ml.features import day_start, local
from app.ml.models.base import Evaluation, Fitted, Metric, require, split_point

NAME = "range"
NOMINAL_DRAIN = {"e_scooter": 4.0, "e_bike": 2.5}  # % mỗi km, mốc so sánh
FEATURES = ["is_scooter", "vehicle_drain", "odometer_km"]
MIN_DROP = 5  # ngày chạy tụt dưới 5% pin bị bỏ khi chấm (sai số làm tròn quá lớn)
TARGET_ERROR = 0.20


def daily_segments(frames: HistoryFrames) -> pd.DataFrame:
    """Mỗi dòng là một Xe điện trong một ngày: km, % pin tụt, km tích lũy trước ngày đó."""
    t = frames.trips[frames.trips.battery_start.notna()].copy()
    t["day"] = local(t.started_at).dt.date
    t["drop"] = (t.battery_start - t.battery_end).astype(float)
    t["km"] = t.distance_m / 1000
    seg = (
        t.groupby(["vehicle_code", "vehicle_type", "day"], as_index=False)
        .agg(km=("km", "sum"), drop=("drop", "sum"))
        .sort_values(["vehicle_code", "day"])
    )
    seg["odometer_km"] = seg.groupby("vehicle_code").km.cumsum() - seg.km
    seg["is_scooter"] = (seg.vehicle_type == "e_scooter").astype(float)
    seg["drain"] = seg["drop"] / seg.km.where(seg.km > 0)
    return seg


def _history_drain(seg: pd.DataFrame) -> pd.Series:
    """Mức hao trung bình của Xe tính tới trước ngày đó (không nhìn trước)."""
    drop = seg.groupby("vehicle_code")["drop"].cumsum() - seg["drop"]
    km = seg.groupby("vehicle_code").km.cumsum() - seg.km
    nominal = seg.vehicle_type.map(NOMINAL_DRAIN)
    return (drop / km.where(km >= 3)).fillna(nominal)


def _vehicle_drain(seg: pd.DataFrame) -> dict[str, float]:
    total = seg.groupby("vehicle_code")[["drop", "km"]].sum()
    total = total[total.km >= 3]
    return (total["drop"] / total.km).round(4).to_dict()


def _fit(seg: pd.DataFrame) -> LinearRegression:
    rows = seg[(seg["drop"] >= MIN_DROP) & seg.drain.notna()]
    require(len(rows) >= 30, "Cần ít nhất 30 ngày chạy của Xe điện để học mức hao pin")
    return LinearRegression().fit(rows[FEATURES], rows.drain)


def _error(seg: pd.DataFrame, drain_pred: np.ndarray) -> float:
    km_pred = seg["drop"] / np.maximum(drain_pred, 0.1)
    return float((np.abs(km_pred - seg.km) / seg.km).mean())


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    split = split_point(frames)
    seg = daily_segments(frames)
    seg["vehicle_drain"] = _history_drain(seg)
    is_test = day_start(seg.day) >= split
    model = _fit(seg[~is_test])
    test = seg[is_test & (seg["drop"] >= MIN_DROP)]
    require(len(test) >= 10, "Tập kiểm thử có quá ít ngày chạy của Xe điện")
    err = _error(test, model.predict(test[FEATURES]))
    base = _error(test, test.vehicle_type.map(NOMINAL_DRAIN).to_numpy())
    return Evaluation(
        model=NAME,
        title="Quãng đường còn đi được (FR-45)",
        baseline="hao pin danh định theo loại xe (25 km scooter điện, 40 km xe đạp điện)",
        test_start=split.to_pydatetime(),
        test_end=frames.end,
        params={"algorithm": "LinearRegression", "features": FEATURES, "min_drop_pct": MIN_DROP},
        metrics=[
            Metric(
                "mean_abs_pct_error",
                "Sai số trung bình quãng đường",
                round(err, 4),
                round(base, 4),
                "≤ 20%",
                err <= TARGET_ERROR and err < base,
                "%",
            ),
            Metric("test_days", "Số ngày chạy trong tập kiểm thử", float(len(test))),
        ],
    )


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    seg = daily_segments(frames)
    seg["vehicle_drain"] = _history_drain(seg)
    model = _fit(seg)
    odometer = seg.groupby("vehicle_code").km.sum().round(1).to_dict()
    return Fitted(
        artifact={
            "model": model,
            "features": FEATURES,
            "vehicle_drain": _vehicle_drain(seg),
            "odometer_km": odometer,
            "nominal_drain": NOMINAL_DRAIN,
        },
        params={"algorithm": "LinearRegression", "features": FEATURES},
        summary={"segments": int(len(seg))},
    )


def predict_range_km(
    artifact: dict, vehicle_code: str, vehicle_type: str, battery_pct: float
) -> float:
    """Quãng đường còn đi được (km) từ mô hình đã nạp; story 11.3 gọi hàm này."""
    drain = artifact["vehicle_drain"].get(vehicle_code, artifact["nominal_drain"][vehicle_type])
    row = pd.DataFrame(
        [
            [
                float(vehicle_type == "e_scooter"),
                drain,
                artifact["odometer_km"].get(vehicle_code, 0.0),
            ]
        ],
        columns=artifact["features"],
    )
    per_km = max(float(artifact["model"].predict(row)[0]), 0.1)
    return round(battery_pct / per_km, 1)
