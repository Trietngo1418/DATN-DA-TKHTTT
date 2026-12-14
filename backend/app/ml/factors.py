"""Mã yếu tố đóng góp của Nguy cơ hỏng (FR-49, AD-33): tên đặc trưng, chữ tiếng Việt, đơn vị.

Tách khỏi `features.py` (nạp pandas) để router đọc được mà không nạp thư viện học máy lúc khởi động.
"""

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
# Đơn vị ghi cạnh giá trị yếu tố ("412 km", "6 lần").
RISK_FEATURE_UNITS: dict[str, str] = {
    "km_since_maintenance": "km",
    "trips_since_maintenance": "Chuyến",
    "hard_brakes": "lần",
    "hard_accels": "lần",
    "overspeeds": "lần",
    "falls": "lần",
    "damage_reports_90d": "lần",
    "days_since_added": "ngày",
    "battery_drain_per_km": "%/km",
}
