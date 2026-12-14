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


class ComplaintCategory(StrEnum):
    GPS_ROUTE = "gps_route"
    WRONG_TIME = "wrong_time"
    BROKEN_MID_TRIP = "broken_mid_trip"
    CANNOT_END = "cannot_end"
    DOUBLE_CHARGE = "double_charge"
    OTHER = "other"
    UNCLASSIFIED = "unclassified"


class AlertKind(StrEnum):
    LOW_BATTERY = "low_battery"
    OFFLINE = "offline"
    MOVING_WITHOUT_TRIP = "moving_without_trip"
    OUT_OF_ZONE = "out_of_zone"
    FALL = "fall"
    ODD_ROUTE = "odd_route"
    ODD_BATTERY_DRAIN = "odd_battery_drain"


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


class DrivingEventKind(StrEnum):
    HARD_BRAKE = "hard_brake"
    HARD_ACCEL = "hard_accel"
    FALL = "fall"
    OVERSPEED = "overspeed"


class LockState(StrEnum):
    """Trạng thái khóa Xe báo trong bản tin (`lock`), theo `docs/api/device-contract.md`."""

    LOCKED = "locked"
    UNLOCKED = "unlocked"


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
