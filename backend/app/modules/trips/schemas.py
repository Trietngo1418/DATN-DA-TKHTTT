"""Schema API của trips."""

from datetime import datetime

from pydantic import BaseModel, Field, model_validator

from app.core.enums import VehicleType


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
