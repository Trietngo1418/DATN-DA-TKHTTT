"""Danh sách đóng các giá trị cấu hình của FR-55 (AD-18): khóa, kiểu, mặc định, miền hợp lệ.

Chỉ `app.modules.catalog.settings` đọc và ghi bảng `system_setting`; mô-đun khác gọi
`settings.get(...)`. Thêm khóa mới là việc sửa FR-55 và spine, không tự thêm trong story.
Giá trị ngoài danh sách này (chu kỳ job, khóa API, ngưỡng KPI, ngưỡng pin) nằm ở `.env`.

Mọi giá trị là số nguyên. Hồ sơ `demo` hạ mặc định của hai mốc thời gian dài để demo nhanh;
thời gian Đặt giữ giữ 10 phút vì kiểm chứng FR-55 đổi nó ngay trong buổi demo.
"""

from dataclasses import dataclass
from typing import Literal

from app.core.errors import AppError

Group = Literal["otp", "reservation", "login_lock", "offline", "driving_score", "speed_limit"]
Profile = Literal["dev", "demo", "test"]


@dataclass(frozen=True, slots=True)
class SettingDef:
    key: str
    group: Group
    default: int
    min: int
    max: int
    unit: Literal["minute", "second", "point", "kmh"]
    demo_default: int | None = None


_DEFS = (
    SettingDef("otp_ttl_minutes", "otp", 10, 1, 60, "minute"),
    SettingDef("reservation_hold_minutes", "reservation", 10, 1, 30, "minute"),
    SettingDef("login_lock_minutes", "login_lock", 15, 1, 1440, "minute", demo_default=2),
    SettingDef("offline_parked_minutes", "offline", 15, 1, 120, "minute", demo_default=2),
    SettingDef("offline_moving_seconds", "offline", 60, 10, 600, "second"),
    SettingDef("score_weight_hard_brake", "driving_score", 8, 0, 100, "point"),
    SettingDef("score_weight_hard_accel", "driving_score", 5, 0, 100, "point"),
    SettingDef("score_weight_overspeed", "driving_score", 10, 0, 100, "point"),
    SettingDef("score_weight_fall", "driving_score", 20, 0, 100, "point"),
    SettingDef("speed_limit_kmh_e_scooter", "speed_limit", 15, 5, 40, "kmh"),
    SettingDef("speed_limit_kmh_e_bike", "speed_limit", 25, 5, 40, "kmh"),
    SettingDef("speed_limit_kmh_bike", "speed_limit", 25, 5, 40, "kmh"),
)

REGISTRY: dict[str, SettingDef] = {d.key: d for d in _DEFS}


def get_def(key: str) -> SettingDef:
    """Khóa lạ là lỗi lập trình, ném `KeyError`."""
    try:
        return REGISTRY[key]
    except KeyError:
        raise KeyError(f"Khóa cấu hình không có trong registry: {key!r}") from None


def default_for(key: str, profile: Profile) -> int:
    d = get_def(key)
    if profile == "demo" and d.demo_default is not None:
        return d.demo_default
    return d.default


def validate(key: str, value: object) -> int:
    """Kiểm khóa, kiểu, miền trước khi ghi. Sai thì ném `AppError` 422."""
    d = REGISTRY.get(key)
    if d is None:
        raise AppError(
            "SETTING_UNKNOWN", "unknown setting key", status_code=422, details={"key": key}
        )
    # bool là lớp con của int trong Python nên phải loại riêng.
    if isinstance(value, bool) or not isinstance(value, int):
        raise AppError(
            "SETTING_INVALID_TYPE",
            "setting value must be an integer",
            status_code=422,
            details={"key": key, "expected": "integer"},
        )
    if not d.min <= value <= d.max:
        raise AppError(
            "SETTING_OUT_OF_RANGE",
            "setting value out of range",
            status_code=422,
            details={"key": key, "min": d.min, "max": d.max},
        )
    return value
