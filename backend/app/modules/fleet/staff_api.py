"""Ảnh chụp toàn đội xe cho bản đồ đội xe 2D bên quản trị (story 5.1 phần 5.2, FR-22, QT-01).

`GET /staff/fleet` trả mọi Xe ở mọi trạng thái kèm vị trí, pin, Cơ sở và Bãi xe kèm số đang
đỗ trên sức chứa. Bản đồ hỏi lại mỗi vài giây; khi có sự kiện SSE vị trí và trạng thái xe
(story 3.2) thì sự kiện làm mới ngay (AD-19). Tách tệp riêng khỏi `router.py` để gộp dễ với
các story đang sửa fleet song song.
"""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.deps import SessionDep
from app.core.enums import CampusCode, VehicleStatus, VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog import service as catalog
from app.modules.fleet.models import Vehicle

staff = APIRouter(prefix="/staff", tags=["fleet"])
FleetViewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]


class StaffVehicleOut(BaseModel):
    id: str
    code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    status: VehicleStatus
    battery_pct: int
    campus: CampusCode
    station_id: str | None
    lon: float | None = Field(description="Vị trí gần nhất; Xe chưa gửi bản tin nào thì null")
    lat: float | None
    last_seen_at: datetime | None


class FleetStationOut(BaseModel):
    id: str
    campus: CampusCode
    name: str
    lon: float
    lat: float
    radius_m: int
    capacity: int
    parked: int = Field(description="Số Xe đang đỗ ở bãi (mọi trạng thái trừ đang chạy)")


class FleetSnapshotOut(BaseModel):
    at: datetime = Field(description="Thời điểm chụp")
    vehicles: list[StaffVehicleOut]
    stations: list[FleetStationOut]


async def _vehicles(session: AsyncSession) -> list[tuple]:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    stmt = select(
        Vehicle.id,
        Vehicle.code,
        Vehicle.vehicle_type,
        Vehicle.status,
        Vehicle.battery_pct,
        Vehicle.campus_id,
        Vehicle.station_id,
        func.ST_X(geom),
        func.ST_Y(geom),
        Vehicle.last_seen_at,
    ).order_by(Vehicle.code)
    return list((await session.execute(stmt)).all())


async def snapshot(session: AsyncSession) -> FleetSnapshotOut:
    async with session.begin():
        rows = await _vehicles(session)
        campuses = await catalog.campus_codes(session)
        stations = await catalog.stations(session)
    parked: dict[uuid.UUID, int] = {}
    vehicles: list[StaffVehicleOut] = []
    for vid, code, vtype, status, battery, campus_id, station_id, lon, lat, seen in rows:
        if station_id is not None and status != VehicleStatus.IN_TRIP.value:
            parked[station_id] = parked.get(station_id, 0) + 1
        vehicles.append(
            StaffVehicleOut(
                id=str(vid),
                code=code,
                vehicle_type=vtype,
                status=status,
                battery_pct=battery,
                campus=campuses[campus_id],
                station_id=str(station_id) if station_id else None,
                lon=lon,
                lat=lat,
                last_seen_at=seen,
            )
        )
    return FleetSnapshotOut(
        at=clock.now(),
        vehicles=vehicles,
        stations=[
            FleetStationOut(
                id=str(s.id),
                campus=s.campus_code,
                name=s.name,
                lon=s.lon,
                lat=s.lat,
                radius_m=s.radius_m,
                capacity=s.capacity,
                parked=parked.get(s.id, 0),
            )
            for s in stations
        ],
    )


@staff.get(
    "/fleet",
    response_model=FleetSnapshotOut,
    summary="Ảnh chụp toàn đội xe (mọi trạng thái) và Bãi xe kèm số đang đỗ",
)
async def fleet_snapshot(session: SessionDep, _: FleetViewer) -> FleetSnapshotOut:
    return await snapshot(session)
