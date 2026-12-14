"""Kiểu dùng chung của các mô hình: kết quả huấn luyện, bảng đánh giá, cách chia tập kiểm thử."""

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

import pandas as pd

from app.ml.data import HistoryFrames

# Tập kiểm thử là 7 ngày cuối của lịch sử; mọi thứ trước đó là tập huấn luyện.
TEST_DAYS = 7


class NotEnoughData(RuntimeError):
    """Lịch sử quá ít để huấn luyện (chưa chạy `seed-history`?)."""


def _number(value: float | None) -> float | None:
    # NaN, vô cực không ghi được vào JSONB: thành null.
    if value is None or not math.isfinite(float(value)):
        return None
    return float(value)


@dataclass
class Metric:
    key: str
    label: str
    model: float | None
    baseline: float | None = None
    target: str = ""
    passed: bool | None = None
    unit: str = ""

    def as_dict(self) -> dict[str, Any]:
        # Ép về kiểu Python thuần: numpy.float64, numpy.bool_ không ghi được vào JSONB.
        return {
            "label": self.label,
            "model": _number(self.model),
            "baseline": _number(self.baseline),
            "target": self.target,
            "passed": None if self.passed is None else bool(self.passed),
            "unit": self.unit,
        }


@dataclass
class Evaluation:
    model: str
    title: str
    baseline: str
    test_start: datetime
    test_end: datetime
    params: dict[str, Any] = field(default_factory=dict)
    metrics: list[Metric] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)

    def metrics_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {m.key: m.as_dict() for m in self.metrics}
        out["_test"] = {"start": self.test_start.isoformat(), "end": self.test_end.isoformat()}
        out["_baseline"] = self.baseline
        return out

    @property
    def passed(self) -> bool:
        return all(m.passed is not False for m in self.metrics)


@dataclass
class Fitted:
    """Kết quả huấn luyện trên toàn bộ lịch sử: `artifact` ghi ra joblib, `params` vào model_run."""

    artifact: dict[str, Any]
    params: dict[str, Any] = field(default_factory=dict)
    summary: dict[str, Any] = field(default_factory=dict)
    # Kết quả để ghi bảng màn hình đọc (D15–D17), kiểu Python thuần (gửi qua tiến trình).
    outputs: Any = None


def split_point(frames: HistoryFrames) -> pd.Timestamp:
    return pd.Timestamp(frames.end) - timedelta(days=TEST_DAYS)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise NotEnoughData(message)
