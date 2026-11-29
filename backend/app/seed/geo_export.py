"""Xuất vị trí nạp sẵn của một Cơ sở (ranh giới, Bãi xe, Dock sạc) ra JSON cho đường ống mô hình 3D.

Không cần CSDL: đọc thẳng `catalog_seed()`, tức đúng những số sẽ được ghi vào CSDL khi nạp.
Mô hình `campus-n` (tools/models) đặt bãi và Dock theo tệp này bằng `geoToScene`, nên bản đồ,
CSDL và cảnh 3D luôn cùng một vị trí.
"""

from typing import Any

from app.core.enums import CampusCode
from app.seed import catalog_data as data
from app.seed.catalog import catalog_seed


def seed_geo(campus: CampusCode) -> dict[str, Any]:
    seed = catalog_seed()
    specs = {s.name: s for s in data.STATIONS if s.campus is campus}
    stations = []
    for st in seed.stations:
        if st.campus is not campus:
            continue
        spec = specs[st.name]
        stations.append(
            {
                "name": st.name,
                "center": list(st.center),
                "radius_m": st.radius_m,
                "capacity": st.capacity,
                "docks": [list(d) for d in st.docks],
                "row_axis": list(spec.row_axis) if spec.row_axis else None,
                "row_len": spec.row_len,
            }
        )
    return {
        "campus": campus.value,
        "name": seed.campus_names[campus],
        "center": list(seed.campus_centers[campus]),
        "boundary": [list(p) for p in seed.campus_boundaries[campus]],
        "stations": stations,
        "note": "Sinh bằng `uv run python -m app.cli export-seed-geo`; đừng sửa tay.",
    }
