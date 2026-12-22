"""Bộ mã dùng chung (AD-33), khai báo một chỗ duy nhất.

CSDL lưu đúng giá trị này (cột `text` + `CHECK`, sinh bằng `check_sql`), OpenAPI xuất các enum,
frontend ánh xạ sang chữ tiếng Việt. Thêm giá trị mới là việc sửa spine (AD-33), không phải
việc của từng story.
"""

from enum import StrEnum


class CampusCode(StrEnum):
    A = "A"
    B = "B"
    N = "N"


class VehicleType(StrEnum):
    E_SCOOTER = "e_scooter"
    E_BIKE = "e_bike"
    BIKE = "bike"


class VehicleStatus(StrEnum):
    AVAILABLE = "available"
    RESERVED = "reserved"
    IN_TRIP = "in_trip"
    LOW_BATTERY = "low_battery"
    MAINTENANCE = "maintenance"
    OFFLINE = "offline"


class RenterKind(StrEnum):
    STUDENT = "student"
    STAFF = "staff"


class UserRole(StrEnum):
    """Vai trò của một tài khoản (PRD §2.4). Khách (chưa có token) không có giá trị ở đây."""

    RENTER = "renter"
    OPERATOR = "operator"
    ADMIN = "admin"


class AccountStatus(StrEnum):
    """Trạng thái tài khoản (D1): chờ kích hoạt, hoạt động, vô hiệu."""

    PENDING = "pending"
    ACTIVE = "active"
    DISABLED = "disabled"


class ZoneKind(StrEnum):
    OPERATING = "operating"
    NO_PARKING = "no_parking"


class DamageCategory(StrEnum):
    TIRE = "tire"
    BRAKE = "brake"
    HANDLEBAR = "handlebar"
    CHAIN_PEDAL = "chain_pedal"
    BROKEN = "broken"
    OTHER = "other"


class DamageSeverity(StrEnum):
    MINOR = "minor"
    MAJOR = "major"


class DamageStatus(StrEnum):
    """Trạng thái phiếu Báo hỏng (D8, FR-26): mới, đang xử lý, đã xong."""

    NEW = "new"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"


class MaintenanceAction(StrEnum):
    """Nút bảo trì trong panel xe (FR-25, UC29): vào hoặc ra bảo trì."""

    ENTER = "enter"
    EXIT = "exit"


class MaintenanceBlock(StrEnum):
    """Lý do nút bảo trì bị chặn: vào khi Xe có Chuyến, ra khi còn Báo hỏng nặng chưa xong."""

    VEHICLE_IN_TRIP = "VEHICLE_IN_TRIP"
    MAJOR_DAMAGE_OPEN = "MAJOR_DAMAGE_OPEN"


class ComplaintCategory(StrEnum):
    GPS_ROUTE = "gps_route"
    WRONG_TIME = "wrong_time"
    BROKEN_MID_TRIP = "broken_mid_trip"
    CANNOT_END = "cannot_end"
    DOUBLE_CHARGE = "double_charge"
    OTHER = "other"
    UNCLASSIFIED = "unclassified"


class ComplaintStatus(StrEnum):
    """Trạng thái khiếu nại (D12): chờ xử lý, đã chấp nhận, đã từ chối."""

    PENDING = "pending"
    ACCEPTED = "accepted"
    REJECTED = "rejected"


class AlertKind(StrEnum):
    LOW_BATTERY = "low_battery"
    OFFLINE = "offline"
    MOVING_WITHOUT_TRIP = "moving_without_trip"
    OUT_OF_ZONE = "out_of_zone"
    LONG_TRIP = "long_trip"
    FALL = "fall"
    ODD_ROUTE = "odd_route"
    ODD_BATTERY_DRAIN = "odd_battery_drain"


class AlertStatus(StrEnum):
    """Trạng thái Cảnh báo (D14, FR-27): mới → đang xử lý → đã xử lý."""

    NEW = "new"
    IN_PROGRESS = "in_progress"
    RESOLVED = "resolved"


class AlertSource(StrEnum):
    """Nguồn Cảnh báo (D14, AD-10): luật ngưỡng (FR-27, FR-30) hay học máy (FR-44)."""

    THRESHOLD = "threshold"
    ML = "ml"


class AlertSeverity(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class UnlockRefusal(StrEnum):
    BALANCE_LOW = "BALANCE_LOW"
    HAS_DEBT = "HAS_DEBT"
    BATTERY_LOW = "BATTERY_LOW"
    MAJOR_DAMAGE_OPEN = "MAJOR_DAMAGE_OPEN"
    HAS_ACTIVE_TRIP = "HAS_ACTIVE_TRIP"
    ACCOUNT_LOCKED = "ACCOUNT_LOCKED"


class NotificationKind(StrEnum):
    TRIP_ENDED = "trip_ended"
    BALANCE_LOW = "balance_low"
    DAMAGE_RESOLVED = "damage_resolved"
    FARE_80 = "fare_80"
    COMPLAINT_RESULT = "complaint_result"
    RETURN_REQUESTED = "return_requested"


class ViolationStatus(StrEnum):
    """Cờ vi phạm của Chuyến (FR-47): xét từ Ảnh trả xe và Ảnh đội mũ."""

    NONE = "none"
    PENDING = "pending"
    CONFIRMED = "confirmed"
    DISMISSED = "dismissed"


class PhotoKind(StrEnum):
    """Ảnh của Chuyến (D6, AD-24): Ảnh đội mũ trước mở khóa, Ảnh trả xe trước khi khóa."""

    HELMET = "helmet"
    RETURN = "return"


class PhotoVerdict(StrEnum):
    """Kết quả AI chấm ảnh. `error`: AI lỗi hoặc quá hạn (FR-47, FR-48)."""

    PASS = "pass"
    FAIL = "fail"
    ERROR = "error"


class DrivingEventKind(StrEnum):
    HARD_BRAKE = "hard_brake"
    HARD_ACCEL = "hard_accel"
    FALL = "fall"
    OVERSPEED = "overspeed"


class DrivingEventSource(StrEnum):
    """Nguồn Sự kiện lái: thiết bị tự phát hiện, hoặc server tính (quá tốc độ)."""

    DEVICE = "device"
    SERVER = "server"


class WalletTxnKind(StrEnum):
    """Loại Giao dịch ví (D7). `trip_charge` trừ; các loại còn lại cộng và trả Nợ cước trước."""

    TOPUP = "topup"
    TRIP_CHARGE = "trip_charge"
    REFUND = "refund"
    MANUAL_TOPUP = "manual_topup"
    MANUAL_REFUND = "manual_refund"


class ReservationStatus(StrEnum):
    """Đặt giữ (D11): đang giữ, đã dùng để mở khóa, hết hạn, đã hủy."""

    ACTIVE = "active"
    USED = "used"
    EXPIRED = "expired"
    CANCELLED = "cancelled"


class PaymentOrderStatus(StrEnum):
    """Đơn nạp VNPay (D7): chờ, đã thanh toán, thất bại hoặc hủy."""

    PENDING = "pending"
    PAID = "paid"
    FAILED = "failed"


class LockState(StrEnum):
    """Trạng thái khóa Xe báo trong bản tin (`lock`), theo `docs/api/device-contract.md`."""

    LOCKED = "locked"
    UNLOCKED = "unlocked"


def shared_enums() -> list[type[StrEnum]]:
    """Mọi bộ mã khai trong tệp này, theo thứ tự khai báo."""
    return [
        obj
        for obj in globals().values()
        if isinstance(obj, type)
        and issubclass(obj, StrEnum)
        and obj is not StrEnum
        and obj.__module__ == __name__
    ]


def enum_schemas() -> dict[str, dict[str, object]]:
    """Schema OpenAPI của mọi bộ mã, kể cả bộ chưa endpoint nào dùng (AD-33)."""
    return {
        e.__name__: {"type": "string", "enum": [m.value for m in e], "title": e.__name__}
        for e in shared_enums()
    }


class CommandKind(StrEnum):
    """Lệnh xe (D13, AD-8): khóa, mở, còi."""

    LOCK = "lock"
    UNLOCK = "unlock"
    BEEP = "beep"


class CommandPurpose(StrEnum):
    """Mục đích Lệnh xe (AD-8): mở chuyến, đóng chuyến, từ xa (nhân viên), bù trừ (server)."""

    TRIP_START = "trip_start"
    TRIP_END = "trip_end"
    REMOTE = "remote"
    COMPENSATE = "compensate"


class CommandStatus(StrEnum):
    PENDING = "pending"
    SUCCEEDED = "succeeded"
    FAILED = "failed"


def check_sql(column: str, enum: type[StrEnum], *, nullable: bool = False) -> str:
    """Biểu thức CHECK cho cột text chỉ nhận giá trị của enum."""
    values = ", ".join(f"'{v.value}'" for v in enum)
    expr = f"{column} IN ({values})"
    return f"{column} IS NULL OR {expr}" if nullable else expr
