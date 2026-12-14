"""Tuyến chạy lưu sẵn của Xe ảo (AD-30): `routes.json` sinh từ dữ liệu nạp của backend bằng
`uv run python -m app.cli export-sim-routes`. Không gọi dịch vụ tìm đường khi chạy.
"""

import bisect
import json
import random
from dataclasses import dataclass, field
from pathlib import Path

from sim.geo import Coord, bearing_deg, distance_m, lerp

ROUTES_FILE = Path(__file__).with_name("routes.json")
# Xe đứng cách điểm đầu tuyến trong mốc này thì được chọn tuyến đó.
START_RADIUS_M = 80.0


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

    def from_here(self, p: Coord) -> "Route":
        """Cùng tuyến nhưng bắt đầu từ chỗ Xe đang đứng, để Xe không nhảy tới điểm đầu."""
        if distance_m(p, self.points[0]) < 0.5:
            return self
        return Route(self.name, [p, *self.points], self.campus, self.start, self.end, self.types)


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
