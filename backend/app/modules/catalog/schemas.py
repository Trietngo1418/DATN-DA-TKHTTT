"""Schema API của catalog."""

from datetime import datetime

from pydantic import BaseModel, Field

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
