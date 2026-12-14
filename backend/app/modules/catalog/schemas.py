"""Schema API của catalog."""

from datetime import datetime
from typing import Annotated, Any

from pydantic import AwareDatetime, BaseModel, Field

from app.core.enums import CampusCode, RenterKind, VehicleType, ZoneKind


class TariffOut(BaseModel):
    renter_kind: RenterKind
    vehicle_type: VehicleType
    unlock_fee: int = Field(description="Phí mở khóa (đồng)")
    per_minute: int = Field(description="Đơn giá mỗi phút (đồng)")
    per_km: int = Field(description="Đơn giá mỗi km (đồng)")
    effective_from: datetime


class TariffListOut(BaseModel):
    items: list[TariffOut]


class PublicRulesOut(BaseModel):
    """Luật thuê Khách thấy trên trang mở đầu (story 14.13).

    Chữ trang mở đầu lấy số từ đây, không viết cứng.
    """

    min_unlock_balance: int = Field(description="Số dư tối thiểu để mở khóa (đồng)")
    low_battery_pct: int = Field(
        description="Xe điện dưới mức pin này không cho thuê và không hiện trên bản đồ (%)"
    )
    fare_warn_pct: int = Field(
        description="Cước tạm tính chạm phần trăm này của số dư thì app nhắc (%)"
    )
    reservation_hold_minutes: int = Field(
        description="Đặt giữ xe được bao nhiêu phút, quá hạn tự hủy (chỉnh ở màn Cấu hình)"
    )


class StationOut(BaseModel):
    id: str
    campus: CampusCode
    name: str
    lon: float
    lat: float
    radius_m: int
    capacity: int
    available: int = Field(description="Số Xe sẵn sàng đang ở bãi")


class TariffIn(BaseModel):
    """Dòng giá mới (QT-21). Giá âm bị từ chối tại ô; ngày hiệu lực phải ở tương lai."""

    renter_kind: RenterKind
    vehicle_type: VehicleType
    unlock_fee: int = Field(ge=0, description="Phí mở khóa (đồng)")
    per_minute: int = Field(ge=0, description="Đơn giá mỗi phút (đồng)")
    per_km: int = Field(ge=0, description="Đơn giá mỗi km (đồng)")
    effective_from: AwareDatetime


class TariffPatch(BaseModel):
    """Sửa dòng chưa hiệu lực; ô bỏ trống giữ nguyên."""

    unlock_fee: int | None = Field(default=None, ge=0)
    per_minute: int | None = Field(default=None, ge=0)
    per_km: int | None = Field(default=None, ge=0)
    effective_from: AwareDatetime | None = None


class TariffAdminOut(TariffOut):
    id: str
    created_at: datetime
    locked: bool = Field(description="Đã tới ngày hiệu lực: bất biến, không sửa, không xóa")


class SettingOut(BaseModel):
    key: str
    value: int
    default: int = Field(description="Mặc định theo hồ sơ chạy (APP_PROFILE)")
    min: int
    max: int
    unit: str = Field(description="minute, second, point hoặc kmh")


class SettingGroupOut(BaseModel):
    group: str = Field(
        description="otp, reservation, login_lock, offline, driving_score, speed_limit"
    )
    items: list[SettingOut]


class SettingsOut(BaseModel):
    groups: list[SettingGroupOut]


class SettingsIn(BaseModel):
    """Các giá trị cần đổi, theo khóa; khóa không gửi giữ nguyên."""

    values: dict[str, int]


# --- Bãi xe và vùng bên quản trị (story 6.2, FR-29, FR-30, QT-19, QT-20) ---------------------

STATION_RADIUS_M = (5, 100)
STATION_CAPACITY = (1, 100)

Lon = Annotated[float, Field(ge=-180, le=180)]
Lat = Annotated[float, Field(ge=-90, le=90)]
Radius = Annotated[int, Field(ge=STATION_RADIUS_M[0], le=STATION_RADIUS_M[1])]
Capacity = Annotated[int, Field(ge=STATION_CAPACITY[0], le=STATION_CAPACITY[1])]
Name = Annotated[str, Field(min_length=1, max_length=80)]


class StationAdminOut(BaseModel):
    id: str
    campus: CampusCode
    name: str
    lon: float
    lat: float
    radius_m: int
    capacity: int
    docks: int = Field(description="Số Dock sạc của bãi")


class StationIn(BaseModel):
    """Bãi mới: tọa độ phải nằm trong ranh Cơ sở; bán kính 5–100 m, sức chứa 1–100 xe."""

    campus: CampusCode
    name: Name
    lon: Lon
    lat: Lat
    radius_m: Radius
    capacity: Capacity


class StationPatch(BaseModel):
    """Ô bỏ trống giữ nguyên. Cơ sở không đổi được (xóa rồi thêm lại)."""

    name: Name | None = None
    lon: Lon | None = None
    lat: Lat | None = None
    radius_m: Radius | None = None
    capacity: Capacity | None = None


Ring = Annotated[
    list[tuple[Lon, Lat]],
    Field(
        min_length=4,
        max_length=500,
        description="Vòng ngoài [kinh độ, vĩ độ], điểm cuối trùng điểm đầu (khép kín)",
    ),
]


class ZoneOut(BaseModel):
    id: str
    name: str
    kind: ZoneKind
    vehicle_type: VehicleType | None
    area: dict[str, Any] = Field(description="GeoJSON MultiPolygon")
    points: int = Field(description="Tổng số đỉnh")


class ZoneIn(BaseModel):
    """Vùng hoạt động gắn một Loại xe (mỗi Loại xe một vùng); vùng cấm đỗ áp cho mọi Loại xe."""

    name: Name
    kind: ZoneKind
    vehicle_type: VehicleType | None = None
    ring: Ring


class ZonePatch(BaseModel):
    """Đổi tên hoặc vẽ lại; loại vùng và Loại xe giữ nguyên."""

    name: Name | None = None
    ring: Ring | None = None
