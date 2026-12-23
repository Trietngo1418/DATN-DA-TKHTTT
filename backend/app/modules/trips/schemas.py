"""Schema API của trips."""

import uuid
from datetime import date, datetime

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator

from app.core.enums import (
    CommandStatus,
    PhotoKind,
    PhotoVerdict,
    RenterKind,
    VehicleType,
    ViolationStatus,
)


class ReservationIn(BaseModel):
    vehicle_code: str = Field(min_length=1, max_length=20)


class ReservationOut(BaseModel):
    id: str
    vehicle_code: str
    expires_at: datetime
    seconds_left: int = Field(description="Số giây còn giữ, tính ở server lúc trả")
    station_id: str | None = Field(
        default=None, description="Bãi Xe đang đỗ; chỉ người giữ thấy, trang công khai thì ẩn"
    )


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


class UnlockIn(UnlockCheckIn):
    destination_station_id: uuid.UUID = Field(
        description="Bãi điểm đến; bắt buộc: chọn nơi đến rồi mới mở khóa (FR-11, 23/12)"
    )
    helmet_check_id: uuid.UUID | None = Field(
        default=None, description="Lượt Ảnh đội mũ đạt (bắt buộc với xe đạp điện, FR-48)"
    )


class HelmetCheckOut(BaseModel):
    id: uuid.UUID
    vehicle_code: str
    status: PhotoVerdict = Field(description="pass: mở khóa được; fail, error: mời chụp lại")
    passed: bool
    expires_at: datetime = Field(description="Hạn dùng lượt kiểm cho lệnh mở (5 phút)")


class ReturnPhotoOut(BaseModel):
    attempt: int
    max_attempts: int
    passed: bool = Field(description="Ảnh đạt; AI lỗi cũng tính là đạt")
    can_retry: bool
    proceed: bool = Field(description="Được sang bước khóa xe (đạt hoặc đã hết lượt chụp)")
    reason: str | None = Field(None, description="Một câu AI nêu thứ nhìn thấy trong ảnh")


class ViolationReviewIn(BaseModel):
    confirm: bool = Field(description="true: Xác nhận vi phạm; false: Bỏ cờ")


class ViolationReviewOut(BaseModel):
    trip_id: uuid.UUID
    violation_status: ViolationStatus
    reviewed_by: uuid.UUID | None
    reviewed_at: datetime | None


class ViolationUndoIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    since: AwareDatetime = Field(description="Mốc `reviewed_at` của lần xét vừa làm")


class TripPhotoOut(BaseModel):
    """Ảnh của Chuyến cho nhân viên; kết quả AI chỉ để tham khảo (AD-21)."""

    id: uuid.UUID
    kind: PhotoKind
    url: str | None = Field(description="None khi ảnh đã xóa theo hạn lưu")
    attempt: int
    ai_verdict: PhotoVerdict
    ai_reason: str | None
    created_at: datetime


class RouteEstimateIn(BaseModel):
    vehicle_code: str = Field(min_length=1, max_length=20)
    destination_station_id: uuid.UUID


class DestinationIn(BaseModel):
    station_id: uuid.UUID


class RouteOut(BaseModel):
    line: list[tuple[float, float]] = Field(description="Toạ độ [lon, lat] theo thứ tự đi")
    length_m: int
    duration_s: int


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


class RouteEstimateOut(BaseModel):
    station_id: uuid.UUID
    station_name: str
    route: RouteOut | None = Field(
        description="None khi chưa vẽ được tuyến (dịch vụ tìm đường lỗi); vẫn mở khóa được"
    )
    fare: FareOut | None = Field(description="Cước ước tính theo tuyến; None khi không có tuyến")


class StationSpotOut(BaseModel):
    station_id: uuid.UUID
    station_name: str
    distance_m: int = Field(description="Khoảng cách từ Xe tới Bãi (m), làm tròn")
    inside: bool = Field(description="Xe đang trong Bãi này")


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
    range_m: int | None = Field(
        default=None,
        description="Quãng đường còn đi được (mét) theo mô hình học máy khi đã nạp (FR-45); xe đạp "
        "là null",
    )
    lon: float | None
    lat: float | None
    end_command_id: uuid.UUID | None = Field(description="Lệnh khóa đang chờ, nếu có")
    destination_station_id: uuid.UUID | None
    destination_name: str | None
    route: list[tuple[float, float]] | None = Field(description="Tuyến gợi ý [lon, lat], nếu có")
    off_route: bool
    destination_changed: bool = Field(description="Đã chọn hay đổi điểm đến giữa Chuyến")
    out_of_zone: bool = Field(
        description="Xe đang ngoài Vùng hoạt động của Loại xe: app nhắc người thuê quay lại, cùng "
        "lúc web quản trị có Cảnh báo"
    )
    estimated_fare: int | None = Field(
        default=None,
        description="Cước app báo trước lúc mở khóa; null khi không có tuyến hay đã đổi điểm đến",
    )
    station: StationSpotOut | None = Field(
        default=None,
        description="Bãi gần Xe nhất theo vị trí mới nhất; app xem `inside` trước khi mở màn chụp "
        "Ảnh trả xe, server vẫn kiểm lại khi kết thúc",
    )


class TripOut(BaseModel):
    id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    ended_at: datetime | None
    actual_m: int
    fare: FareOut | None
    end_station_name: str | None
    estimated_fare: int | None = Field(
        default=None,
        description="Cước app báo trước lúc mở khóa; null khi không có tuyến hay đã đổi điểm đến",
    )
    billed_by_route: bool = Field(
        description="Km tính cước theo đường app vẽ (true) hay theo thực tế (false)"
    )
    off_route: bool
    rating: int | None
    comment: str | None
    driving_score: int | None = Field(
        default=None, description="Điểm lái (0–100), có khi Chuyến đã đóng; chi tiết ở `/driving`"
    )


class TripTrackOut(BaseModel):
    line: list[tuple[float, float]] = Field(
        description="Toạ độ [lon, lat] từ bản tin của Xe trong Chuyến, theo thứ tự nhận"
    )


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
    renter_name: str | None
    renter_kind: RenterKind | None
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    ended_at: datetime | None = Field(description="Trống khi Chuyến đang chạy")
    actual_m: int
    rating: int | None
    failed_photos: int = Field(description="Số Ảnh trả xe AI chấm chưa đạt")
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


class StaffTripCountsOut(BaseModel):
    total: int = Field(description="Mọi Chuyến khớp bộ lọc, không kể bộ lọc Cờ vi phạm")
    pending: int
    confirmed: int
    dismissed: int
    days: dict[date, int] = Field(
        description="Số Chuyến bắt đầu mỗi ngày (giờ Việt Nam), theo cả bộ lọc Cờ vi phạm"
    )


# --- Chi tiết Chuyến bên quản trị (story 5.9 phần 5.10, FR-53, FR-15; AD-16) ----------------
# `TripDetailStaff` không có trường Cước, tiền hoàn (bỏ hẳn, không null); `TripDetailAdmin` có.


class StaffTripDetail(BaseModel):
    id: uuid.UUID
    is_seed: bool
    renter_id: uuid.UUID
    renter_email: str
    renter_name: str | None
    renter_kind: RenterKind | None
    renter_violations: int = Field(
        description="Số vi phạm đã xác nhận của Người thuê ở các Chuyến khác"
    )
    vehicle_id: uuid.UUID
    vehicle_code: str
    vehicle_type: VehicleType
    started_at: datetime
    ended_at: datetime | None = Field(description="Trống khi Chuyến đang chạy")
    actual_m: int = Field(description="Quãng đường thực tế (mét)")
    billed_m: int | None = Field(description="Quãng đường tính cước (mét)")
    billed_minutes: int | None
    billed_by_route: bool
    off_route: bool
    destination_station: str | None = Field(description="Bãi điểm đến đã chọn")
    end_station: str | None = Field(description="Bãi trả xe; trống khi trả ngoài bãi")
    rating: int | None
    comment: str | None
    violation_status: ViolationStatus
    reviewed_at: datetime | None
    driving_score: int | None = Field(description="Điểm lái (story 10.6); trống tới khi có")
    track: list[list[float]] = Field(
        description="Lộ trình [kinh độ, vĩ độ] theo thứ tự bản tin; trống khi chưa có bản tin"
    )


class TripFareOut(BaseModel):
    unlock_fee: int
    minutes: int
    minute_fee: int
    billed_m: int
    distance_fee: int
    total: int


class AdminTripDetail(StaffTripDetail):
    fare: int | None = Field(description="Cước (đồng); trống khi Chuyến chưa kết thúc")
    fare_breakdown: TripFareOut | None
    charged: int = Field(description="Tổng giao dịch trừ cước của Chuyến trong Ví")
    refunded: int = Field(description="Tổng đã hoàn cho Chuyến (khiếu nại, hoàn thủ công)")
