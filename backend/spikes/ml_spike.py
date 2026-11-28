"""Spike 1.2b: scikit-learn 1.9.1 + pandas 3.1.1 + joblib.

Huấn luyện IsolationForest (giống FR-44, bất thường bản tin xe) và một hồi
quy (giống FR-45, ước cước) trên DataFrame giả có cả cột chuỗi (mã xe, Loại
xe) và cột thời gian, để chạm các thay đổi của pandas 3 (kiểu `str` mặc định,
Copy-on-Write). Lưu bằng joblib, nạp lại và so dự đoán trước và sau.

Chạy: uv run python -m spikes.ml_spike
"""

from __future__ import annotations

import sys
import tempfile
import warnings
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

SEED = 42
N_INJECTED = 5


def make_frames(n: int = 500) -> tuple[pd.DataFrame, pd.DataFrame]:
    rng = np.random.default_rng(SEED)
    telemetry = pd.DataFrame(
        {
            "vehicle_id": [f"N-{i % 50:02d}" for i in range(n)],
            "speed_kmh": rng.normal(12, 3, n).clip(0, 30),
            "accel_ms2": rng.normal(0, 0.5, n),
            "battery_drop_pct": rng.normal(1.0, 0.3, n).clip(0, None),
        }
    )
    # Vài dòng bất thường rõ ràng ở cuối.
    telemetry.loc[n - N_INJECTED :, ["speed_kmh", "accel_ms2"]] = [45.0, 6.0]

    started = pd.Timestamp("2026-11-01", tz="Asia/Ho_Chi_Minh") + pd.to_timedelta(
        rng.integers(0, 30 * 24 * 60, n), unit="min"
    )
    trips = pd.DataFrame(
        {
            "vehicle_type": rng.choice(["e_scooter", "e_bike", "bike"], n),
            "started_at": started,
            "distance_m": rng.integers(200, 5000, n),
            "duration_min": rng.integers(2, 60, n),
        }
    )
    trips["hour"] = trips["started_at"].dt.hour
    base = trips["vehicle_type"].map({"e_scooter": 2000, "e_bike": 1000, "bike": 500})
    trips["fare_vnd"] = (
        base + 500 * trips["duration_min"] + trips["distance_m"] + rng.normal(0, 300, n)
    )
    return telemetry, trips


def run(out_dir: Path) -> dict[str, Any]:
    telemetry, trips = make_frames()

    numeric = telemetry[["speed_kmh", "accel_ms2", "battery_drop_pct"]]
    iso = IsolationForest(n_estimators=100, contamination=0.02, random_state=SEED)
    iso.fit(numeric)
    iso_scores = iso.decision_function(numeric)
    # Dòng bơm vào phải nằm trong nhóm điểm thấp nhất, không phụ thuộc contamination.
    lowest = {int(i) for i in np.argsort(iso_scores)[:N_INJECTED]}
    injected = set(range(len(telemetry) - N_INJECTED, len(telemetry)))

    features = trips[["vehicle_type", "hour", "distance_m", "duration_min"]]
    reg = Pipeline(
        [
            (
                "prep",
                ColumnTransformer(
                    [("type", OneHotEncoder(handle_unknown="ignore"), ["vehicle_type"])],
                    remainder="passthrough",
                ),
            ),
            ("ridge", Ridge(alpha=1.0)),
        ]
    )
    reg.fit(features, trips["fare_vnd"])
    reg_pred = reg.predict(features)

    iso_path = out_dir / "isolation_forest.joblib"
    reg_path = out_dir / "fare_ridge.joblib"
    joblib.dump(iso, iso_path)
    joblib.dump(reg, reg_path)
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        iso2 = joblib.load(iso_path)
        reg2 = joblib.load(reg_path)

    return {
        "vehicle_type_dtype": str(trips["vehicle_type"].dtype),
        "injected_are_lowest": lowest == injected,
        "iso_roundtrip_equal": bool(np.array_equal(iso_scores, iso2.decision_function(numeric))),
        "reg_roundtrip_equal": bool(np.allclose(reg_pred, reg2.predict(features))),
        "reg_r2": float(reg.score(features, trips["fare_vnd"])),
        "feature_names": list(reg2.feature_names_in_),
        "load_warnings": [str(w.message) for w in caught],
    }


def check(result: dict[str, Any]) -> list[str]:
    """Danh sách lỗi; rỗng là đạt. Dùng chung cho CLI và pytest."""
    errors = []
    if not result["injected_are_lowest"]:
        errors.append("IsolationForest không xếp dòng bất thường thấp nhất")
    if not (result["iso_roundtrip_equal"] and result["reg_roundtrip_equal"]):
        errors.append("dự đoán sau khi nạp lại khác trước khi lưu")
    if result["reg_r2"] <= 0.9:
        errors.append(f"R² thấp: {result['reg_r2']}")
    if result["feature_names"] != ["vehicle_type", "hour", "distance_m", "duration_min"]:
        errors.append(f"mất tên cột: {result['feature_names']}")
    if result["load_warnings"]:
        errors.append(f"cảnh báo khi nạp: {result['load_warnings']}")
    return errors


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    with tempfile.TemporaryDirectory() as tmp:
        result = run(Path(tmp))
    print(result)
    errors = check(result)
    if errors:
        raise SystemExit("TRƯỢT: " + "; ".join(errors))
    print("ĐẠT")


if __name__ == "__main__":
    main()
