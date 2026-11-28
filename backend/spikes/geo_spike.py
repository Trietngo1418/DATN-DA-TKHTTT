"""Spike 1.2a: GeoAlchemy2 0.21 + asyncpg 0.32 trên SQLAlchemy 2.1 async.

Tạo một bảng riêng có cột geography(Point,4326) và chỉ mục GiST, ghi hai điểm
qua kiểu Geography của GeoAlchemy2 (WKTElement), rồi hỏi ST_DWithin qua
AsyncSession và đọc lại tọa độ. Bảng bị xóa ở cuối, kể cả khi lỗi.

Chạy: uv run python -m spikes.geo_spike [DATABASE_URL]
"""

from __future__ import annotations

import asyncio
import os
import sys
import uuid
from typing import Any

from geoalchemy2 import Geography, WKTElement
from sqlalchemy import Column, MetaData, String, Table, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

# Tâm Cơ sở N (gần đúng), dùng làm điểm hỏi.
CENTER_LON, CENTER_LAT = 106.6669, 10.7609
RADIUS_M = 200

# Điểm gần cách tâm ~50 m, điểm xa ~1,1 km (ra khỏi bán kính 200 m).
POINTS = {
    "gan": (106.66736, 10.76090),
    "xa": (106.67700, 10.76090),
}


def make_table(table_name: str) -> Table:
    """Mỗi lần gọi dùng MetaData riêng, nên gọi nhiều lần không dồn bảng cũ."""
    return Table(
        table_name,
        MetaData(),
        Column("name", String, primary_key=True),
        Column("geom", Geography(geometry_type="POINT", srid=4326, spatial_index=True)),
    )


def _wkt(lon: float, lat: float) -> WKTElement:
    return WKTElement(f"POINT({lon} {lat})", srid=4326)


async def run(url: str) -> dict[str, Any]:
    """Trả tên các điểm trong bán kính, khoảng cách, tọa độ đọc lại và chỉ mục."""
    table = make_table(f"spike_point_{uuid.uuid4().hex[:8]}")
    engine = create_async_engine(url)
    try:
        async with engine.connect() as conn:
            postgis = await conn.scalar(text("SELECT postgis_lib_version()"))
        async with engine.begin() as conn:
            await conn.run_sync(table.metadata.create_all)
        try:
            session_factory = async_sessionmaker(engine, class_=AsyncSession)
            async with session_factory() as session, session.begin():
                await session.execute(
                    table.insert(),
                    [{"name": n, "geom": _wkt(lon, lat)} for n, (lon, lat) in POINTS.items()],
                )

            center = _wkt(CENTER_LON, CENTER_LAT)
            async with session_factory() as session:
                within = (
                    await session.scalars(
                        select(table.c.name)
                        .where(func.ST_DWithin(table.c.geom, center, RADIUS_M))
                        .order_by(table.c.name)
                    )
                ).all()
                distances = (
                    await session.execute(
                        select(table.c.name, func.ST_Distance(table.c.geom, center))
                    )
                ).all()
                geom = await session.scalar(select(table.c.geom).where(table.c.name == "gan"))
                lon, lat, srid = (
                    await session.execute(
                        select(
                            func.ST_X(func.geometry(table.c.geom)),
                            func.ST_Y(func.geometry(table.c.geom)),
                            func.ST_SRID(table.c.geom),
                        ).where(table.c.name == "gan")
                    )
                ).one()
                indexes = (
                    await session.scalars(
                        text("SELECT indexdef FROM pg_indexes WHERE tablename = :t"),
                        {"t": table.name},
                    )
                ).all()
            return {
                "postgis": postgis,
                "within": list(within),
                "distances": {name: float(d) for name, d in distances},
                "geom_type": type(geom).__name__,
                "readback": (float(lon), float(lat), int(srid)),
                "gist_index": any("USING gist" in d for d in indexes),
            }
        finally:
            async with engine.begin() as conn:
                await conn.run_sync(table.metadata.drop_all)
    finally:
        await engine.dispose()


def check(result: dict[str, Any]) -> list[str]:
    """Danh sách lỗi; rỗng là đạt. Dùng chung cho CLI và pytest."""
    errors = []
    if result["within"] != ["gan"]:
        errors.append(f"ST_DWithin trả sai tập điểm: {result['within']}")
    if not result["distances"]["gan"] < RADIUS_M < result["distances"]["xa"]:
        errors.append(f"ST_Distance sai: {result['distances']}")
    if result["geom_type"] != "WKBElement":
        errors.append(f"đọc lại cột ra {result['geom_type']}")
    lon, lat, srid = result["readback"]
    gan_lon, gan_lat = POINTS["gan"]
    if srid != 4326 or abs(lon - gan_lon) > 1e-9 or abs(lat - gan_lat) > 1e-9:
        errors.append(f"tọa độ đọc lại sai: {result['readback']}")
    if not result["gist_index"]:
        errors.append("không có chỉ mục GiST")
    return errors


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    url = sys.argv[1] if len(sys.argv) > 1 else os.environ["DATABASE_URL"]
    result = asyncio.run(run(url))
    print(result)
    errors = check(result)
    if errors:
        raise SystemExit("TRƯỢT: " + "; ".join(errors))
    print("ĐẠT")


if __name__ == "__main__":
    main()
