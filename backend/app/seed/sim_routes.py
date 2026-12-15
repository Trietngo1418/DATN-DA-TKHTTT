"""Tuyến chạy của Xe ảo (story 3.4, AD-30): sinh một lần từ dữ liệu nạp, lưu sẵn ở
`simulator/sim/routes/routes.json`. Trình giả lập không gọi dịch vụ tìm đường và không đọc CSDL.

- Trong Cơ sở N: mọi cặp Bãi xe, đi theo đồ thị điểm mốc đo trên ranh giới (cầu, cổng khu ký túc
  xá), đường ngắn nhất. Mọi điểm nằm trong khuôn viên nên scooter điện đi được.
- Giữa các Cơ sở: tuyến xe đạp OSM (`ROUTE_LINES`) nối hai Bãi xe hai đầu, chỉ cho xe đạp điện và
  xe đạp (Vùng hoạt động của scooter điện là khuôn viên).
- Cơ sở có một bãi (A, B): một vòng ngắn quanh bãi.

Đổi dữ liệu nạp thì chạy lại `uv run python -m app.cli export-sim-routes`.
"""

import heapq
import math
from typing import Any

from app.core.enums import CampusCode, VehicleType
from app.seed import catalog_data as data
from app.seed.catalog import catalog_seed, inside, place_inside
from app.seed.osm_data import ROUTE_LINES

Coord = tuple[float, float]

ALL = [t.value for t in VehicleType]
TWO_WHEEL_PEDAL = [VehicleType.E_BIKE.value, VehicleType.BIKE.value]

# Điểm mốc trong Cơ sở N (kinh độ, vĩ độ), đo trên ranh giới ở osm_data.py (story 3.7):
# hành lang 14 m qua cầu có tâm ở kinh độ 106.640577; cổng khu ký túc xá ở giữa cạnh tây bắc lô.
N_WAYPOINTS: dict[str, Coord] = {
    "cổng ký túc xá": (106.640794, 10.704183),
    "chân cầu nam": (106.640668, 10.704288),
    "đầu cầu nam": (106.640577, 10.704420),
    "đầu cầu bắc": (106.640577, 10.704960),
    "sân trong": (106.640700, 10.705420),
}
N_EDGES: list[tuple[str, str]] = [
    ("Bãi ký túc xá", "cổng ký túc xá"),
    ("cổng ký túc xá", "chân cầu nam"),
    ("chân cầu nam", "đầu cầu nam"),
    ("đầu cầu nam", "đầu cầu bắc"),
    ("đầu cầu bắc", "sân trong"),
    ("sân trong", "Bãi tòa N1"),
    ("sân trong", "Bãi giảng đường"),
    ("Bãi tòa N1", "Bãi quảng trường"),
    ("Bãi quảng trường", "Bãi giảng đường"),
]

# Tuyến giữa các Cơ sở: (tên, bãi đầu, tuyến OSM, đảo chiều tuyến?, bãi cuối).
INTER_CAMPUS: list[tuple[str, str, str, bool, str]] = [
    ("n-quang-truong-b", "Bãi quảng trường", "BN", True, "Bãi cổng chính B"),
    ("b-n-quang-truong", "Bãi cổng chính B", "BN", False, "Bãi quảng trường"),
    ("b-a", "Bãi cổng chính B", "AB", True, "Bãi cổng chính A"),
    ("a-b", "Bãi cổng chính A", "AB", False, "Bãi cổng chính B"),
]

SLUG = {
    "Bãi ký túc xá": "ktx",
    "Bãi quảng trường": "quang-truong",
    "Bãi giảng đường": "giang-duong",
    "Bãi tòa N1": "n1",
    "Bãi cổng chính A": "a",
    "Bãi cổng chính B": "b",
}


def distance_m(a: Coord, b: Coord) -> float:
    """Khoảng cách xấp xỉ phẳng (đủ cho vài km); chỉ dùng để chọn đường và ghi độ dài tuyến."""
    lat0 = math.radians((a[1] + b[1]) / 2)
    dx = (b[0] - a[0]) * 111_412.84 * math.cos(lat0)
    dy = (b[1] - a[1]) * 111_132.92
    return math.hypot(dx, dy)


def length_m(points: list[Coord]) -> float:
    return sum(distance_m(p, q) for p, q in zip(points, points[1:], strict=False))


def _stations() -> dict[str, tuple[CampusCode, Coord]]:
    return {s.name: (s.campus, s.center) for s in catalog_seed().stations}


def shortest(nodes: dict[str, Coord], edges: list[tuple[str, str]], a: str, b: str) -> list[str]:
    adj: dict[str, list[str]] = {n: [] for n in nodes}
    for u, v in edges:
        adj[u].append(v)
        adj[v].append(u)
    best = {a: 0.0}
    prev: dict[str, str] = {}
    heap = [(0.0, a)]
    while heap:
        d, u = heapq.heappop(heap)
        if u == b:
            break
        if d > best.get(u, math.inf):
            continue
        for v in adj[u]:
            nd = d + distance_m(nodes[u], nodes[v])
            if nd < best.get(v, math.inf):
                best[v], prev[v] = nd, u
                heapq.heappush(heap, (nd, v))
    path = [b]
    while path[-1] != a:
        path.append(prev[path[-1]])
    return path[::-1]


def _route(name: str, campus: str, start: str, end: str, types: list[str], pts: list[Coord]):
    return {
        "name": name,
        "campus": campus,
        "from": start,
        "to": end,
        "types": types,
        "length_m": round(length_m(pts)),
        "points": [[round(x, 7), round(y, 7)] for x, y in pts],
    }


def n_graph() -> tuple[dict[str, Coord], list[tuple[str, str]]]:
    """Mạng đường nội bộ Cơ sở N (nút, cạnh); Tuyến gợi ý trong trường cũng đi theo mạng này."""
    at = {n: p for n, (c, p) in _stations().items() if c is CampusCode.N}
    return {**at, **N_WAYPOINTS}, N_EDGES


def sim_routes() -> dict[str, Any]:
    stations = _stations()
    routes: list[dict[str, Any]] = []

    n_stations = [n for n, (c, _) in stations.items() if c is CampusCode.N]
    nodes, _ = n_graph()
    for a in n_stations:
        for b in n_stations:
            if a == b:
                continue
            pts = [nodes[n] for n in shortest(nodes, N_EDGES, a, b)]
            routes.append(_route(f"n-{SLUG[a]}-{SLUG[b]}", "N", a, b, ALL, pts))

    for name, a, line, rev, b in INTER_CAMPUS:
        mid = list(reversed(ROUTE_LINES[line])) if rev else list(ROUTE_LINES[line])
        pts = [stations[a][1], *mid, stations[b][1]]
        routes.append(_route(name, "*", a, b, TWO_WHEEL_PEDAL, pts))

    for spec in data.STATIONS:
        if sum(1 for s in data.STATIONS if s.campus is spec.campus) != 1:
            continue
        # Vòng 12 m quanh tâm bãi, kéo về trong ranh giới nếu khuôn viên hẹp.
        ring = [
            place_inside(spec.campus, (spec.x, spec.z), 12 * math.cos(t), 12 * math.sin(t))
            for t in (0.0, math.pi / 2, math.pi, 3 * math.pi / 2)
        ]
        center = stations[spec.name][1]
        pts = [center, *ring, ring[0], center]
        slug = SLUG[spec.name]
        routes.append(_route(f"{slug}-vong", spec.campus.value, spec.name, spec.name, ALL, pts))

    return {
        "v": 1,
        "note": "Sinh bằng `uv run python -m app.cli export-sim-routes`; đừng sửa tay.",
        "routes": routes,
    }


def campus_points_inside(route: dict[str, Any], step_m: float = 5.0) -> bool:
    """Mọi điểm (lấy mẫu mỗi `step_m` mét) của tuyến trong một Cơ sở nằm trong ranh giới."""
    campus = CampusCode(route["campus"])
    pts = [tuple(p) for p in route["points"]]
    for p, q in zip(pts, pts[1:], strict=False):
        n = max(1, math.ceil(distance_m(p, q) / step_m))
        for i in range(n + 1):
            t = i / n
            if not inside(campus, (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)):
                return False
    return True
