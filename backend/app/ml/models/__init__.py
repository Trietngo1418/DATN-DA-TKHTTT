"""Danh sách mô hình (AD-22): tên trong `model_run`, job theo lịch, hàm huấn luyện và đánh giá.

Mỗi mô hình là một module có `fit(frames, seed) -> Fitted` và
`evaluate(frames, seed) -> Evaluation`. Các story 11.3–11.7 thay phần ruột mô hình, giữ hai hàm này.
"""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from app.ml.data import HistoryFrames
from app.ml.models import anomaly, cluster, forecast, remaining_range, riding, risk
from app.ml.models.base import Evaluation, Fitted

Cadence = Literal["daily", "weekly"]


@dataclass(frozen=True)
class ModelSpec:
    name: str
    job_id: str
    kind: Literal["train", "score"]
    cadence: Cadence
    fit: Callable[[HistoryFrames, int], Fitted]
    evaluate: Callable[[HistoryFrames, int], Evaluation]


MODELS: dict[str, ModelSpec] = {
    spec.name: spec
    for spec in (
        ModelSpec(
            "range",
            "ml.range.train",
            "train",
            "daily",
            remaining_range.fit,
            remaining_range.evaluate,
        ),
        ModelSpec("anomaly", "ml.anomaly.train", "train", "daily", anomaly.fit, anomaly.evaluate),
        ModelSpec("risk", "ml.risk.run", "score", "daily", risk.fit, risk.evaluate),
        ModelSpec("forecast", "ml.forecast.run", "score", "daily", forecast.fit, forecast.evaluate),
        ModelSpec("cluster", "ml.cluster.run", "score", "weekly", cluster.fit, cluster.evaluate),
        ModelSpec("riding", "ml.riding.train", "train", "weekly", riding.fit, riding.evaluate),
    )
}
