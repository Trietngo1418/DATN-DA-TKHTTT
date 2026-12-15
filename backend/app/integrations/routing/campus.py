"""Tuyến trong Cơ sở N theo mạng đường nội bộ của dự án; ra ngoài trường thì hỏi adapter bên trong.

Dịch vụ tìm đường công cộng không có đường nội bộ và cây cầu trong khuôn viên: từ ký túc xá sang
giảng đường nó chỉ vòng ra đường phố 646 m, trong khi đi qua cầu chưa tới 300 m và scooter điện
không được chạy trên đường công cộng. Mạng đường dùng chung với Xe ảo (`app.seed.sim_routes`).
"""

from app.core.enums import CampusCode
from app.integrations.routing import Point, Route, RoutingPort
from app.seed.catalog import inside
from app.seed.sim_routes import distance_m, length_m, n_graph, shortest

SPEED_M_S = 2.5
"""Chừng 9 km/h: quãng ngắn, qua cầu và chỗ đông người đi bộ (UJ-2: 0,3 km mất chừng 2 phút)."""
NEAR_M = 30.0
"""GPS của Xe đỗ sát hàng rào có thể rơi ra ngoài ranh giới; gần đường nội bộ thì vẫn tính trong."""


def _project(p: Point, a: Point, b: Point) -> Point:
    """Điểm trên đoạn ab gần p nhất (mặt phẳng xấp xỉ, đủ cho vài trăm mét)."""
    ux, uy = distance_m(a, (b[0], a[1])), distance_m(a, (a[0], b[1]))
    ux, uy = (ux if b[0] >= a[0] else -ux), (uy if b[1] >= a[1] else -uy)
    px, py = distance_m(a, (p[0], a[1])), distance_m(a, (a[0], p[1]))
    px, py = (px if p[0] >= a[0] else -px), (py if p[1] >= a[1] else -py)
    n = ux * ux + uy * uy
    t = 0.0 if n == 0 else max(0.0, min(1.0, (px * ux + py * uy) / n))
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


class CampusRouting:
    def __init__(self, inner: RoutingPort) -> None:
        self.inner = inner
        self._nodes, self._edges = n_graph()

    def _snap(self, p: Point) -> tuple[Point, tuple[str, str]]:
        on = [(_project(p, self._nodes[u], self._nodes[v]), (u, v)) for u, v in self._edges]
        return min(on, key=lambda x: distance_m(p, x[0]))

    async def route(self, origin: Point, destination: Point) -> Route | None:
        (a, edge_a), (b, edge_b) = self._snap(origin), self._snap(destination)
        for p, q in ((origin, a), (destination, b)):
            if not inside(CampusCode.N, p) and distance_m(p, q) > NEAR_M:
                return await self.inner.route(origin, destination)
        nodes = {**self._nodes, "gốc": a, "đích": b}
        edges = [*self._edges, *(("gốc", n) for n in edge_a), *(("đích", n) for n in edge_b)]
        if edge_a == edge_b:
            edges.append(("gốc", "đích"))
        path = [origin, *(nodes[n] for n in shortest(nodes, edges, "gốc", "đích")), destination]
        line = [path[0], *(q for p, q in zip(path, path[1:], strict=False) if distance_m(p, q) > 1)]
        if len(line) == 1:
            line.append(destination)
        metres = length_m(line)
        return Route(line=line, length_m=round(metres), duration_s=round(metres / SPEED_M_S))
