"""Dữ liệu danh mục nạp sẵn (story 3.1, 4.1). Mọi số là quyết định ghi trong memlog kiến trúc.

Tên bãi Cơ sở N theo EXPERIENCE.md (Bãi ký túc xá, Bãi giảng đường, Bãi tòa N1, Bãi quảng
trường). Vị trí bãi đặt theo mét quanh tâm Cơ sở (đông +x, bắc −z, cùng quy ước với
web/src/three/geo.ts). Ba bãi trong khuôn viên chính và Dock của chúng đo trên mặt bằng flycam qua
phép khớp `planToScene` ở tools/models/src/campus/plan.ts (mô hình campus-n đọc lại các số này qua
lệnh export-seed-geo); số đo lại ở story 3.7 sau khi sửa độ lệch 63 m của mặt bằng. Bãi ký túc xá
đo trên ảnh Esri z19 theo trục nhà ký túc xá (tools/models/src/ktx/ktx.ts).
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


# Trục dọc của ba bãi trong khuôn viên chính: song song đại lộ Nguyễn Văn Linh (141,5° trong hệ x
# đông, z nam).
PLAN_AXIS = (math.cos(math.radians(141.5)), math.sin(math.radians(141.5)))
# Hàng xe Bãi ký túc xá chạy theo trục v của nhà ký túc xá (vuông góc mặt nhà, góc nhà 37,4°),
# hướng về phía thềm và Dock sạc: 16 ô rộng 0,78 m (tools/models/src/ktx/ktx.ts, BAY0).
KTX_AXIS = (math.sin(math.radians(37.4)), math.cos(math.radians(37.4)))

# Thứ tự bãi quyết định mã xe (N-01 trở đi, theo Loại xe trong từng bãi) và mã Dock. Story 3.7
# đặt Bãi ký túc xá đầu danh sách rồi Bãi quảng trường, để mã khớp kịch bản trang mở đầu
# (EXPERIENCE.md, "Bộ số trên trang"): N-01..05 scooter điện, N-06..07 xe đạp điện, N-08 xe đạp ở
# Bãi ký túc xá; N-12 xe đạp điện ở Bãi quảng trường. CSDL nạp trước 13/12/2026 chạy
# `seed-catalog --sync` để đánh lại theo thứ tự này.
STATIONS: list[StationSpec] = [
    StationSpec(
        CampusCode.N,
        "Bãi ký túc xá",
        # Trước sảnh trái, dọc mặt trong cánh đông bắc ký túc xá Green Living Hub: ktx(56, 0, 34,1)
        # của bản thử cổng b cộng độ lệch LECH_3_7 (44, −45).
        73.1,
        222.7,
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 5, VehicleType.E_BIKE: 2, VehicleType.BIKE: 1},
        # Hai Dock ở đầu bãi, sát tường chắn thềm (u 56,85 và 55,35; v 27,4 theo trục nhà).
        ((4.74, 4.81), (3.55, 5.72)),
        KTX_AXIS,
        12.48,
    ),
    StationSpec(
        CampusCode.N,
        "Bãi quảng trường",
        -39.37,
        5.16,
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 3, VehicleType.E_BIKE: 3, VehicleType.BIKE: 3},
        ((8.9, -4.8), (6.2, -2.6)),
        PLAN_AXIS,
        20.0,
    ),
    StationSpec(
        CampusCode.N,
        "Bãi giảng đường",
        48.42,
        -15.82,
        30,
        20,
        2,
        {VehicleType.E_SCOOTER: 4, VehicleType.E_BIKE: 3, VehicleType.BIKE: 3},
        ((21.1, -14.1), (-18.5, 17.4)),
        PLAN_AXIS,
        52.0,
    ),
    StationSpec(
        CampusCode.N,
        "Bãi tòa N1",
        -26.62,
        44.81,
        # Bán kính 15 m: hai bãi cạnh quảng trường cách nhau 41,6 m, vòng 25 m sẽ chồng lên nhau.
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 3, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
        ((5.7, -3.2), (2.9, -1.0)),
        PLAN_AXIS,
        14.0,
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

# Vùng hoạt động xe đạp điện và xe đạp phủ các tuyến phố cách Cơ sở và tuyến giữa các Cơ sở tới mốc
# này (mét). Trước 22/12 chỉ là dải 40 m sát tuyến: rẽ sang phố kế bên đã bị báo ra khỏi vùng.
ROUTE_CORRIDOR_M = 700

# Hạt giống cho dữ liệu sinh tất định (mã thiết bị, mã QR, pin): cùng một `STATIONS` thì nạp lại ra
# đúng giá trị cũ. Đổi thứ tự hay số xe từng bãi (như story 3.7) thì dãy ngẫu nhiên lệch: CSDL nạp
# mới ra mã thiết bị, mã QR khác CSDL cũ đã chạy `--sync` (lệnh này giữ mã thiết bị, mã QR đã có).
SEED = 20261128

# Vài Xe ở Cơ sở N có trạng thái hay pin cố định: số của trang mở đầu (EXPERIENCE.md, "Bộ số trên
# trang") và đủ màu cho bản đồ quản trị ngay từ đầu. Khai báo theo mã; bộ nạp kiểm Loại xe khớp
# (xe đạp không có pin nên không thể "pin yếu").
STATUS_OVERRIDES: dict[str, tuple[VehicleStatus, int]] = {
    # Bãi ký túc xá: N-03 pin yếu bị ẩn khỏi app; N-04, N-05 scooter điện, N-07 xe đạp điện của
    # chương 1. N-05 là xe chính của chuyến sáng (PRD UJ-2: pin 82%, còn khoảng 21 km).
    "N-03": (VehicleStatus.LOW_BATTERY, 14),
    "N-04": (VehicleStatus.AVAILABLE, 57),
    "N-05": (VehicleStatus.AVAILABLE, 82),
    "N-07": (VehicleStatus.AVAILABLE, 76),
    # Bãi quảng trường: N-12 xe đạp điện của chuyến chiều sang Cơ sở B (pin 82%, còn khoảng 33 km).
    "N-12": (VehicleStatus.AVAILABLE, 82),
    # Bãi tòa N1: một scooter điện pin yếu, một xe đạp đang bảo trì.
    "N-29": (VehicleStatus.LOW_BATTERY, 17),
    "N-36": (VehicleStatus.MAINTENANCE, 100),
}
