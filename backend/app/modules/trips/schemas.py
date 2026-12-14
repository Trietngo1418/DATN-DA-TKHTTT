"""Schema API của trips."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.core.enums import CommandStatus, RenterKind, VehicleType, ViolationStatus


class ReservationIn(BaseModel):
    vehicle_code: str = Field(min_length=1, max_length=20)


class ReservationOut(BaseModel):
    id: str
    vehicle_code: str
    expires_at: datetime
    seconds_left: int = Field(description="Số giây còn giữ, tính ở server lúc trả")


class UnlockCheckIn(BaseModel):
    """Mã xe (nhập tay) hoặc `qr_token` (quét QR), đúng một trong hai."""

    vehicle_code: str | None = Field(default=None, max_length=20)
    qr_token: str | None = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _one_of(self) -> "UnlockCheckIn":
        if (self.vehicle_code is None) == (self.qr_token is None):
            raise ValueError("cần đúng một trong vehicle_code, qr_token")
        return self


class UnlockCheckOut(BaseModel):
    vehicle_code: str
    vehicle_type: VehicleType
    helmet_required: bool = Field(description="Xe đạp điện cần Ảnh đội mũ trước khi mở khóa")


class CommandStateOut(BaseModel):
    """Lệnh mở hoặc khóa của Chuyến. App chờ sự kiện SSE; mất SSE thì hỏi lại mỗi giây."""

    command_id: uuid.UUID
    vehicle_code: str
    status: CommandStatus
    deadline_at: datetime = Field(description="Quá mốc này lệnh thành thất bại (30 giây)")
    trip_id: uuid.UUID | None = Field(
        description="Chuyến tạo từ lệnh mở (khi đã xác nhận) hoặc Chuyến lệnh khóa đóng"
    )


class FareOut(BaseModel):
    """Cước kèm các khoản thành phần (AD-13); `total` = mở khóa + phút + km."""

    unlock_fee: int
    minutes: int
    minute_fee: int
    billed_m: int
    distance_fee: int
    total: int


class CurrentTripOut(BaseModel):
    id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    seconds: int
    actual_m: int
    fare: FareOut = Field(description="Cước tạm tính bằng cùng hàm với cước chốt")
    balance: int
    fare_warned: bool = Field(description="Đã nhắc Cước tạm tính chạm 80% số dư")
    return_requested: bool
    battery_pct: int | None
    lon: float | None
    lat: float | None
    end_command_id: uuid.UUID | None = Field(description="Lệnh khóa đang chờ, nếu có")


class TripOut(BaseModel):
    id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    ended_at: datetime | None
    actual_m: int
    fare: FareOut | None
    end_station_name: str | None
    rating: int | None
    comment: str | None


class TripPage(BaseModel):
    items: list[TripOut]
    total: int
    page: int
    page_size: int


class RatingIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(default=None, max_length=500)


# --- Chuyến bên quản trị (story 5.9, 5.11; AD-16) ---------------------------------------------
# Nhân viên vận hành không thấy Cước: router chọn schema `Staff*` (không có trường `fare`) hay
# `Admin*` theo `user.has(Perm.TRIPS_FARE)`, không gán null.


class StaffTripRow(BaseModel):
    id: uuid.UUID
    renter_id: uuid.UUID
    renter_email: str
    renter_kind: RenterKind | None
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    ended_at: datetime | None = Field(description="Trống khi Chuyến đang chạy")
    actual_m: int
    rating: int | None
    violation_status: ViolationStatus
    is_seed: bool


class AdminTripRow(StaffTripRow):
    fare: int | None = Field(description="Cước (đồng); trống khi Chuyến chưa kết thúc")


class StaffTripPage(BaseModel):
    items: list[StaffTripRow]
    total: int
    page: int
    page_size: int


class AdminTripPage(BaseModel):
    items: list[AdminTripRow]
    total: int
    page: int
    page_size: int
