"""Đặc trưng dùng chung của các mô hình (AD-22). Tên đặc trưng FR-49 cũng là mã yếu tố đóng góp
(AD-33), nên đổi tên ở đây là đổi mã hiển thị trên màn Nguy cơ hỏng.
"""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from app.ml.data import HistoryFrames

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
# Giờ cao điểm (giờ Việt Nam): sáng 6:30–8:30, chiều 16:30–18:30.
PEAK_HOURS = ((6.5, 8.5), (16.5, 18.5))

RISK_FEATURES: tuple[str, ...] = (
    "km_since_maintenance",
    "trips_since_maintenance",
    "hard_brakes",
    "hard_accels",
    "overspeeds",
    "falls",
    "damage_reports_90d",
    "days_since_added",
    "battery_drain_per_km",
)
# Chữ tiếng Việt của yếu tố đóng góp (màn Nguy cơ hỏng, story 11.5).
RISK_FEATURE_LABELS: dict[str, str] = {
    "km_since_maintenance": "Quãng đường từ lần bảo trì gần nhất",
    "trips_since_maintenance": "Số Chuyến từ lần bảo trì gần nhất",
    "hard_brakes": "Phanh gấp",
    "hard_accels": "Tăng tốc gấp",
    "overspeeds": "Quá tốc độ",
    "falls": "Số lần đổ xe",
    "damage_reports_90d": "Báo hỏng 90 ngày qua",
    "days_since_added": "Số ngày từ khi thêm Xe",
    "battery_drain_per_km": "Tốc độ hao pin",
}

CLUSTER_FEATURES: tuple[str, ...] = (
    "inter_campus_share",
    "avg_distance_km",
    "avg_duration_min",
    "peak_share",
    "weekend_share",
    "active_days",
)


def local(ts: pd.Series) -> pd.Series:
    return ts.dt.tz_convert(TZ)


def day_start(days: pd.Series) -> pd.Series:
    """0 giờ (giờ Việt Nam) của mỗi ngày trong cột `date`."""
    return pd.to_datetime(days.astype(str)).dt.tz_localize(TZ)


def is_peak(ts: pd.Series) -> pd.Series:
    t = local(ts)
    hour = t.dt.hour + t.dt.minute / 60
    mask = pd.Series(False, index=ts.index)
    for lo, hi in PEAK_HOURS:
        mask |= (hour >= lo) & (hour < hi)
    return mask


def drop_pct(trips: pd.DataFrame) -> pd.Series:
    return (trips["battery_start"] - trips["battery_end"]).astype(float)


def risk_snapshot(frames: HistoryFrames, at: datetime) -> pd.DataFrame:
    """Đặc trưng FR-49 của từng Xe tại thời điểm `at`, chỉ dùng dữ liệu trước `at`."""
    at = pd.Timestamp(at)
    vehicles = frames.vehicles.set_index("vehicle_code")
    maint = frames.maintenance[frames.maintenance.ended_at <= at]
    last_maint = maint.groupby("vehicle_code").ended_at.max()
    since = pd.Series(pd.Timestamp(frames.start), index=vehicles.index)
    since.update(last_maint)
    trips = frames.trips[frames.trips.ended_at <= at]
    trips = trips[trips.started_at >= trips.vehicle_code.map(since)]
    events = frames.events[frames.events.ts <= at]
    events = events[events.ts >= events.vehicle_code.map(since)]
    damages = frames.damages[
        (frames.damages.reported_at <= at) & (frames.damages.reported_at > at - timedelta(days=90))
    ]
    recent = frames.trips[
        (frames.trips.ended_at <= at) & (frames.trips.ended_at > at - timedelta(days=30))
    ]
    recent = recent[recent.battery_start.notna()]

    out = pd.DataFrame(index=vehicles.index)
    out["vehicle_type"] = vehicles["vehicle_type"]
    out["km_since_maintenance"] = trips.groupby("vehicle_code").distance_m.sum() / 1000
    out["trips_since_maintenance"] = trips.groupby("vehicle_code").size()
    kinds = events.groupby(["vehicle_code", "kind"]).size().unstack(fill_value=0)
    for col, kind in (
        ("hard_brakes", "hard_brake"),
        ("hard_accels", "hard_accel"),
        ("overspeeds", "overspeed"),
        ("falls", "fall"),
    ):
        out[col] = kinds.get(kind, 0)
    out["damage_reports_90d"] = damages.groupby("vehicle_code").size()
    out["days_since_added"] = (at - vehicles["added_at"]).dt.total_seconds() / 86400
    drain = drop_pct(recent).groupby(recent.vehicle_code).sum()
    km = recent.groupby("vehicle_code").distance_m.sum() / 1000
    out["battery_drain_per_km"] = (drain / km.replace(0, np.nan)).fillna(0.0)
    numeric = list(RISK_FEATURES)
    out[numeric] = out[numeric].astype(float).fillna(0.0)
    return out


def risk_label(frames: HistoryFrames, at: datetime, horizon_days: int = 7) -> pd.Series:
    """1 nếu Xe có Báo hỏng trong `horizon_days` ngày sau `at`."""
    at = pd.Timestamp(at)
    later = frames.damages[
        (frames.damages.reported_at > at)
        & (frames.damages.reported_at <= at + timedelta(days=horizon_days))
    ]
    hit = set(later.vehicle_code)
    codes = frames.vehicles.vehicle_code
    return pd.Series([int(c in hit) for c in codes], index=codes.values)


def renter_features(
    frames: HistoryFrames, at: datetime, window_days: int = 30, min_trips: int = 3
) -> pd.DataFrame:
    """Đặc trưng FR-51 của Người thuê có ≥ `min_trips` Chuyến trong `window_days` ngày qua."""
    at = pd.Timestamp(at)
    t = frames.trips[
        (frames.trips.started_at < at)
        & (frames.trips.started_at >= at - timedelta(days=window_days))
    ].copy()
    t["inter"] = (t.start_campus != t.end_campus).astype(float)
    t["km"] = t.distance_m / 1000
    t["minutes"] = (t.ended_at - t.started_at).dt.total_seconds() / 60
    t["peak"] = is_peak(t.started_at).astype(float)
    t["weekend"] = (local(t.started_at).dt.day_of_week >= 5).astype(float)
    t["day"] = local(t.started_at).dt.date
    g = t.groupby("renter_id")
    out = pd.DataFrame(
        {
            "trips": g.size(),
            "inter_campus_share": g.inter.mean(),
            "avg_distance_km": g.km.mean(),
            "avg_duration_min": g.minutes.mean(),
            "peak_share": g.peak.mean(),
            "weekend_share": g.weekend.mean(),
            "active_days": g.day.nunique().astype(float),
        }
    )
    return out[out.trips >= min_trips]
