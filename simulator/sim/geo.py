"""Phép hình học phẳng gần đúng quanh một điểm (sai số không đáng kể trong vài km)."""

import math

M_PER_DEG_LAT = 111_132.92
M_PER_DEG_LON_EQ = 111_412.84

Coord = tuple[float, float]  # (kinh độ, vĩ độ)


def _m_per_deg_lon(lat: float) -> float:
    return M_PER_DEG_LON_EQ * math.cos(math.radians(lat))


def distance_m(a: Coord, b: Coord) -> float:
    lat0 = (a[1] + b[1]) / 2
    return math.hypot((b[0] - a[0]) * _m_per_deg_lon(lat0), (b[1] - a[1]) * M_PER_DEG_LAT)


def bearing_deg(a: Coord, b: Coord) -> float:
    """Hướng từ a tới b, độ theo chiều kim đồng hồ từ hướng bắc."""
    lat0 = (a[1] + b[1]) / 2
    dx = (b[0] - a[0]) * _m_per_deg_lon(lat0)
    dy = (b[1] - a[1]) * M_PER_DEG_LAT
    return math.degrees(math.atan2(dx, dy)) % 360


def move(p: Coord, heading_deg: float, meters: float) -> Coord:
    h = math.radians(heading_deg)
    return (
        p[0] + meters * math.sin(h) / _m_per_deg_lon(p[1]),
        p[1] + meters * math.cos(h) / M_PER_DEG_LAT,
    )


def offset_m(origin: Coord, p: Coord) -> tuple[float, float]:
    """Toạ độ phẳng (mét, đông và bắc) của p so với origin."""
    return (
        (p[0] - origin[0]) * _m_per_deg_lon(origin[1]),
        (p[1] - origin[1]) * M_PER_DEG_LAT,
    )


def lerp(a: Coord, b: Coord, t: float) -> Coord:
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
