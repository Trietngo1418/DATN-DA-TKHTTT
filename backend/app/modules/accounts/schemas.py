"""Schema API của accounts. Không bao giờ có `password_hash`, mã OTP hay mã link."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.core.enums import AccountStatus, DrivingEventKind, RenterKind, UserRole
from app.core.permissions import Perm
from app.core.security import Password


class PermissionsOut(BaseModel):
    """Tập quyền của người gọi để frontend ẩn menu (AD-16)."""

    user_id: uuid.UUID = Field(description="Id người gọi: biết việc nào do chính mình nhận")
    role: UserRole
    permissions: list[Perm] = Field(examples=[["account.self", "fleet.view"]])


class ProfileOut(BaseModel):
    """Hồ sơ của người gọi. Email, vai trò, loại Người thuê chỉ xem."""

    id: uuid.UUID
    email: str = Field(examples=["lananh.nguyen@st.ueh.edu.vn"])
    role: UserRole
    renter_kind: RenterKind | None = Field(description="Chỉ Người thuê có; nhân viên là null")
    full_name: str | None
    phone: str | None


class SessionOut(BaseModel):
    """Phiên đăng nhập. Token cũng nằm trong cookie httpOnly; trường này để dùng làm Bearer."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_at: datetime
    user: ProfileOut


class RegisterIn(BaseModel):
    email: str = Field(max_length=254, examples=["lananh.nguyen@st.ueh.edu.vn"])
    password: Password
    accept_terms: bool = Field(description="Đã tích đồng ý điều khoản (NFR-05)")
    allow_location: bool = Field(description="Trình duyệt đã cho phép dùng vị trí (NFR-05)")


class OtpSentOut(BaseModel):
    email: str
    renter_kind: RenterKind
    otp_ttl_minutes: int = Field(description="Mã hết hạn sau số phút này")
    email_sent: bool = Field(description="False khi máy chủ thư lỗi; bấm gửi lại mã")


class VerifyOtpIn(BaseModel):
    email: str = Field(max_length=254)
    code: str = Field(max_length=16, examples=["482913"])


class EmailIn(BaseModel):
    email: str = Field(max_length=254)


class LoginIn(BaseModel):
    email: str = Field(max_length=254, examples=["lananh.nguyen@st.ueh.edu.vn"])
    # Không áp luật độ dài ở đây: mật khẩu cũ sai miền vẫn chỉ là "sai mật khẩu".
    password: str = Field(max_length=256)


class OkOut(BaseModel):
    ok: bool


class ResetSentOut(BaseModel):
    email: str
    ttl_minutes: int = Field(description="Link hết hạn sau số phút này")
    email_sent: bool


class TokenIn(BaseModel):
    token: str = Field(max_length=128)


class ResetPasswordIn(BaseModel):
    token: str = Field(max_length=128)
    password: Password


class ResetCheckOut(BaseModel):
    email: str


class ProfileIn(BaseModel):
    """Sửa hồ sơ Người thuê: gửi cả hai trường; rỗng hoặc null là xóa."""

    full_name: str | None = Field(default=None, max_length=200, examples=["Nguyễn Lan Anh"])
    phone: str | None = Field(
        default=None,
        max_length=32,
        description="10 số, bắt đầu bằng 0; nhận cả +84 và dấu cách",
        examples=["0901234567"],
    )


class ChangePasswordIn(BaseModel):
    current_password: str = Field(max_length=256)
    new_password: Password


# --- Nhân viên tra cứu Người thuê (story 5.11) -------------------------------------------------


class RidingWorstOut(BaseModel):
    kind: DrivingEventKind
    count: int = Field(description="Số lần thật trong 30 ngày qua")
    usual: float = Field(description="Số lần thường gặp ở những Chuyến như vậy (mô hình)")


class RenterRowOut(BaseModel):
    """Một Người thuê trong danh sách (QT-13), kèm số Chuyến và số vi phạm đã xác nhận."""

    id: uuid.UUID
    email: str
    full_name: str | None
    phone: str | None
    renter_kind: RenterKind
    status: AccountStatus
    account_locked: bool
    created_at: datetime
    trips_30d: int = Field(description="Số Chuyến bắt đầu trong 30 ngày qua")
    trips_total: int = Field(description="Mọi Chuyến, kể cả Chuyến đang chạy")
    last_trip_at: datetime | None = Field(description="Lúc bắt đầu Chuyến gần nhất")
    violations_30d: int = Field(description="Số vi phạm đã xác nhận trong 30 ngày qua")
    last_violation_at: datetime | None = Field(description="Vi phạm gần nhất, không kể 30 ngày")
    last_violation_station: str | None = Field(description="Bãi trả xe của vi phạm gần nhất")
    riding: RidingWorstOut | None = Field(
        default=None, description="Loại vượt mức thường nhiều nhất; chỉ có khi lọc `group=rough`"
    )


class RenterPage(BaseModel):
    items: list[RenterRowOut]
    total: int
    page: int
    page_size: int


class RenterCountsOut(BaseModel):
    total: int = Field(description="Mọi Người thuê")
    repeat: int = Field(description="Từ 2 vi phạm trong 30 ngày qua, chưa bị khóa")
    locked: int = Field(description="Đang bị khóa tài khoản")
    rough: int = Field(description="Lái mạnh tay hơn hẳn mức thường 30 ngày qua, chưa bị khóa")


class RenterTripOut(BaseModel):
    id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None = Field(description="Trống khi Chuyến đang chạy")
    vehicle_code: str
    end_station: str | None = Field(description="Bãi trả xe; trống khi trả ngoài bãi")
    actual_m: int


class AdminRenterTripOut(RenterTripOut):
    fare: int | None = Field(description="Cước (đồng); trống khi Chuyến chưa kết thúc")


class RenterDetailOut(RenterRowOut):
    """Hồ sơ người thuê (QT-14). Lịch sử Chuyến đầy đủ lấy ở `GET /staff/trips?renter_id=`."""

    activated_at: datetime | None
    consented_at: datetime | None
    confirmed_violations: int = Field(description="Số Chuyến có Cờ vi phạm đã xác nhận")
    violations: list[RenterTripOut] = Field(description="Các Chuyến đó, mới trước")
    recent_trips: list[RenterTripOut] = Field(description="Vài Chuyến gần nhất, mới trước")


class AdminRenterDetailOut(RenterDetailOut):
    """Bản của Quản trị viên: Chuyến gần nhất có thêm `fare`."""

    recent_trips: list[AdminRenterTripOut] = Field(description="Vài Chuyến gần nhất, mới trước")
