"""Dữ liệu danh mục nạp sẵn (story 3.1, 4.1). Mọi số là quyết định ghi trong memlog kiến trúc.

Tên bãi Cơ sở N theo EXPERIENCE.md (Bãi giảng đường, Bãi tòa N1, Bãi quảng trường). Vị trí bãi
đặt theo mét quanh tâm Cơ sở (đông +x, bắc −z, cùng quy ước với web/src/three/geo.ts). Ba bãi của
Cơ sở N và Dock của chúng đo trên mặt bằng flycam qua phép khớp `planToScene` ở
tools/models/src/campus/plan.ts (mô hình campus-n đọc lại các số này qua lệnh export-seed-geo).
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

# Tâm diện tích ranh giới OSM gốc, khớp CAMPUS_CENTERS ở web/src/map/campuses.ts và ORIGIN ở
# web/src/three/geo.ts. Giữ cố định dù ranh giới Cơ sở N đã được bổ sung (osm_data.py):
# đổi tâm là dời gốc của cả cảnh 3D.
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
    # Vị trí từng Dock (mét, so với tâm bãi). Bỏ trống thì xếp ở mép bắc bãi, cách nhau 6 m.
    dock_offsets: tuple[tuple[float, float], ...] = ()
    # Bãi dạng dải: xe đỗ thành một hàng dọc trục (véc-tơ đơn vị x, z) dài `row_len` mét quanh tâm.
    # Bỏ trống thì xe đỗ thành vòng trong bán kính bãi.
    row_axis: tuple[float, float] | None = None
    row_len: float = 0.0

    def __post_init__(self) -> None:
        if self.dock_offsets and len(self.dock_offsets) != self.docks:
            raise ValueError(
                f"{self.name}: {self.docks} Dock nhưng có {len(self.dock_offsets)} vị trí"
            )


# Trục dọc của ba bãi Cơ sở N: song song đại lộ Nguyễn Văn Linh (141,5° trong hệ x đông, z nam).
PLAN_AXIS = (math.cos(math.radians(141.5)), math.sin(math.radians(141.5)))

STATIONS: list[StationSpec] = [
    StationSpec(
        CampusCode.N,
        "Bãi giảng đường",
        4.4,
        29.2,
        30,
        20,
        2,
        {VehicleType.E_SCOOTER: 6, VehicleType.E_BIKE: 4, VehicleType.BIKE: 4},
        ((21.1, -14.1), (-18.5, 17.4)),
        PLAN_AXIS,
        52.0,
    ),
    StationSpec(
        CampusCode.N,
        "Bãi tòa N1",
        -70.6,
        89.8,
        # Bán kính 15 m: hai bãi cạnh quảng trường cách nhau 41,6 m, vòng 25 m sẽ chồng lên nhau.
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 4, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
        ((5.7, -3.2), (2.9, -1.0)),
        PLAN_AXIS,
        14.0,
    ),
    StationSpec(
        CampusCode.N,
        "Bãi quảng trường",
        -83.4,
        50.2,
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 5, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
        ((8.9, -4.8), (6.2, -2.6)),
        PLAN_AXIS,
        20.0,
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
# N-05 là xe chính của trang mở đầu (PRD UJ-2: pin 82%, chừng 24 km), nên phải sẵn sàng
# và hiện trên bản đồ; chiếc pin yếu ở Bãi giảng đường là N-03 (mờ đi ở nhịp tìm xe).
STATUS_OVERRIDES: dict[str, tuple[VehicleStatus, int]] = {
    "N-03": (VehicleStatus.LOW_BATTERY, 14),
    "N-05": (VehicleStatus.AVAILABLE, 82),
    "N-17": (VehicleStatus.LOW_BATTERY, 17),
    "N-23": (VehicleStatus.MAINTENANCE, 100),
}
