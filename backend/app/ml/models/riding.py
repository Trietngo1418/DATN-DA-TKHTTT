"""Mức lái thường gặp (FR-52): học số lần phanh gấp, tăng tốc gấp, quá tốc độ của một Chuyến.

Mỗi loại Sự kiện lái một hồi quy Poisson trên quãng đường, thời lượng và Loại xe của mọi Chuyến
trong 30 ngày cuối. Hệ số ghi vào `model_run.params`, `app.ml.riding` dùng chúng để so số lần thật
của một Người thuê với mức thường của những Chuyến như vậy. **Không đổi Điểm lái:** Điểm lái vẫn
là công thức trừ điểm (AD-18). Đổ xe quá hiếm để học nên không so.

Chấm: (1) trên 7 ngày cuối chưa học, đoán số lần sát hơn "ai cũng như trung bình"; (2) kết quả có
phụ thuộc quãng đường không, so với Điểm lái trung bình (đi xa thì bị trừ nhiều hơn dù lái như
nhau); (3) thứ hạng người lái ở nửa đầu tháng có giữ ở nửa sau không.
"""

import numpy as np
import pandas as pd
from sklearn.linear_model import PoissonRegressor
from sklearn.metrics import mean_poisson_deviance

from app.ml.data import HistoryFrames
from app.ml.models.base import Evaluation, Fitted, Metric, require, split_point
from app.ml.riding import KINDS, MIN_TRIPS, TERMS, WINDOW_DAYS, terms

NAME = "riding"
ALPHA = 1e-3
MIN_FIT_TRIPS = 200


def trip_table(frames: HistoryFrames) -> pd.DataFrame:
    """Mỗi Chuyến một dòng: các số hạng của mô hình và số Sự kiện lái theo loại."""
    t = frames.trips[["id", "renter_id", "started_at", "driving_score"]].copy()
    minutes = (frames.trips.ended_at - frames.trips.started_at).dt.total_seconds() / 60
    rows = [
        terms(float(m), float(mins), str(v))
        for m, mins, v in zip(
            frames.trips.distance_m, minutes, frames.trips.vehicle_type, strict=True
        )
    ]
    t[list(TERMS)] = np.array(rows, dtype=float).reshape(-1, len(TERMS))
    e = frames.events[frames.events.trip_id.notna()]
    n = e.groupby(["trip_id", "kind"]).size().unstack(fill_value=0)
    for kind in KINDS:
        t[kind] = t.id.map(n[kind]).fillna(0).astype(float) if kind in n else 0.0
    return t


def learn(t: pd.DataFrame) -> dict[str, dict[str, float]]:
    require(len(t) >= MIN_FIT_TRIPS, f"Cần ít nhất {MIN_FIT_TRIPS} Chuyến để học mức lái thường")
    out = {}
    for kind in KINDS:
        m = PoissonRegressor(alpha=ALPHA, max_iter=1000).fit(t[list(TERMS)], t[kind])
        out[kind] = {
            "intercept": round(float(m.intercept_), 5),
            **{k: round(float(c), 5) for k, c in zip(TERMS, m.coef_, strict=True)},
        }
    return out


def expected(t: pd.DataFrame, coef: dict[str, dict[str, float]]) -> pd.DataFrame:
    x = t[list(TERMS)]
    return pd.DataFrame(
        {k: np.exp(c["intercept"] + sum(x[f] * c[f] for f in TERMS)) for k, c in coef.items()}
    )


def _ratio(t: pd.DataFrame, coef: dict[str, dict[str, float]]) -> pd.Series:
    """Tỉ số trung bình ba loại của từng Người thuê, chỉ người có đủ Chuyến."""
    e = expected(t, coef)
    seen = t.groupby("renter_id")[list(KINDS)].sum()
    usual = e.groupby(t.renter_id).sum()
    ratio = ((seen + 1) / (usual + 1)).mean(axis=1)
    return ratio[t.groupby("renter_id").size() >= MIN_TRIPS]


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    t = trip_table(frames)
    split = split_point(frames)
    window = split - pd.Timedelta(days=WINDOW_DAYS)
    train = t[(t.started_at >= window) & (t.started_at < split)]
    test = t[t.started_at >= split]
    require(len(test) > 0, "Không có Chuyến trong tuần thử")
    coef = learn(train)
    e = expected(test, coef)
    dev = float(np.mean([mean_poisson_deviance(test[k], e[k]) for k in KINDS]))
    same = {k: np.full(len(test), train[k].mean()) for k in KINDS}
    flat = float(np.mean([mean_poisson_deviance(test[k], same[k]) for k in KINDS]))
    # Hai nửa không chồng nhau của 30 ngày cuối; hệ số học từ trước đó.
    end = pd.Timestamp(frames.end)
    early = t[t.started_at < end - pd.Timedelta(days=WINDOW_DAYS)]
    base = learn(early) if len(early) >= MIN_FIT_TRIPS else coef
    last = t[t.started_at >= end - pd.Timedelta(days=WINDOW_DAYS)]
    mid = end - pd.Timedelta(days=WINDOW_DAYS / 2)
    a, b = last[last.started_at < mid], last[last.started_at >= mid]
    both = pd.concat([_ratio(a, base), _ratio(b, base)], axis=1, join="inner")
    keep = float(both.iloc[:, 0].corr(both.iloc[:, 1], "spearman"))
    # Lệch theo quãng đường: tương quan hạng (trị tuyệt đối) với quãng đường trung bình mỗi Chuyến.
    ratio = _ratio(last, base)
    by = last.groupby("renter_id")
    km = by.log_km.mean().reindex(ratio.index)
    bias = abs(float(ratio.corr(km, "spearman")))
    bias_score = abs(float(by.driving_score.mean().reindex(ratio.index).corr(km, "spearman")))
    return Evaluation(
        model=NAME,
        title="Mức lái thường gặp (FR-52)",
        baseline="ai cũng như trung bình của mọi Chuyến",
        test_start=split.to_pydatetime(),
        test_end=frames.end,
        params={"algorithm": "PoissonRegressor", "features": list(TERMS), "alpha": ALPHA},
        metrics=[
            Metric(
                "deviance",
                "Sai số đoán số lần vi phạm mỗi Chuyến (Poisson deviance)",
                round(dev, 4),
                baseline=round(flat, 4),
                target="thấp hơn mốc",
                passed=dev < flat,
            ),
            Metric(
                "distance_bias",
                "Kết quả phụ thuộc quãng đường (tương quan hạng, mốc là Điểm lái trung bình)",
                round(bias, 4),
                baseline=round(bias_score, 4),
                target="thấp hơn mốc",
                passed=bias < bias_score,
            ),
            Metric(
                "stability",
                f"Thứ hạng người lái giữ nguyên giữa hai nửa tháng ({len(both)} người)",
                round(keep, 4),
                target="ghi số",
            ),
        ],
    )


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    t = trip_table(frames)
    t = t[t.started_at >= pd.Timestamp(frames.end) - pd.Timedelta(days=WINDOW_DAYS)]
    coef = learn(t)
    return Fitted(
        artifact={"coef": coef},
        params={"algorithm": "PoissonRegressor", "coef": coef},
        summary={"trips": int(len(t)), "renters": int(t.renter_id.nunique())},
    )
