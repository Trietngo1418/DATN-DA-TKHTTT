"""Schema API của fleet. Không bao giờ có mã thiết bị, mã QR hay bản băm khóa."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import (
    CommandKind,
    CommandPurpose,
    CommandStatus,
    DamageCategory,
    VehicleStatus,
    VehicleType,
)
from app.modules.fleet.repo import VehicleRow

# Tầm xa khi đầy pin (mét); xe đạp không có pin.
# Là thông số vận hành của fleet, không phải dữ liệu nạp.
FULL_RANGE_M: dict[str, int | None] = {
    VehicleType.E_SCOOTER.value: 25_000,
    VehicleType.E_BIKE.value: 40_000,
    VehicleType.BIKE.value: None,
}


def range_m(vehicle_type: str, battery_pct: int, code: str | None = None) -> int | None:
    """Quãng đường còn đi được ước tính (mét); xe đạp không có pin nên trả None.

    Có mô hình học máy đã nạp (story 11.3, FR-45) thì lấy theo mô hình; chưa có thì ước lượng tạm.
    """
    if code is not None:
        from app.ml import live

        predicted = live.predicted_range_m(code, vehicle_type, battery_pct)
        if predicted is not None:
            return predicted
    full = FULL_RANGE_M[vehicle_type]
    return None if full is None else full * battery_pct // 100


class PublicVehicleOut(BaseModel):
    code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    status: VehicleStatus
    battery_pct: int
    range_m: int | None = Field(
        description="Quãng đường còn đi được ước tính (mét); xe đạp là null"
    )
    lon: float | None = Field(
        description="Chỉ có khi Xe sẵn sàng (không lộ vị trí người đang thuê)"
    )
    lat: float | None
    station_id: str | None
    station_name: str | None
    damage_notes: list[DamageCategory] = Field(
        default_factory=list,
        description="Loại lỗi của Báo hỏng nhẹ chưa xong: Xe vẫn thuê được, thẻ xe hiện ghi chú",
    )
    damage_major: bool = Field(
        default=False,
        description="Còn Báo hỏng nặng chưa xong: Xe chưa cho thuê, thẻ xe nêu lý do",
    )


def public_vehicle_out(
    v: VehicleRow,
    station_names: dict[str, str],
    notes: dict[str, list[str]] | None = None,
    blocked: set[str] | None = None,
) -> PublicVehicleOut:
    """Khách chỉ thấy vị trí và bãi của Xe đang sẵn sàng. Xe đang chạy, đã đặt giữ, mất kết nối…
    không trả tọa độ, để không ai theo dấu được người đang thuê qua mã xe (mã đánh số liên tiếp)."""
    shown = v.status == VehicleStatus.AVAILABLE.value
    sid = str(v.station_id) if shown and v.station_id else None
    return PublicVehicleOut(
        code=v.code,
        vehicle_type=v.vehicle_type,
        status=v.status,
        battery_pct=v.battery_pct,
        range_m=range_m(v.vehicle_type, v.battery_pct, v.code),
        lon=v.lon if shown else None,
        lat=v.lat if shown else None,
        station_id=sid,
        station_name=station_names.get(sid) if sid else None,
        damage_notes=[DamageCategory(k) for k in (notes or {}).get(v.code, [])],
        damage_major=v.code in (blocked or set()),
    )


class CommandIn(BaseModel):
    kind: CommandKind = Field(description="lock (khóa), unlock (mở) hoặc beep (còi)")


class CommandOut(BaseModel):
    """Lệnh xe (AD-8). Giao diện chờ `fleet.command_succeeded`/`failed` qua SSE, mất SSE thì hỏi
    lại `GET /staff/commands/{id}` mỗi giây; không tự đếm 30 giây."""

    id: uuid.UUID
    vehicle_id: uuid.UUID
    vehicle_code: str = Field(examples=["N-05"])
    kind: CommandKind
    purpose: CommandPurpose
    status: CommandStatus
    sent_at: datetime
    deadline_at: datetime = Field(description="Hạn trả lời, sent_at + 30 giây")
    acked_at: datetime | None
    late_ack_at: datetime | None = Field(description="Xe trả lời sau khi lệnh đã thất bại")
