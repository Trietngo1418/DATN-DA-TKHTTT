"""Dữ liệu danh mục nạp sẵn (story 3.1, 4.1). Mọi số là quyết định ghi trong memlog kiến trúc.

Tên bãi Cơ sở N theo EXPERIENCE.md (Bãi giảng đường, Bãi tòa N1, Bãi quảng trường). Vị trí bãi
đặt theo mét quanh tâm Cơ sở (đông +x, bắc −z, cùng quy ước với web/src/three/geo.ts).
Bảng giá theo giá chốt 27/11/2026; nhân viên cao hơn sinh viên 20%.
"""

import math
from dataclasses import dataclass
from datetime import UTC, datetime

from app.core.enums import CampusCode, RenterKind, VehicleStatus, VehicleType

CAMPUS_NAMES: dict[CampusCode, str] = {
    CampusCode.A: "Cơ sở A",
    CampusCode.B: "Cơ sở B",
    CampusCode.N: "Cơ sở N",
}

# Tâm diện tích ranh giới OSM, khớp CAMPUS_CENTERS ở web/src/map/campuses.ts.
CAMPUS_CENTERS: dict[CampusCode, tuple[float, float]] = {
    CampusCode.A: (106.694891, 10.783028),
    CampusCode.B: (106.667963, 10.760939),
    CampusCode.N: (106.640577, 10.706015),
}


def offset(center: tuple[float, float], x: float, z: float) -> tuple[float, float]:
    """Dời một điểm x mét về đông, z mét về nam (−z là bắc) quanh tâm.

    Sai lệch dưới 1 cm ở phạm vi 200 m.
    """
    lon0, lat0 = center
    m_lat = 111_132.92 - 559.82 * math.cos(2 * math.radians(lat0))
    m_lon = 111_412.84 * math.cos(math.radians(lat0))
    return (lon0 + x / m_lon, lat0 - z / m_lat)


@dataclass(frozen=True)
class StationSpec:
    campus: CampusCode
    name: str
    x: float
    z: float
    radius_m: int
    capacity: int
    docks: int
    # Số Xe mỗi Loại đỗ ở bãi lúc nạp.
    fleet: dict[VehicleType, int]


STATIONS: list[StationSpec] = [
    StationSpec(
        CampusCode.N,
        "Bãi giảng đường",
        -70,
        10,
        25,
        20,
        2,
        {VehicleType.E_SCOOTER: 6, VehicleType.E_BIKE: 4, VehicleType.BIKE: 4},
    ),
    StationSpec(
        CampusCode.N,
        "Bãi tòa N1",
        60,
        -55,
        25,
        16,
        2,
        {VehicleType.E_SCOOTER: 4, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
    ),
    StationSpec(
        CampusCode.N,
        "Bãi quảng trường",
        10,
        62,
        25,
        16,
        2,
        {VehicleType.E_SCOOTER: 5, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
    ),
    StationSpec(
        CampusCode.A,
        "Bãi cổng chính A",
        -15,
        10,
        20,
        10,
        1,
        {VehicleType.E_SCOOTER: 3, VehicleType.E_BIKE: 2, VehicleType.BIKE: 2},
    ),
    StationSpec(
        CampusCode.B,
        "Bãi cổng chính B",
        10,
        15,
        20,
        10,
        1,
        {VehicleType.E_SCOOTER: 2, VehicleType.E_BIKE: 2, VehicleType.BIKE: 2},
    ),
]

TARIFF_EFFECTIVE_FROM = datetime(2026, 1, 1, tzinfo=UTC)

# (phí mở khóa, đơn giá/phút, đơn giá/km), đồng.
TARIFFS: dict[RenterKind, dict[VehicleType, tuple[int, int, int]]] = {
    RenterKind.STUDENT: {
        VehicleType.E_SCOOTER: (2000, 500, 1000),
        VehicleType.E_BIKE: (1000, 250, 500),
        VehicleType.BIKE: (500, 100, 200),
    },
    RenterKind.STAFF: {
        VehicleType.E_SCOOTER: (2400, 600, 1200),
        VehicleType.E_BIKE: (1200, 300, 600),
        VehicleType.BIKE: (600, 120, 240),
    },
}

# Hành lang quanh tuyến giữa các Cơ sở cho Vùng hoạt động xe đạp điện và xe đạp (mét).
ROUTE_CORRIDOR_M = 40

# Hạt giống cho dữ liệu sinh tất định (mã thiết bị, mã QR, pin): nạp lại ra đúng giá trị cũ.
SEED = 20261128

# Vài Xe ở Cơ sở N có trạng thái khác để bản đồ quản trị có đủ màu ngay từ đầu.
# Khai báo theo mã; bộ nạp kiểm Loại xe khớp (xe đạp không có pin nên không thể "pin yếu").
STATUS_OVERRIDES: dict[str, tuple[VehicleStatus, int]] = {
    "N-05": (VehicleStatus.LOW_BATTERY, 14),
    "N-17": (VehicleStatus.LOW_BATTERY, 17),
    "N-23": (VehicleStatus.MAINTENANCE, 100),
}
