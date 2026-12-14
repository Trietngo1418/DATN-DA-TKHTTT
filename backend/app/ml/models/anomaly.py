"""Phát hiện bất thường bằng Isolation Forest (FR-44, NFR-22 ≥ 8/10; bản đầu cho story 11.3).

Mỗi Chuyến có ba đặc trưng: góc nghiêng lớn nhất, tỉ số quãng đường thực / quãng đường tuyến,
và tỉ số % pin tụt / % pin tụt thường của chính Xe đó (xe đạp thường là 1). Học trên tập huấn
luyện, chấm tập kiểm thử; bộ chấm là 10 tình huống gài sẵn ở tuần cuối (`scenario` 1–10). Mốc so
sánh: ngưỡng cố định "nghiêng ≥ 60°" (chỉ bắt được xe đổ).
"""

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from app.ml.data import HistoryFrames
from app.ml.models.base import Evaluation, Fitted, Metric, require, split_point
from app.ml.models.remaining_range import NOMINAL_DRAIN

NAME = "anomaly"
FEATURES = ["max_tilt_deg", "route_ratio", "drain_ratio"]
CONTAMINATION = 0.01
MAX_SAMPLES = 4096
TILT_THRESHOLD = 60.0
TARGET_HITS = 8


def vehicle_drain(trips: pd.DataFrame) -> dict[str, float]:
    e = trips[trips.battery_start.notna()]
    drop = (e.battery_start - e.battery_end).groupby(e.vehicle_code).sum()
    km = (e.distance_m / 1000).groupby(e.vehicle_code).sum()
    return (drop / km.where(km >= 3)).dropna().round(4).to_dict()


def trip_features(trips: pd.DataFrame, drain: dict[str, float]) -> pd.DataFrame:
    out = trips[["max_tilt_deg", "route_ratio"]].astype(float).copy()
    per_km = trips.vehicle_code.map(drain).fillna(trips.vehicle_type.map(NOMINAL_DRAIN))
    expected = trips.distance_m / 1000 * per_km
    drop = (trips.battery_start - trips.battery_end).astype(float)
    # +1 ở tử và mẫu: Chuyến rất ngắn tụt 0–1% do làm tròn, không được thành tỉ số lớn.
    out["drain_ratio"] = ((drop + 1) / (expected + 1)).fillna(1.0)
    return out


def _model(seed: int, n: int) -> IsolationForest:
    # Mẫu con lớn (tới 4.096 Chuyến): mẫu 256 mặc định hiếm khi chứa Chuyến đổ xe nên cây không
    # tách được góc nghiêng 65–88°, Chuyến đổ ở tập kiểm thử bị coi như Chuyến nghiêng nhiều nhất.
    return IsolationForest(
        n_estimators=200,
        max_samples=min(MAX_SAMPLES, n),
        contamination=CONTAMINATION,
        random_state=seed,
    )


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    split = split_point(frames)
    trips = frames.trips
    train = trips[trips.started_at < split]
    test = trips[trips.started_at >= split]
    require(len(train) >= 200, "Cần ít nhất 200 Chuyến để học Isolation Forest")
    drain = vehicle_drain(train)
    model = _model(seed, len(train)).fit(trip_features(train, drain)[FEATURES])
    flagged = model.predict(trip_features(test, drain)[FEATURES]) == -1
    scenario = test.scenario.notna().to_numpy()
    require(scenario.sum() > 0, "Tập kiểm thử không có tình huống bất thường gài sẵn")
    normal = test.anomaly.isna().to_numpy()
    hits = int((flagged & scenario).sum())
    base_flag = (test.max_tilt_deg >= TILT_THRESHOLD).to_numpy()
    base_hits = int((base_flag & scenario).sum())
    false_rate = float((flagged & normal).sum() / max(1, normal.sum()))
    base_false = float((base_flag & normal).sum() / max(1, normal.sum()))
    by_kind = {
        kind: f"{int((flagged & (test.anomaly == kind).to_numpy() & scenario).sum())}/"
        f"{int(((test.anomaly == kind).to_numpy() & scenario).sum())}"
        for kind in ("fall", "odd_route", "odd_battery_drain")
    }
    return Evaluation(
        model=NAME,
        title="Phát hiện bất thường (FR-44)",
        baseline=f"ngưỡng cố định góc nghiêng ≥ {TILT_THRESHOLD:.0f}°",
        test_start=split.to_pydatetime(),
        test_end=frames.end,
        params={
            "algorithm": "IsolationForest",
            "features": FEATURES,
            "contamination": CONTAMINATION,
            "n_estimators": 200,
            "max_samples": MAX_SAMPLES,
        },
        metrics=[
            Metric(
                "scenarios_detected",
                "Tình huống gài sẵn bắt được",
                float(hits),
                float(base_hits),
                f"≥ {TARGET_HITS}/{int(scenario.sum())}",
                hits >= TARGET_HITS,
            ),
            Metric(
                "false_alarm_rate",
                "Tỉ lệ báo nhầm trên Chuyến bình thường",
                round(false_rate, 4),
                round(base_false, 4),
                unit="%",
            ),
            Metric("test_trips", "Số Chuyến trong tập kiểm thử", float(len(test))),
        ],
        notes=[f"Bắt được theo loại: {by_kind}"],
    )


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    trips = frames.trips
    require(len(trips) >= 200, "Cần ít nhất 200 Chuyến để học Isolation Forest")
    drain = vehicle_drain(trips)
    x = trip_features(trips, drain)[FEATURES]
    model = _model(seed, len(x)).fit(x)
    threshold = float(np.quantile(model.score_samples(x), CONTAMINATION))
    return Fitted(
        artifact={
            "model": model,
            "features": FEATURES,
            "vehicle_drain": drain,
            "threshold": threshold,
            # Chấm trực tiếp (app/ml/live.py): mức bình thường để chọn loại Cảnh báo, hao danh định.
            "normal_p99": {f: round(float(x[f].quantile(0.99)), 4) for f in FEATURES},
            "nominal_drain": NOMINAL_DRAIN,
        },
        params={
            "algorithm": "IsolationForest",
            "features": FEATURES,
            "contamination": CONTAMINATION,
        },
        summary={"trips": int(len(trips))},
    )
