"""Tuyến chạy lưu sẵn của Xe ảo (AD-30): `routes.json` sinh từ dữ liệu nạp của backend bằng
`uv run python -m app.cli export-sim-routes`. Không gọi dịch vụ tìm đường khi chạy.
"""

import bisect
import json
import math
import random
from dataclasses import dataclass, field
from pathlib import Path

from sim.geo import Coord, bearing_deg, distance_m, lerp, offset_m

ROUTES_FILE = Path(__file__).with_name("routes.json")
# Xe đứng cách điểm đầu tuyến trong mốc này thì được chọn tuyến đó.
START_RADIUS_M = 80.0
# Chạy tới một bãi khi không có tuyến xuất phát gần: Xe đi thẳng tới đầu tuyến trong mốc này (Xe
# dừng giữa khuôn viên), xa hơn thì coi như không có tuyến.
TOWARD_RADIUS_M = 600.0
# Xe cách tuyến trong mốc này coi như đang nằm trên tuyến: đi tiếp từ điểm chiếu, không quay về đầu.
ON_ROUTE_M = 40.0
# Xe giữa khuôn viên cách một tuyến trong mốc này thì nhập vào tuyến đó.
JOIN_M = 150.0


@dataclass
class Route:
    name: str
    points: list[Coord]
    campus: str = ""
    start: str = ""
    end: str = ""
    types: tuple[str, ...] = ()
    _cum: list[float] = field(default_factory=list, repr=False)

    def __post_init__(self) -> None:
        if len(self.points) < 2:
            raise ValueError(f"Tuyến {self.name} cần ít nhất hai điểm")
        self._cum = [0.0]
        for a, b in zip(self.points, self.points[1:], strict=False):
            self._cum.append(self._cum[-1] + distance_m(a, b))

    @property
    def length_m(self) -> float:
        return self._cum[-1]

    def at(self, d: float) -> tuple[Coord, float]:
        """Vị trí và hướng sau `d` mét tính từ điểm đầu (kẹp trong độ dài tuyến)."""
        d = min(max(d, 0.0), self.length_m)
        i = min(max(bisect.bisect_right(self._cum, d) - 1, 0), len(self.points) - 2)
        a, b = self.points[i], self.points[i + 1]
        seg = self._cum[i + 1] - self._cum[i]
        t = 0.0 if seg == 0 else (d - self._cum[i]) / seg
        return lerp(a, b, t), bearing_deg(a, b)

    def project(self, p: Coord) -> tuple[float, float]:
        """(khoảng cách từ p tới tuyến, quãng dọc tuyến tới điểm chiếu), mét. Hai đoạn cách đều
        thì lấy đoạn trước, để tuyến vòng về chỗ cũ không bị chiếu vào đoạn cuối."""
        best_d, best_along = math.inf, 0.0
        for i, (a, b) in enumerate(zip(self.points, self.points[1:], strict=False)):
            bx, by = offset_m(a, b)
            px, py = offset_m(a, p)
            seg2 = bx * bx + by * by
            t = 0.0 if seg2 == 0 else min(max((px * bx + py * by) / seg2, 0.0), 1.0)
            d = math.hypot(px - t * bx, py - t * by)
            if d < best_d - 0.5:
                best_d = d
                best_along = self._cum[i] + t * (self._cum[i + 1] - self._cum[i])
        return best_d, best_along

    def tail(self, from_m: float) -> "Route":
        """Phần tuyến từ quãng `from_m` tới cuối."""
        from_m = min(max(from_m, 0.0), self.length_m)
        i = bisect.bisect_right(self._cum, from_m)
        here = self.at(from_m)[0]
        rest = self.points[i:] or [self.points[-1]]
        pts = [here, *rest] if distance_m(here, rest[0]) >= 0.5 else rest
        if len(pts) < 2:
            pts = [here, self.points[-1]]
        return Route(self.name, pts, self.campus, self.start, self.end, self.types)

    def from_here(self, p: Coord) -> "Route":
        """Cùng tuyến nhưng bắt đầu từ chỗ Xe đang đứng: Xe đang nằm trên tuyến thì đi tiếp từ
        điểm chiếu (không quay về đầu tuyến), không thì đi thẳng tới đầu tuyến."""
        d, along = self.project(p)
        base = self.tail(along) if d <= ON_ROUTE_M and along > 0.5 else self
        if distance_m(p, base.points[0]) < 0.5:
            return base
        return Route(base.name, [p, *base.points], base.campus, base.start, base.end, base.types)


class RouteBook:
    def __init__(self, routes: list[Route]) -> None:
        self.routes = routes
        self.by_name = {r.name: r for r in routes}

    @classmethod
    def load(cls, path: Path = ROUTES_FILE) -> "RouteBook":
        data = json.loads(path.read_text(encoding="utf-8"))
        return cls(
            [
                Route(
                    r["name"],
                    [(float(x), float(y)) for x, y in r["points"]],
                    r.get("campus", ""),
                    r.get("from", ""),
                    r.get("to", ""),
                    tuple(r.get("types", ())),
                )
                for r in data["routes"]
            ]
        )

    def near(self, p: Coord, vehicle_type: str) -> list[Route]:
        return [
            r
            for r in self.routes
            if vehicle_type in r.types and distance_m(p, r.points[0]) <= START_RADIUS_M
        ]

    def pick(
        self, p: Coord, vehicle_type: str, rng: random.Random, inter_campus: float = 0.15
    ) -> Route | None:
        """Chọn một tuyến xuất phát gần Xe: phần lớn trong khuôn viên, đôi khi sang Cơ sở khác
        (chỉ xe đạp điện, xe đạp). Không có tuyến nào gần thì trả None."""
        cands = self.near(p, vehicle_type)
        if not cands:
            return None
        inter = [r for r in cands if r.campus == "*"]
        local = [r for r in cands if r.campus != "*"]
        if inter and (not local or rng.random() < inter_campus):
            return rng.choice(inter)
        return rng.choice(local)

    def toward(self, p: Coord, vehicle_type: str, to: str) -> Route | None:
        """Tuyến từ chỗ Xe đứng tới Bãi `to` (bãi đích của Chuyến, nút "chạy tới" của màn giả
        lập). Ưu tiên một tuyến xuất phát gần Xe, rồi hai tuyến nối nhau (tuyến trong khuôn viên
        tới đầu tuyến liên cơ sở), cuối cùng là tuyến tới `to` có điểm đầu gần Xe nhất. Không có
        tuyến nào kết thúc ở `to` gần Xe thì trả None."""
        ends = [r for r in self.routes if r.end == to and vehicle_type in r.types]
        if not ends:
            return None
        # Xe nằm trên một tuyến tới `to` (dừng giữa đường): đi tiếp tuyến đó, quãng còn ít nhất.
        proj = [(r, *r.project(p)) for r in ends]
        riding = [(r, along) for r, d, along in proj if d <= ON_ROUTE_M]
        if riding:
            return min(riding, key=lambda ra: ra[0].length_m - ra[1])[0]
        here = self.near(p, vehicle_type)
        direct = [r for r in here if r.end == to]
        if direct:
            return min(direct, key=lambda r: r.length_m)
        legs = [(a, b) for a in here for b in ends if a.end == b.start and a.start != b.end]
        if legs:
            a, b = min(legs, key=lambda ab: ab[0].length_m + ab[1].length_m)
            return Route(
                f"{a.name}+{b.name}",
                [*a.points, *b.points[1:]],
                b.campus,
                a.start,
                b.end,
                tuple(t for t in a.types if t in b.types),
            )
        joinable = [(r, d) for r, d, _ in proj if d <= JOIN_M]
        if joinable:
            return min(joinable, key=lambda rd: rd[1])[0]
        best = min(ends, key=lambda r: distance_m(p, r.points[0]))
        return best if distance_m(p, best.points[0]) <= TOWARD_RADIUS_M else None
