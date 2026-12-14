"""Bảng của discovery: `route_cache` (AD-31, bảng sở hữu ở spine)."""

import uuid
from datetime import datetime
from typing import Any

from geoalchemy2 import Geography
from sqlalchemy import DateTime, Integer, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class RouteCache(Base):
    """Tuyến gợi ý đã hỏi, theo cặp điểm làm tròn 5 chữ số thập phân (khoảng 1 m).

    `pair_key` là khóa tra (profile + hai điểm đã làm tròn), duy nhất; hai cột điểm giữ để
    xem và truy vấn không gian khi cần.
    """

    __tablename__ = "route_cache"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    pair_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    origin: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    destination: Mapped[Any] = mapped_column(
        Geography(geometry_type="POINT", srid=4326, spatial_index=False), nullable=False
    )
    line: Mapped[Any] = mapped_column(
        Geography(geometry_type="LINESTRING", srid=4326, spatial_index=False), nullable=False
    )
    length_m: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_s: Mapped[int] = mapped_column(Integer, nullable=False)
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
