"""Sự kiện lái (D4, story 10.4; FR-52, FR-55, AD-11, AD-18).

- Thiết bị gửi `events` trong bản tin (phanh gấp, tăng tốc gấp, đổ xe): mỗi sự kiện một dòng gắn
  Xe, kể cả khi Xe đang đỗ (đổ xe phục vụ FR-44, FR-49). Cùng Xe, cùng loại, cùng `ts` thì bỏ qua
  (bản tin gửi lại khi QoS 1).
- Quá tốc độ do server tính: tốc độ bản tin vượt giới hạn của Loại xe (cấu hình
  `speed_limit_kmh_<loại>`) trong khi bản tin trước chưa vượt thì mở một sự kiện, chép giới hạn
  lúc đó; còn vượt thì chỉ nâng tốc độ cao nhất; xuống lại dưới giới hạn thì lần vượt sau là sự
  kiện mới.
- Chuyến đóng: `attach_trip` gắn Chuyến cho sự kiện trong cửa sổ thời gian của Chuyến,
  `score_window` tính Điểm lái với trọng số hiện hành; trips chép trọng số lên Chuyến (AD-18),
  không job nào tính lại Chuyến cũ.
"""

import uuid
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime
from typing import TYPE_CHECKING

from geoalchemy2 import WKTElement
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import DrivingEventKind, DrivingEventSource
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet.models import DrivingEvent, Vehicle

if TYPE_CHECKING:
    from app.modules.fleet.device import DeviceEvent

OVERSPEED = DrivingEventKind.OVERSPEED.value


def _point(lon: float, lat: float) -> WKTElement:
    return WKTElement(f"POINT({lon} {lat})", srid=4326)


async def speed_limit(session: AsyncSession, vehicle_type: str) -> int:
    return await catalog_settings.get(session, f"speed_limit_kmh_{vehicle_type}")


async def _insert(session: AsyncSession, rows: list[dict]) -> int:
    if not rows:
        return 0
    stmt = (
        insert(DrivingEvent)
        .values(rows)
        .on_conflict_do_nothing(index_elements=["vehicle_id", "kind", "ts"])
        .returning(DrivingEvent.id)
    )
    return len((await session.execute(stmt)).all())


async def record(
    session: AsyncSession,
    v: Vehicle,
    device_events: Iterable["DeviceEvent"],
    *,
    ts: datetime,
    lon: float,
    lat: float,
    speed_kmh: float,
    prev_speed_kmh: float | None,
    now: datetime,
) -> int:
    """Lưu Sự kiện lái của một bản tin trong giao dịch nhận bản tin. Trả số dòng mới."""
    # Mọi dòng cùng bộ khóa: INSERT nhiều dòng lấy cột theo dòng đầu, dòng quá tốc độ đi chung bản
    # tin với sự kiện thiết bị sẽ mất `speed_kmh`, `limit_kmh` nếu dòng thiết bị thiếu hai khóa này.
    rows = [
        {
            "vehicle_id": v.id,
            "kind": e.kind,
            "source": DrivingEventSource.DEVICE.value,
            "ts": e.ts,
            "received_at": now,
            "location": _point(e.lon, e.lat),
            "speed_kmh": None,
            "limit_kmh": None,
        }
        for e in device_events
    ]
    limit = await speed_limit(session, v.vehicle_type)
    if speed_kmh > limit:
        if (prev_speed_kmh or 0.0) <= limit:
            rows.append(
                {
                    "vehicle_id": v.id,
                    "kind": OVERSPEED,
                    "source": DrivingEventSource.SERVER.value,
                    "ts": ts,
                    "received_at": now,
                    "location": _point(lon, lat),
                    "speed_kmh": speed_kmh,
                    "limit_kmh": limit,
                }
            )
        else:
            await _raise_peak(session, v.id, ts, speed_kmh)
    return await _insert(session, rows)


async def _raise_peak(session: AsyncSession, vehicle_id: uuid.UUID, ts: datetime, speed: float):
    """Lần vượt đang diễn ra: nâng tốc độ cao nhất của sự kiện quá tốc độ gần nhất."""
    last = (
        select(DrivingEvent.id)
        .where(
            DrivingEvent.vehicle_id == vehicle_id,
            DrivingEvent.kind == OVERSPEED,
            DrivingEvent.ts <= ts,
        )
        .order_by(DrivingEvent.ts.desc())
        .limit(1)
        .scalar_subquery()
    )
    await session.execute(
        update(DrivingEvent)
        .where(DrivingEvent.id == last)
        .values(speed_kmh=func.greatest(DrivingEvent.speed_kmh, speed))
    )


# --- Chuyến: gắn sự kiện, Điểm lái --------------------------------------------------------------


def _window(vehicle_id: uuid.UUID, started_at: datetime, ended_at: datetime | None) -> list:
    conds = [DrivingEvent.vehicle_id == vehicle_id, DrivingEvent.ts >= started_at]
    if ended_at is not None:
        conds.append(DrivingEvent.ts <= ended_at)
    return conds


async def attach_trip(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    trip_id: uuid.UUID,
    started_at: datetime,
    ended_at: datetime,
) -> int:
    """Gắn Chuyến cho sự kiện của Xe trong cửa sổ `[started_at, ended_at]`. Trả số dòng."""
    res = await session.execute(
        update(DrivingEvent)
        .where(*_window(vehicle_id, started_at, ended_at), DrivingEvent.trip_id.is_(None))
        .values(trip_id=trip_id)
    )
    return res.rowcount or 0


async def counts(
    session: AsyncSession, vehicle_id: uuid.UUID, started_at: datetime, ended_at: datetime | None
) -> dict[str, int]:
    rows = await session.execute(
        select(DrivingEvent.kind, func.count())
        .where(*_window(vehicle_id, started_at, ended_at))
        .group_by(DrivingEvent.kind)
    )
    found = {kind: n for kind, n in rows.all()}
    return {k.value: found.get(k.value, 0) for k in DrivingEventKind}


async def current_weights(session: AsyncSession) -> dict[str, int]:
    return {
        k.value: await catalog_settings.get(session, f"score_weight_{k.value}")
        for k in DrivingEventKind
    }


def compute_score(event_counts: Mapping[str, int], weights: Mapping[str, int]) -> int:
    """FR-52: max(0, 100 − Σ trọng số × số lần)."""
    return max(0, 100 - sum(weights.get(k, 0) * n for k, n in event_counts.items()))


async def score_window(
    session: AsyncSession, vehicle_id: uuid.UUID, started_at: datetime, ended_at: datetime
) -> tuple[int, dict[str, int]]:
    """Điểm lái của Xe trong cửa sổ và trọng số đã dùng (để chép lên Chuyến)."""
    weights = await current_weights(session)
    return compute_score(await counts(session, vehicle_id, started_at, ended_at), weights), weights


@dataclass(frozen=True, slots=True)
class EventRow:
    id: uuid.UUID
    kind: str
    source: str
    ts: datetime
    lon: float
    lat: float
    speed_kmh: float | None
    limit_kmh: int | None


async def events_in_window(
    session: AsyncSession, vehicle_id: uuid.UUID, started_at: datetime, ended_at: datetime | None
) -> list[EventRow]:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(DrivingEvent.location))
    rows = await session.execute(
        select(
            DrivingEvent.id,
            DrivingEvent.kind,
            DrivingEvent.source,
            DrivingEvent.ts,
            func.ST_X(geom),
            func.ST_Y(geom),
            DrivingEvent.speed_kmh,
            DrivingEvent.limit_kmh,
        )
        .where(*_window(vehicle_id, started_at, ended_at))
        .order_by(DrivingEvent.ts, DrivingEvent.id)
    )
    return [EventRow(*r) for r in rows.all()]
