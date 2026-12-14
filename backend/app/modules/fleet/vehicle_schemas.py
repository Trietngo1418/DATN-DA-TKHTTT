"""Schema API danh sách, chi tiết, thêm, sửa, xóa Xe bên quản trị (story 5.8, FR-23, FR-28).

Không schema nào trả bản băm khóa. Khóa bí mật chỉ có trong phản hồi thêm Xe thật, đúng một lần.
"""

import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, Field

from app.core.enums import CampusCode, LockState, VehicleStatus, VehicleType


def _upper(v: object) -> object:
    return v.strip().upper() if isinstance(v, str) else v


# Mã in trên thân xe: chữ in hoa, số, gạch nối giữa các cụm ("N-05", "B-12").
VehicleCode = Annotated[
    str,
    BeforeValidator(_upper),
    Field(min_length=2, max_length=12, pattern=r"^[A-Z0-9]+(-[A-Z0-9]+)*$", examples=["N-21"]),
]

VEHICLE_PAGE_SIZE = 20
VEHICLE_PAGE_MAX = 50


class VehicleRowOut(BaseModel):
    id: uuid.UUID
    code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    status: VehicleStatus
    battery_pct: int = Field(description="Xe đạp luôn 100, giao diện không hiện pin")
    campus: CampusCode
    station_id: uuid.UUID | None
    station_name: str | None
    is_simulated: bool
    last_seen_at: datetime | None


class VehiclePage(BaseModel):
    items: list[VehicleRowOut]
    total: int
    page: int
    page_size: int


class TelemetryOut(BaseModel):
    """Bản tin gần nhất của Xe."""

    device_ts: datetime
    received_at: datetime
    lon: float
    lat: float
    speed_kmh: float
    lock_state: LockState
    battery_pct: int | None
    tilt_deg: float


class VehicleDetailOut(VehicleRowOut):
    device_code: str = Field(examples=["dev-a1b2c3d4e5f6"])
    qr_url: str = Field(description="Đường dẫn in trên nhãn QR: PUBLIC_BASE_URL/app/x/<qr_token>")
    added_at: datetime
    lock_state: LockState | None
    in_maintenance: bool
    in_trip: bool = Field(description="Xe đang có Chuyến: sửa, xóa bị chặn")
    telemetry: TelemetryOut | None


class VehicleCreatedOut(VehicleDetailOut):
    device_secret: str | None = Field(
        description="Khóa bí mật thiết bị, chỉ trả cho Xe thật, đúng một lần. Xe giả lập là null "
        "(Trình giả lập tự suy ra khóa từ SIM_PROVISION_KEY)."
    )


class VehicleIn(BaseModel):
    code: VehicleCode
    vehicle_type: VehicleType
    station_id: uuid.UUID
    is_simulated: bool = False


class VehiclePatch(BaseModel):
    code: VehicleCode | None = None
    vehicle_type: VehicleType | None = None
    station_id: uuid.UUID | None = None
