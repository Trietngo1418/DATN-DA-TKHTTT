"""Nghiệp vụ discovery: Tuyến gợi ý có cache (AD-31). Tìm xe gần đến ở Epic 4.

Người gọi mở giao dịch; hàm ở đây không commit.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.integrations.routing import Point, Route, RoutingPort, get_routing
from app.integrations.routing.ors import PROFILE
from app.modules.discovery import repo


def round_point(p: Point) -> Point:
    """Làm tròn 5 chữ số thập phân (khoảng 1 m): hai điểm cách nhau dưới 1 m dùng chung cache."""
    return (round(p[0], 5), round(p[1], 5))


def pair_key(origin: Point, destination: Point) -> str:
    o, d = round_point(origin), round_point(destination)
    return f"{PROFILE}:{o[0]:.5f},{o[1]:.5f};{d[0]:.5f},{d[1]:.5f}"


async def suggested_route(
    session: AsyncSession,
    origin: Point,
    destination: Point,
    *,
    port: RoutingPort | None = None,
) -> Route | None:
    """Tuyến gợi ý giữa hai điểm; lần hỏi thứ hai cùng cặp đọc cache, không gọi ra ngoài.

    `None` nghĩa là không có tuyến (dịch vụ lỗi hay quá 3 giây): không ghi cache, để lần sau
    còn hỏi lại; nơi gọi tính km theo thực tế.
    """
    key = pair_key(origin, destination)
    cached = await repo.get_route(session, key)
    if cached is not None:
        return cached
    o, d = round_point(origin), round_point(destination)
    route = await (port or get_routing()).route(o, d)
    if route is None:
        return None
    await repo.put_route(session, key, o, d, route, fetched_at=clock.now())
    return route
