"""Schema API của catalog."""

from datetime import datetime

from pydantic import AwareDatetime, BaseModel, Field

from app.core.enums import CampusCode, RenterKind, VehicleType


class TariffOut(BaseModel):
    renter_kind: RenterKind
    vehicle_type: VehicleType
    unlock_fee: int = Field(description="Phí mở khóa (đồng)")
    per_minute: int = Field(description="Đơn giá mỗi phút (đồng)")
    per_km: int = Field(description="Đơn giá mỗi km (đồng)")
    effective_from: datetime


class TariffListOut(BaseModel):
    items: list[TariffOut]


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
