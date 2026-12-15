"""Cổng tìm đường (AD-31): OpenRouteService, profile `cycling-regular` cho cả ba Loại xe; hai đầu
đều trong Cơ sở N thì đi theo mạng đường nội bộ (`campus.py`).

Adapter trả `None` khi dịch vụ lỗi hay quá 3 giây; nơi gọi coi như không có Tuyến gợi ý và
km tính theo thực tế. Cache theo cặp điểm nằm ở discovery (bảng `route_cache`), không ở đây.
"""

from dataclasses import dataclass
from typing import Protocol

Point = tuple[float, float]
"""(kinh độ, vĩ độ), WGS84."""


@dataclass(frozen=True, slots=True)
class Route:
    line: list[Point]
    length_m: int
    duration_s: int


class RoutingPort(Protocol):
    async def route(self, origin: Point, destination: Point) -> Route | None: ...


_port: RoutingPort | None = None


def get_routing() -> RoutingPort:
    """Adapter theo cấu hình: `ROUTING_ADAPTER=fake` dùng bản giả (kiểm thử, demo mất mạng)."""
    global _port
    if _port is None:
        from app.core.config import get_settings

        settings = get_settings()
        if settings.routing_adapter == "fake":
            from app.integrations.routing.fake import FakeRouting

            _port = FakeRouting()
        else:
            from app.integrations.routing.campus import CampusRouting
            from app.integrations.routing.ors import OrsRouting

            _port = CampusRouting(OrsRouting(settings.routing_base_url, settings.ors_api_key))
    return _port


def set_routing(port: RoutingPort | None) -> None:
    """Thay adapter (kiểm thử); `None` để lần gọi sau tạo lại theo cấu hình."""
    global _port
    _port = port
