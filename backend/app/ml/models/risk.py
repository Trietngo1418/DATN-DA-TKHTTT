"""Nguy cơ hỏng trong 7 ngày (FR-49; bản đầu cho story 11.5).

Mỗi ngày lúc 0 giờ chụp đặc trưng của từng Xe (`features.risk_snapshot`), nhãn là "có Báo hỏng
trong 7 ngày sau". Hồi quy logistic trên đặc trưng chuẩn hóa; yếu tố đóng góp của một Xe là
hệ số × giá trị chuẩn hóa, lấy 1–3 yếu tố dương lớn nhất (cách tính chốt ở story 11.5).
Chấm tại 0 giờ ngày đầu tập kiểm thử: trong 10 Xe nguy cơ cao nhất có bao nhiêu Xe hỏng thật.
Mốc so sánh: luật "kiểm tra sau mỗi N km" (xếp theo km từ lần bảo trì gần nhất), kèm tỉ lệ nền.
"""

from datetime import timedelta

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

from app.ml.data import HistoryFrames
from app.ml.features import RISK_FEATURES, risk_label, risk_snapshot
from app.ml.models.base import Evaluation, Fitted, Metric, require, split_point

NAME = "risk"
HORIZON_DAYS = 7
WARMUP_DAYS = 14  # bỏ hai tuần đầu: bộ đếm "từ lần bảo trì" chưa có nghĩa
TOP_K = 10
TARGET_HITS = 5


def training_set(frames: HistoryFrames, until: pd.Timestamp) -> tuple[pd.DataFrame, pd.Series]:
    """Ảnh chụp hằng ngày từ hết tuần thứ hai tới `until - 7 ngày` (nhãn không chạm `until`)."""
    first = pd.Timestamp(frames.start) + timedelta(days=WARMUP_DAYS)
    last = until - timedelta(days=HORIZON_DAYS)
    xs, ys = [], []
    at = first
    while at <= last:
        xs.append(risk_snapshot(frames, at.to_pydatetime())[list(RISK_FEATURES)])
        ys.append(risk_label(frames, at.to_pydatetime(), HORIZON_DAYS))
        at += timedelta(days=1)
    require(len(xs) >= 7, "Cần ít nhất 3 tuần lịch sử để học Nguy cơ hỏng")
    x, y = pd.concat(xs, ignore_index=True), pd.concat(ys, ignore_index=True)
    require(y.sum() >= 5, "Lịch sử có quá ít Báo hỏng để học Nguy cơ hỏng")
    return x, y


def _model() -> Pipeline:
    return make_pipeline(
        StandardScaler(), LogisticRegression(C=1.0, class_weight="balanced", max_iter=2000)
    )


def top_factors(model: Pipeline, x: pd.DataFrame, k: int = 3) -> list[list[str]]:
    """1–3 yếu tố đóng góp dương lớn nhất của từng Xe (hệ số × giá trị chuẩn hóa)."""
    scaler, clf = model.steps[0][1], model.steps[-1][1]
    contrib = scaler.transform(x[list(RISK_FEATURES)]) * clf.coef_[0]
    out = []
    for row in contrib:
        order = np.argsort(-row)
        picked = [RISK_FEATURES[i] for i in order[:k] if row[i] > 0]
        out.append(picked or [RISK_FEATURES[int(order[0])]])
    return out


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    split = split_point(frames)
    x, y = training_set(frames, split)
    model = _model().fit(x, y)
    snap = risk_snapshot(frames, split.to_pydatetime())
    label = risk_label(frames, split.to_pydatetime(), HORIZON_DAYS).reindex(snap.index)
    risk = pd.Series(model.predict_proba(snap[list(RISK_FEATURES)])[:, 1], index=snap.index)
    # Xếp đồng hạng theo mã Xe để kết quả tất định.
    top = risk.sort_index().sort_values(ascending=False, kind="stable").index[:TOP_K]
    rule = snap.km_since_maintenance.sort_index().sort_values(ascending=False, kind="stable")
    rule_top = rule.index[:TOP_K]
    hits = int(label[top].sum())
    rule_hits = int(label[rule_top].sum())
    base_rate = float(label.mean())
    n_km = float(rule.iloc[TOP_K - 1])
    auc = float(roc_auc_score(label, risk)) if 0 < label.sum() < len(label) else None
    return Evaluation(
        model=NAME,
        title="Nguy cơ hỏng trong 7 ngày (FR-49)",
        baseline=(
            f"kiểm tra sau mỗi N km (N = {n_km:.0f} km: 10 Xe chạy nhiều km nhất từ lần bảo trì)"
        ),
        test_start=split.to_pydatetime(),
        test_end=frames.end,
        params={
            "algorithm": "LogisticRegression",
            "features": list(RISK_FEATURES),
            "class_weight": "balanced",
            "horizon_days": HORIZON_DAYS,
            "train_rows": int(len(x)),
        },
        metrics=[
            Metric(
                "top10_hits",
                "Xe hỏng thật trong 10 Xe nguy cơ cao nhất",
                float(hits),
                float(rule_hits),
                f"≥ {TARGET_HITS} và hơn mốc",
                hits >= TARGET_HITS and hits > rule_hits,
            ),
            Metric(
                "random_top10",
                "Kỳ vọng nếu chọn ngẫu nhiên 10 Xe (tỉ lệ nền × 10)",
                round(base_rate * TOP_K, 2),
            ),
            Metric(
                "base_rate", "Tỉ lệ nền: Xe có Báo hỏng trong 7 ngày", round(base_rate, 4), unit="%"
            ),
            Metric("auc", "AUC trên tập kiểm thử", None if auc is None else round(auc, 4)),
        ],
        notes=[f"Top 10: {', '.join(top)}", f"Hỏng thật: {', '.join(label[label == 1].index)}"],
    )


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    """Học trên mọi ảnh chụp đã đủ nhãn, rồi chấm Nguy cơ hỏng của mọi Xe tại cuối lịch sử."""
    end = pd.Timestamp(frames.end)
    x, y = training_set(frames, end)
    model = _model().fit(x, y)
    snap = risk_snapshot(frames, end.to_pydatetime())
    scores = pd.DataFrame(
        {
            "vehicle_code": snap.index,
            "risk": model.predict_proba(snap[list(RISK_FEATURES)])[:, 1].round(4),
            "top_factors": top_factors(model, snap),
        }
    ).sort_values("risk", ascending=False, kind="stable")
    return Fitted(
        artifact={"model": model, "features": list(RISK_FEATURES), "scores": scores, "at": end},
        params={"algorithm": "LogisticRegression", "features": list(RISK_FEATURES)},
        summary={"train_rows": int(len(x)), "positives": int(y.sum())},
    )
