"""Endpoint của discovery. Đợt C: bản đồ công khai (FR-06, FR-07, UC08).

Đọc qua service của catalog và fleet, không chạm thẳng bảng của mô-đun khác (AD-2).
"""

import logging
import uuid

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.deps import SessionDep
from app.core.errors import AppError
from app.modules.catalog import service as catalog
from app.modules.catalog.schemas import StationOut
from app.modules.discovery import service
from app.modules.fleet import service as fleet
from app.modules.fleet.schemas import PublicVehicleOut, public_vehicle_out

log = logging.getLogger(__name__)

public = APIRouter(prefix="/public", tags=["discovery"])


class PublicMapOut(BaseModel):
    """Bản đồ cho Khách và Người thuê: chỉ Xe sẵn sàng, Bãi xe kèm số xe sẵn sàng."""

    vehicles: list[PublicVehicleOut]
    stations: list[StationOut]


@public.get("/map", response_model=PublicMapOut, summary="Xe sẵn sàng và Bãi xe cho bản đồ")
async def public_map(session: SessionDep) -> PublicMapOut:
    vehicles = await fleet.public_vehicles(session)
    counts = await fleet.available_by_station(session)
    notes = await fleet.damage_notes(session, [v.code for v in vehicles])
    stations = await catalog.stations(session)
    names = {str(s.id): s.name for s in stations}
    return PublicMapOut(
        vehicles=[public_vehicle_out(v, names, notes) for v in vehicles],
        stations=[
            StationOut(
                id=str(s.id),
                campus=s.campus_code,
                name=s.name,
                lon=s.lon,
                lat=s.lat,
                radius_m=s.radius_m,
                capacity=s.capacity,
                available=counts.get(str(s.id), 0),
            )
            for s in stations
        ],
    )


class StationWayOut(BaseModel):
    station_id: str
    length_m: int
    duration_s: int
    line: list[tuple[float, float]] = Field(description="Toạ độ [lon, lat] theo thứ tự đi")


class StationWaysOut(BaseModel):
    """Đường đi từ một Bãi tới các Bãi còn lại; Bãi nào chưa tìm được đường thì vắng mặt."""

    items: list[StationWayOut]


@public.get(
    "/stations/{station_id}/ways",
    response_model=StationWaysOut,
    summary="Đường từ một Bãi tới các Bãi khác, cho màn chọn nơi đến (FR-11)",
)
async def station_ways(station_id: uuid.UUID, session: SessionDep) -> StationWaysOut:
    stations = await catalog.stations(session)
    here = next((s for s in stations if str(s.id) == str(station_id)), None)
    if here is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    items = []
    for s in stations:
        if s.id == here.id:
            continue
        try:
            route = await service.suggested_route(session, (here.lon, here.lat), (s.lon, s.lat))
        except Exception:  # dịch vụ đường lỗi lạ: bỏ Bãi này, màn vẫn chọn được
            log.exception("station way lookup failed")
            continue
        if route is not None:
            items.append(
                StationWayOut(
                    station_id=str(s.id),
                    length_m=route.length_m,
                    duration_s=route.duration_s,
                    line=route.line,
                )
            )
    return StationWaysOut(items=items)
