"""Truy vấn bảng của discovery (`route_cache`). Repo không commit (spine)."""

import json
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.integrations.routing import Point, Route
from app.modules.discovery.models import RouteCache


def _wkt_point(p: Point) -> str:
    return f"SRID=4326;POINT({p[0]} {p[1]})"


def _wkt_line(line: list[Point]) -> str:
    # LINESTRING cần ít nhất hai điểm; tuyến một điểm (gốc trùng đích) thì lặp lại điểm đó.
    pts = line if len(line) >= 2 else [line[0], line[0]]
    return "SRID=4326;LINESTRING(" + ", ".join(f"{x} {y}" for x, y in pts) + ")"


async def get_route(session: AsyncSession, pair_key: str) -> Route | None:
    stmt = select(
        func.ST_AsGeoJSON(RouteCache.line), RouteCache.length_m, RouteCache.duration_s
    ).where(RouteCache.pair_key == pair_key)
    row = (await session.execute(stmt)).first()
    if row is None:
        return None
    coords = json.loads(row[0])["coordinates"]
    return Route(line=[(c[0], c[1]) for c in coords], length_m=row[1], duration_s=row[2])


async def put_route(
    session: AsyncSession,
    pair_key: str,
    origin: Point,
    destination: Point,
    route: Route,
    fetched_at: datetime,
) -> None:
    stmt = (
        insert(RouteCache)
        .values(
            pair_key=pair_key,
            origin=func.ST_GeogFromText(_wkt_point(origin)),
            destination=func.ST_GeogFromText(_wkt_point(destination)),
            line=func.ST_GeogFromText(_wkt_line(route.line)),
            length_m=route.length_m,
            duration_s=route.duration_s,
            fetched_at=fetched_at,
        )
        # Hai yêu cầu cùng cặp chạy song song: bản ghi đầu thắng, bản sau bỏ qua.
        .on_conflict_do_nothing(index_elements=[RouteCache.pair_key])
    )
    await session.execute(stmt)
