"""Phân cụm Nhóm hành vi Người thuê (FR-51; bản đầu cho story 11.7).

Người thuê có ≥ 3 Chuyến trong 30 ngày gần nhất; K-means trên đặc trưng đã chuẩn hóa
(`features.CLUSTER_FEATURES`), số nhóm chọn theo silhouette (2–8). Tên gợi ý theo luật trên tâm
cụm. Chấm bằng kiểu gài sẵn của story 11.1 (`hist_renter.persona`, mô hình không đọc cột này):
mỗi kiểu chính nằm ≥ 80% trong một nhóm, ba kiểu ở ba nhóm khác nhau, tên khớp kiểu.
"""

import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler

from app.ml.data import HistoryFrames
from app.ml.features import CLUSTER_FEATURES, renter_features
from app.ml.models.base import Evaluation, Fitted, Metric, require

NAME = "cluster"
K_RANGE = range(2, 9)
MIN_GROUP = 5  # nhóm dưới 5 người gộp vào "Khác" ở API tổng hợp
TARGET_PURITY = 0.8
RARE_ACTIVE_DAYS = 6
MAIN_PERSONAS = {
    "inter_campus_peak": "Đi liên cơ sở giờ cao điểm",
    "short_on_campus": "Đi ngắn trong khuôn viên",
    "weekend": "Dùng cuối tuần",
}


def suggest_name(center: pd.Series) -> str:
    """Tên gợi ý từ tâm cụm (đơn vị gốc, chưa chuẩn hóa)."""
    if center.inter_campus_share >= 0.5:
        if center.peak_share >= 0.5:
            return "Đi liên cơ sở giờ cao điểm"
        return "Đi liên cơ sở ngoài giờ cao điểm"
    if center.weekend_share >= 0.5:
        return "Dùng cuối tuần"
    # Dưới khoảng 1,5 ngày thuê mỗi tuần (30 ngày): nhịp thưa nói rõ hơn quãng đi.
    if center.active_days <= RARE_ACTIVE_DAYS:
        return "Ít khi thuê"
    if center.avg_distance_km >= 12 and center.peak_share < 0.3:
        return "Đi đường dài ngoài giờ cao điểm"
    if center.avg_distance_km <= 1.5:
        return "Đi ngắn trong khuôn viên"
    return "Đi lẻ tẻ"


def cluster(features: pd.DataFrame, seed: int) -> tuple[pd.Series, pd.DataFrame, dict[int, float]]:
    """Nhãn nhóm của từng Người thuê, tâm cụm (đơn vị gốc) và silhouette của từng k."""
    require(len(features) >= 10, "Cần ít nhất 10 Người thuê có ≥ 3 Chuyến trong 30 ngày")
    x = StandardScaler().fit_transform(features[list(CLUSTER_FEATURES)])
    scores: dict[int, float] = {}
    best: tuple[float, int, KMeans] | None = None
    for k in K_RANGE:
        if k >= len(features):
            break
        km = KMeans(n_clusters=k, n_init=10, random_state=seed).fit(x)
        scores[k] = round(float(silhouette_score(x, km.labels_)), 4)
        if best is None or scores[k] > best[0]:
            best = (scores[k], k, km)
    assert best is not None
    labels = pd.Series(best[2].labels_, index=features.index, name="cluster")
    centers = features[list(CLUSTER_FEATURES)].groupby(labels).mean()
    centers["size"] = labels.value_counts().sort_index()
    centers["name"] = [suggest_name(c) for _, c in centers.iterrows()]
    return labels, centers, scores


def evaluate(frames: HistoryFrames, seed: int) -> Evaluation:
    feats = renter_features(frames, frames.end)
    labels, centers, scores = cluster(feats, seed)
    persona = frames.renters.set_index("renter_id").persona.reindex(feats.index)
    metrics: list[Metric] = []
    majority: dict[str, int] = {}
    for p, expected in MAIN_PERSONAS.items():
        members = labels[persona == p]
        require(len(members) > 0, f"Không có Người thuê kiểu {p} đủ 3 Chuyến")
        top = int(members.value_counts().idxmax())
        majority[p] = top
        share = float((members == top).mean())
        name = centers.loc[top, "name"]
        metrics.append(
            Metric(
                f"purity_{p}",
                f"{expected}: tỉ lệ nằm cùng một nhóm ({len(members)} người)",
                round(share, 4),
                target="≥ 80%, tên khớp",
                passed=share >= TARGET_PURITY and name == expected,
                unit="%",
            )
        )
    distinct = len(set(majority.values())) == len(MAIN_PERSONAS)
    metrics.append(
        Metric(
            "distinct_groups",
            "Ba kiểu rơi vào ba nhóm khác nhau",
            float(distinct),
            target="có",
            passed=distinct,
            unit="bool",
        )
    )
    small = centers[centers["size"] < MIN_GROUP]
    metrics.append(
        Metric(
            "other_group_size", 'Số người nhóm "Khác" (nhóm < 5 người)', float(small["size"].sum())
        )
    )
    k = len(centers)
    return Evaluation(
        model=NAME,
        title="Nhóm hành vi Người thuê (FR-51)",
        baseline="không có mốc (chấm theo kiểu gài sẵn)",
        test_start=pd.Timestamp(frames.end).to_pydatetime() - pd.Timedelta(days=30),
        test_end=frames.end,
        params={
            "algorithm": "KMeans",
            "features": list(CLUSTER_FEATURES),
            "k": k,
            "silhouette": scores,
        },
        metrics=metrics,
        notes=[f"Nhóm {i}: {c['name']}, {int(c['size'])} người" for i, c in centers.iterrows()],
    )


def fit(frames: HistoryFrames, seed: int) -> Fitted:
    feats = renter_features(frames, frames.end)
    labels, centers, scores = cluster(feats, seed)
    # Tên gợi ý duy nhất trong một lần chạy (nhóm đông hơn giữ tên gốc, nhóm sau thêm " 2", " 3"),
    # để đổi tên và mang tên sang tuần sau khớp đúng một nhóm.
    seen: dict[str, int] = {}
    unique: dict[int, str] = {}
    for no, c in centers.sort_values("size", ascending=False, kind="stable").iterrows():
        seen[c["name"]] = seen.get(c["name"], 0) + 1
        unique[int(no)] = c["name"] if seen[c["name"]] == 1 else f"{c['name']} {seen[c['name']]}"
    outputs = [
        {
            "cluster_no": int(no),
            "suggested_name": unique[int(no)],
            "size": int(c["size"]),
            "centroid": {f: round(float(c[f]), 4) for f in CLUSTER_FEATURES},
            "members": sorted(str(r) for r in labels.index[labels == no]),
        }
        for no, c in centers.iterrows()
    ]
    return Fitted(
        artifact={
            "features": list(CLUSTER_FEATURES),
            "centers": centers,
            "members": labels.rename_axis("renter_id").reset_index(),
        },
        params={"algorithm": "KMeans", "k": len(centers), "silhouette": scores},
        summary={"renters": int(len(feats))},
        outputs=outputs,
    )
