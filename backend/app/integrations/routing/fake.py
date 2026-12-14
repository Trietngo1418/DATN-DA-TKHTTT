"""Adapter giả: tuyến gấp khúc cố định qua góc (kinh độ đích, vĩ độ gốc), không gọi mạng.

Dùng cho kiểm thử và khi demo mất mạng (`ROUTING_ADAPTER=fake`). Ghi lại từng lời gọi để
kiểm thử đếm được số lần "gọi ra ngoài"; `fail=True` giả dịch vụ lỗi.
"""

import math

from app.integrations.routing import Point, Route

SPEED_M_S = 4.0
"""Khoảng 14 km/h, tốc độ đạp xe trong khuôn viên."""


def _meters(a: Point, b: Point) -> float:
    lat = math.radians((a[1] + b[1]) / 2)
    dx = math.radians(b[0] - a[0]) * math.cos(lat) * 6_371_000
    dy = math.radians(b[1] - a[1]) * 6_371_000
    return math.hypot(dx, dy)


class FakeRouting:
    def __init__(self, *, fail: bool = False) -> None:
        self.fail = fail
        self.calls: list[tuple[Point, Point]] = []

    async def route(self, origin: Point, destination: Point) -> Route | None:
        self.calls.append((origin, destination))
        if self.fail:
            return None
        corner = (destination[0], origin[1])
        length = _meters(origin, corner) + _meters(corner, destination)
        return Route(
            line=[origin, corner, destination],
            length_m=round(length),
            duration_s=round(length / SPEED_M_S),
        )
