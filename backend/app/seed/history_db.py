"""Ghi lịch sử giả lập vào các bảng `hist_*` (lệnh `seed-history`, story 11.1).

Ghi đè: xóa toàn bộ `hist_*` rồi nạp lại trong một transaction, nên chạy lại cùng seed và cùng
ngày kết thúc cho đúng cùng dữ liệu. Cần danh mục (`seed-catalog`) đã nạp: Xe, Bãi xe, Bảng giá.
"""

import bisect
import uuid
from collections.abc import Iterable
from datetime import datetime
from typing import Any

from sqlalchemy import delete, insert, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.ml.history_models import (
    HistDamageReport,
    HistDrivingEvent,
    HistMaintenance,
    HistRenter,
    HistTrip,
    HistVehicle,
)
from app.modules.catalog.models import Station, Tariff
from app.modules.fleet.models import Vehicle
from app.seed.history import History

_LOCK = 20_261_211  # khóa tư vấn: hai lệnh seed-history chạy cùng lúc không đan xen
_CHUNK = 2_000


class CatalogMissing(RuntimeError):
    """Danh mục chưa nạp hoặc thiếu Xe, Bãi xe, Bảng giá mà lịch sử cần."""


class _Tariffs:
    """Bảng giá có hiệu lực lúc bắt đầu Chuyến: dòng mới nhất có `effective_from` ≤ lúc đó."""

    def __init__(self, rows: Iterable[Tariff]) -> None:
        self.by_key: dict[tuple[str, str], tuple[list[datetime], list[uuid.UUID]]] = {}
        for t in sorted(rows, key=lambda r: r.effective_from):
            times, ids = self.by_key.setdefault((t.renter_kind, t.vehicle_type), ([], []))
            times.append(t.effective_from)
            ids.append(t.id)

    def at(self, renter_kind: str, vehicle_type: str, when: datetime) -> uuid.UUID:
        key = (renter_kind, vehicle_type)
        if key not in self.by_key:
            raise CatalogMissing(f"Thiếu Bảng giá {renter_kind}/{vehicle_type}")
        times, ids = self.by_key[key]
        i = bisect.bisect_right(times, when) - 1
        return ids[max(i, 0)]  # Chuyến trước mọi dòng giá: lấy dòng sớm nhất


def _chunks(rows: list[dict[str, Any]]) -> Iterable[list[dict[str, Any]]]:
    for i in range(0, len(rows), _CHUNK):
        yield rows[i : i + _CHUNK]


async def write_history(session: AsyncSession, history: History) -> dict[str, int]:
    """Thay toàn bộ lịch sử trong `hist_*` bằng `history`. Gọi trong transaction của người gọi."""
    await session.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _LOCK})
    vehicles = {
        code: vid for vid, code in (await session.execute(select(Vehicle.id, Vehicle.code)))
    }
    stations = {
        name: sid for sid, name in (await session.execute(select(Station.id, Station.name)))
    }
    tariffs = _Tariffs((await session.execute(select(Tariff))).scalars())

    need_vehicles = {t["vehicle_code"] for t in history.trips} | set(history.vehicles_added)
    need_stations = {t["start_station"] for t in history.trips} | {
        t["end_station"] for t in history.trips
    }
    if missing := sorted(need_vehicles - set(vehicles)):
        raise CatalogMissing(
            f"Thiếu {len(missing)} Xe (ví dụ {missing[0]}); chạy seed-catalog trước"
        )
    if missing := sorted(need_stations - set(stations)):
        raise CatalogMissing(f"Thiếu Bãi xe {missing[0]}; chạy seed-catalog --sync trước")

    for table in (
        HistMaintenance,
        HistDamageReport,
        HistDrivingEvent,
        HistTrip,
        HistVehicle,
        HistRenter,
    ):
        await session.execute(delete(table))

    renters = [dict(r) for r in history.renters]
    kind_of = {r["id"]: r["renter_kind"] for r in renters}
    trips = [
        {
            "id": t["id"],
            "renter_id": t["renter_id"],
            "vehicle_id": vehicles[t["vehicle_code"]],
            "vehicle_type": t["vehicle_type"],
            "tariff_id": tariffs.at(kind_of[t["renter_id"]], t["vehicle_type"], t["started_at"]),
            "start_station_id": stations[t["start_station"]],
            "end_station_id": stations[t["end_station"]],
            "start_campus": t["start_campus"],
            "end_campus": t["end_campus"],
            "started_at": t["started_at"],
            "ended_at": t["ended_at"],
            "distance_m": t["distance_m"],
            "fare": t["fare"],
            "battery_start": t["battery_start"],
            "battery_end": t["battery_end"],
            "max_tilt_deg": t["max_tilt_deg"],
            "route_ratio": t["route_ratio"],
            "driving_score": t["driving_score"],
            "anomaly": t["anomaly"],
            "scenario": t["scenario"],
        }
        for t in history.trips
    ]

    def with_vehicle(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
        out = []
        for row in rows:
            row = dict(row)
            row["vehicle_id"] = vehicles[row.pop("vehicle_code")]
            out.append(row)
        return out

    batches: list[tuple[type, list[dict[str, Any]]]] = [
        (HistRenter, renters),
        (
            HistVehicle,
            [
                {"vehicle_id": vehicles[code], "added_at": at}
                for code, at in history.vehicles_added.items()
            ],
        ),
        (HistTrip, trips),
        (HistDrivingEvent, with_vehicle(history.events)),
        (HistDamageReport, with_vehicle(history.damages)),
        (HistMaintenance, with_vehicle(history.maintenance)),
    ]
    counts: dict[str, int] = {}
    for table, rows in batches:
        for chunk in _chunks(rows):
            await session.execute(insert(table), chunk)
        counts[table.__tablename__] = len(rows)
    return counts
