"""Endpoint của discovery. Đợt C: bản đồ công khai (FR-06, FR-07, UC08).

Đọc qua service của catalog và fleet, không chạm thẳng bảng của mô-đun khác (AD-2).
"""

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.deps import SessionDep
from app.modules.catalog import service as catalog
from app.modules.catalog.schemas import StationOut
from app.modules.fleet import service as fleet
from app.modules.fleet.schemas import PublicVehicleOut, public_vehicle_out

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
