"""Nguy cơ hỏng trong 7 ngày (FR-49, story 11.5).

Mỗi ngày lúc 0 giờ chụp đặc trưng của từng Xe (`features.risk_snapshot`), nhãn là "có Báo hỏng
trong 7 ngày sau". Hồi quy logistic trên đặc trưng chuẩn hóa, cân lớp (Xe hỏng ít hơn Xe lành), với
**hệ số không âm**: thêm km, thêm lần đổ, thêm Sự kiện lái không bao giờ làm Nguy cơ giảm. Các đặc
trưng tương quan mạnh với nhau (km, số Chuyến, phanh gấp), nên hồi quy thường hay cho một vài hệ số
âm, đổi dấu theo seed, và màn hình sẽ ghi "Phanh gấp" làm yếu tố cho Xe ít phanh gấp hơn trung bình.

**Yếu tố đóng góp** của một Xe = hệ số × giá trị chuẩn hóa của từng đặc trưng (chỉ đặc trưng
cao hơn trung bình của dữ liệu học mới đóng góp dương); lấy 1–3 yếu tố dương lớn nhất. Xe không có
yếu tố dương nào (Nguy cơ thấp) thì ghi đặc trưng có hệ số × giá trị gốc lớn nhất, tức đặc trưng
đẩy Nguy cơ lên nhiều nhất so với một Xe vừa bảo trì. Mã yếu tố là tên đặc trưng
(`RISK_FEATURES`), chữ hiển thị ở `RISK_FEATURE_LABELS`.

**Điểm là thứ hạng, không phải xác suất.** Cân lớp làm mô hình học như thể nửa đội Xe hỏng mỗi
tuần, nên điểm thô của Xe đầu bảng lên 97–99%. Hệ số chặn được trả lại về tỉ lệ nền của dữ liệu
học (hiệu chỉnh tiên nghiệm, King và Zeng 2001): thứ hạng giữ nguyên, Brier giảm ở mọi seed thử.
Nhưng kể cả vậy (và cả khi thử Platt, isotonic trên tuần gần nhất), điểm Brier chỉ ngang dự báo
bằng tỉ lệ nền, và 10 Xe đầu có điểm trung bình khoảng 0,9 trong khi chỉ khoảng 6 Xe hỏng thật.
50 Xe và vài tuần nhãn không đủ để hiệu chỉnh xác suất từng Xe. Vì vậy màn hình nên ghi hạng và tỉ
lệ trúng đo được của nhóm 10 Xe đầu (`top10_hits`), không ghi phần trăm từng Xe. `evaluate` báo
Brier và khoảng cách "điểm trung bình 10 Xe đầu so với tỉ lệ hỏng thật" để thấy điều này.

**Đánh giá cuốn chiếu.** Một mốc chụp chỉ có 50 Xe nên số "Xe hỏng thật trong 10 Xe đầu" dao động
mạnh theo seed. Vì vậy chấm ở 7 mốc liên tiếp (0 giờ mỗi ngày, từ 13 tới 7 ngày trước khi hết
lịch sử). Ở mỗi mốc, mô hình chỉ học từ ảnh chụp có nhãn kết thúc trước mốc đó, rồi lấy trung bình.
Mốc so sánh là luật "kiểm tra sau mỗi N km" (10 Xe chạy nhiều km nhất từ lần bảo trì) trên cùng các
mốc, kèm tỉ lệ nền. Thử trên 12 tổ hợp seed và ngày kết thúc (4 seed × 3 ngày): hệ số không âm đạt
12/12 (trung bình 6,36 Xe so với luật 5,14), hồi quy logistic thường 11/12, cây tăng cường và rừng
ngẫu nhiên kém hơn luật N km ở nhiều tổ hợp.
"""

from dataclasses import dataclass
from datetime import timedelta

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.special import expit
from sklearn.base import BaseEstimator, ClassifierMixin
from sklearn.metrics import roc_auc_score
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

from app.ml.data import HistoryFrames
from app.ml.features import RISK_FEATURES, risk_label, risk_snapshot
from app.ml.models.base import Evaluation, Fitted, Metric, require

NAME = "risk"
HORIZON_DAYS = 7
WARMUP_DAYS = 14  # bỏ hai tuần đầu: bộ đếm "từ lần bảo trì" chưa có nghĩa
TOP_K = 10
TARGET_HITS = 5
ORIGINS = 7  # số mốc chấm cuốn chiếu
FEATURES = list(RISK_FEATURES)


@dataclass
class Snapshots:
    """Ảnh chụp đặc trưng và nhãn theo ngày (tính một lần, dùng lại cho mọi mốc)."""

    days: list[pd.Timestamp]
    x: dict[pd.Timestamp, pd.DataFrame]
    y: dict[pd.Timestamp, pd.Series]

    def training(self, origin: pd.Timestamp) -> tuple[pd.DataFrame, pd.Series]:
        """Ảnh chụp có nhãn kết thúc không quá `origin` (không nhìn trước)."""
        days = [d for d in self.days if d <= origin - timedelta(days=HORIZON_DAYS)]
        require(len(days) >= 7, "Cần ít nhất 3 tuần lịch sử để học Nguy cơ hỏng")
        x = pd.concat([self.x[d][FEATURES] for d in days], ignore_index=True)
        y = pd.concat([self.y[d] for d in days], ignore_index=True)
        require(y.sum() >= 5, "Lịch sử có quá ít Báo hỏng để học Nguy cơ hỏng")
        return x, y


def snapshots(frames: HistoryFrames, last: pd.Timestamp) -> Snapshots:
    """Ảnh chụp mỗi 0 giờ từ hết hai tuần đầu tới `last` (nhãn cần 7 ngày sau mỗi mốc)."""
    first = pd.Timestamp(frames.start) + timedelta(days=WARMUP_DAYS)
    days: list[pd.Timestamp] = []
    at = first
    while at <= last:
        days.append(at)
        at += timedelta(days=1)
    x = {d: risk_snapshot(frames, d.to_pydatetime()) for d in days}
    y = {d: risk_label(frames, d.to_pydatetime(), HORIZON_DAYS).reindex(x[d].index) for d in days}
    return Snapshots(days, x, y)


def training_set(frames: HistoryFrames, until: pd.Timestamp) -> tuple[pd.DataFrame, pd.Series]:
    """Ảnh chụp hằng ngày có nhãn nằm trọn trước `until`."""
    return snapshots(frames, until - timedelta(days=HORIZON_DAYS)).training(until)


class NonNegativeLogit(ClassifierMixin, BaseEstimator):
    """Hồi quy logistic cân lớp, phạt L2 như scikit-learn (`C`), hệ số ≥ 0, hệ số chặn tự do.

    Tối ưu bằng L-BFGS-B của scipy (có cận), tất định, không cần seed.
    """

    def __init__(self, C: float = 1.0) -> None:
        self.C = C

    def fit(self, x: np.ndarray, y: np.ndarray) -> "NonNegativeLogit":
        x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
        n, d = x.shape
        pos = float(y.sum())
        require(0 < pos < n, "Cần cả Xe có và không có Báo hỏng để học Nguy cơ hỏng")
        weight = np.where(y == 1, n / (2 * pos), n / (2 * (n - pos)))  # class_weight="balanced"

        def loss(theta: np.ndarray) -> tuple[float, np.ndarray]:
            b, w = theta[0], theta[1:]
            z = x @ w + b
            g = self.C * weight * (expit(z) - y)
            value = self.C * float(np.sum(weight * (np.logaddexp(0, z) - y * z))) + 0.5 * w @ w
            return value, np.concatenate([[g.sum()], x.T @ g + w])

        bounds = [(None, None)] + [(0.0, None)] * d
        res = minimize(loss, np.zeros(d + 1), jac=True, method="L-BFGS-B", bounds=bounds)
        self.converged_ = bool(res.success)
        self.n_iter_ = int(res.nit)
        # Cân lớp đặt tỉ lệ nền ngầm là 1/2; cộng log-odds của tỉ lệ nền thật để điểm quay về thang
        # của dữ liệu (hiệu chỉnh tiên nghiệm). Chỉ dời hệ số chặn nên thứ hạng không đổi.
        self.prior_shift_ = float(np.log(pos / (n - pos)))
        self.intercept_ = np.array([res.x[0] + self.prior_shift_])
        self.coef_ = res.x[1:].reshape(1, -1)
        self.classes_ = np.array([0, 1])
        self.n_features_in_ = d
        return self

    def decision_function(self, x: np.ndarray) -> np.ndarray:
        return np.asarray(x, dtype=float) @ self.coef_[0] + self.intercept_[0]

    def predict_proba(self, x: np.ndarray) -> np.ndarray:
        p = expit(self.decision_function(x))
        return np.column_stack([1 - p, p])

    def predict(self, x: np.ndarray) -> np.ndarray:
        return (self.decision_function(x) > 0).astype(int)


def _model() -> Pipeline:
    return make_pipeline(StandardScaler(), NonNegativeLogit(C=1.0))


def top_factors(model: Pipeline, x: pd.DataFrame, k: int = 3) -> list[list[str]]:
    """1–3 yếu tố đóng góp dương lớn nhất của từng Xe (hệ số × giá trị chuẩn hóa)."""
    scaler, clf = model.steps[0][1], model.steps[-1][1]
    coef = clf.coef_[0]
    raw = x[FEATURES].to_numpy(dtype=float)
    contrib = scaler.transform(x[FEATURES]) * coef
    # Xe không có yếu tố dương (Nguy cơ thấp): ghi đặc trưng đẩy Nguy cơ lên nhiều nhất so với một
    # Xe vừa bảo trì (giá trị 0), tức hệ số × giá trị gốc. Mọi hệ số bằng 0 thì so giá trị gốc.
    weight = coef if (coef > 0).any() else np.ones_like(coef)
    absolute = raw * (weight / scaler.scale_)
    out = []
    for row, total in zip(contrib, absolute, strict=True):
        order = np.argsort(-row, kind="stable")
        picked = [FEATURES[i] for i in order[:k] if row[i] > 0]
        out.append(picked or [FEATURES[int(np.argmax(total))]])
    return out


def _coef(model: Pipeline) -> dict[str, float]:
    return {
        f: round(float(c), 4) for f, c in zip(FEATURES, model.steps[-1][1].coef_[0], strict=True)
    }


def _top(scores: pd.Series) -> pd.Index:
    # Xếp đồng hạng theo mã Xe để kết quả tất định.
    return scores.sort_index().sort_values(ascending=False, kind="stable").index[:TOP_K]


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    end = pd.Timestamp(frames.end)
    snaps = snapshots(frames, end - timedelta(days=HORIZON_DAYS))
    require(len(snaps.days) >= ORIGINS + 14, "Cần ít nhất 5 tuần lịch sử để chấm Nguy cơ hỏng")
    origins = snaps.days[-ORIGINS:]
    hits, rule_hits, base, n_kms, top_scores = [], [], [], [], []
    pooled_y: list[int] = []
    pooled_p: list[float] = []
    pooled_prior: list[float] = []  # dự báo bằng tỉ lệ nền của dữ liệu học (mốc cho Brier)
    risk = pd.Series(dtype=float)
    for origin in origins:
        x, y = snaps.training(origin)
        model = _model().fit(x, y)
        snap, label = snaps.x[origin], snaps.y[origin]
        risk = pd.Series(model.predict_proba(snap[FEATURES])[:, 1], index=snap.index)
        rule = snap.km_since_maintenance
        hits.append(int(label[_top(risk)].sum()))
        top_scores.append(float(risk[_top(risk)].mean()))
        pooled_prior += [float(y.mean())] * len(label)
        rule_hits.append(int(label[_top(rule)].sum()))
        base.append(float(label.mean()))
        n_kms.append(float(rule.sort_values(ascending=False).iloc[TOP_K - 1]))
        pooled_y += label.tolist()
        pooled_p += risk.tolist()
    mean_hits, mean_rule = float(np.mean(hits)), float(np.mean(rule_hits))
    base_rate = float(np.mean(base))
    auc = float(roc_auc_score(pooled_y, pooled_p)) if 0 < sum(pooled_y) < len(pooled_y) else None
    yy = np.asarray(pooled_y, dtype=float)
    brier = float(np.mean((np.asarray(pooled_p) - yy) ** 2))
    brier_prior = float(np.mean((np.asarray(pooled_prior) - yy) ** 2))
    last = origins[-1]
    return Evaluation(
        model=NAME,
        title="Nguy cơ hỏng trong 7 ngày (FR-49)",
        baseline=(
            f"kiểm tra sau mỗi N km (N trung bình {np.mean(n_kms):.0f} km: 10 Xe chạy nhiều km "
            "nhất từ lần bảo trì)"
        ),
        test_start=origins[0].to_pydatetime(),
        test_end=frames.end,
        params={
            "algorithm": "NonNegativeLogit (hồi quy logistic, hệ số ≥ 0)",
            "features": FEATURES,
            "class_weight": "balanced, hệ số chặn hiệu chỉnh về tỉ lệ nền",
            "horizon_days": HORIZON_DAYS,
            "origins": ORIGINS,
            "train_rows_last": int(len(snaps.training(last)[0])),
        },
        metrics=[
            Metric(
                "top10_hits",
                f"Xe hỏng thật trong 10 Xe nguy cơ cao nhất (trung bình {ORIGINS} mốc)",
                round(mean_hits, 2),
                round(mean_rule, 2),
                f"≥ {TARGET_HITS} và hơn mốc",
                mean_hits >= TARGET_HITS and mean_hits > mean_rule,
            ),
            Metric(
                "top10_hits_last",
                f"Như trên, riêng mốc {last:%d/%m}",
                float(hits[-1]),
                float(rule_hits[-1]),
            ),
            Metric(
                "random_top10",
                "Kỳ vọng nếu chọn ngẫu nhiên 10 Xe (tỉ lệ nền × 10)",
                round(base_rate * TOP_K, 2),
            ),
            Metric(
                "base_rate", "Tỉ lệ nền: Xe có Báo hỏng trong 7 ngày", round(base_rate, 4), unit="%"
            ),
            Metric("auc", "AUC trên các mốc chấm", None if auc is None else round(auc, 4)),
            Metric(
                "brier",
                "Brier của điểm (mốc: dự báo bằng tỉ lệ nền của dữ liệu học)",
                round(brier, 4),
                round(brier_prior, 4),
            ),
            Metric(
                "top10_score_vs_hit",
                "10 Xe đầu: điểm trung bình (mô hình) so với tỉ lệ hỏng thật (mốc)",
                round(float(np.mean(top_scores)), 4),
                round(mean_hits / TOP_K, 4),
                unit="%",
            ),
        ],
        notes=[
            f"Từng mốc, mô hình: {hits}; luật N km: {rule_hits}",
            f"Top 10 mốc {last:%d/%m}: {', '.join(_top(risk))}",
        ],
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
            "risk": model.predict_proba(snap[FEATURES])[:, 1].round(4),
            "top_factors": top_factors(model, snap),
        }
    )
    scores = scores.sort_values(["risk", "vehicle_code"], ascending=[False, True], kind="stable")
    features = snap[FEATURES].round(3)
    outputs = [
        {
            "vehicle_code": row.vehicle_code,
            "risk": float(row.risk),
            "top_factors": list(row.top_factors),
            "features": {k: float(v) for k, v in features.loc[row.vehicle_code].items()},
        }
        for row in scores.itertuples()
    ]
    return Fitted(
        artifact={"model": model, "features": FEATURES, "scores": scores, "at": end},
        params={"algorithm": "NonNegativeLogit", "features": FEATURES, "coef": _coef(model)},
        summary={
            "train_rows": int(len(x)),
            "positives": int(y.sum()),
            "converged": model.steps[-1][1].converged_,
            "n_iter": model.steps[-1][1].n_iter_,
        },
        outputs=outputs,
    )
