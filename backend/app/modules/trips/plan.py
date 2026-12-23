"""Điểm đến, Tuyến gợi ý, Cước ước tính và Lệch tuyến (FR-11, FR-14; AD-11, AD-13, AD-31).

- Người thuê chọn Bãi điểm đến trước hoặc lúc mở khóa: tuyến từ vị trí Xe tới tâm Bãi, Cước
  ước tính bằng `compute_fare` với độ dài và thời gian của tuyến.
- Khi Xe xác nhận mở, điểm đến và tuyến chép lên Chuyến. Chọn hay đổi giữa Chuyến thì km tính
  theo thực tế.
- Xe cách tuyến hơn 100 m liên tục quá 60 giây thì Chuyến Lệch tuyến, không đặt lại.
- Km tính cước theo tuyến chỉ khi: có tuyến từ lúc mở khóa, không đổi điểm đến, không Lệch
  tuyến, trả đúng Bãi điểm đến.

Hàm ở đây chạy trong giao dịch của người gọi.
"""

import json
import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from pydantic import BaseModel
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, events
from app.core.enums import RenterKind, VehicleType
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.integrations.routing import Point, Route
from app.modules.accounts import repo as accounts_repo
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog.pricing import Fare, compute_fare, select_tariff
from app.modules.discovery import service as discovery
from app.modules.fleet import positions
from app.modules.fleet.models import Vehicle
from app.modules.trips import repo, service
from app.modules.trips.models import Trip, UnlockPlan

log = logging.getLogger(__name__)

OFF_ROUTE_M = 100.0
OFF_ROUTE_AFTER = timedelta(seconds=60)


@dataclass(frozen=True, slots=True)
class Plan:
    station_id: uuid.UUID
    station_name: str
    route: Route | None
    fare: Fare | None


def _line_wkt(line: list[Point]) -> str:
    return "SRID=4326;LINESTRING(" + ",".join(f"{lon} {lat}" for lon, lat in line) + ")"


async def station(session: AsyncSession, station_id: uuid.UUID) -> catalog_repo.StationAdminRow:
    st = await catalog_repo.station_admin(session, station_id)
    if st is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    return st


async def destination(
    session: AsyncSession, vehicle_id: uuid.UUID, vehicle_type: str, station_id: uuid.UUID
) -> catalog_repo.StationAdminRow:
    """Bãi điểm đến hợp với Xe (FR-30): scooter điện chỉ chạy trong khuôn viên nên chỉ được chọn
    Bãi cùng Cơ sở với Xe; xe đạp điện, xe đạp đi được sang Cơ sở khác. Sai luật thì 422
    `DESTINATION_NOT_ALLOWED`, không vẽ tuyến, không tính Cước ước tính."""
    st = await station(session, station_id)
    if vehicle_type != VehicleType.E_SCOOTER.value:
        return st
    campus_id = await session.scalar(select(Vehicle.campus_id).where(Vehicle.id == vehicle_id))
    campus = (await catalog_repo.campus_codes(session)).get(campus_id) if campus_id else None
    if campus is not None and campus != st.campus_code:
        raise AppError(
            "DESTINATION_NOT_ALLOWED",
            "e-scooters stay within their campus",
            status_code=422,
            details={"campus": campus, "station_campus": st.campus_code},
        )
    return st


async def _route(
    session: AsyncSession, origin: Point | None, st: catalog_repo.StationAdminRow
) -> Route | None:
    if origin is None:
        return None
    try:
        return await discovery.suggested_route(session, origin, (st.lon, st.lat))
    except Exception:  # dịch vụ ngoài lỗi lạ: coi như không có tuyến, vẫn cho đi
        log.exception("route lookup failed")
        return None


async def _first_route(
    session: AsyncSession, vehicle_id: uuid.UUID, st: catalog_repo.StationAdminRow
) -> Route | None:
    """Tuyến lúc chưa đi. Trả về đúng Bãi Xe đang đỗ là đi một vòng: không có tuyến gợi ý, km tính
    theo thực tế (tuyến "tới chỗ đang đứng" chỉ dài vài mét, cước sẽ thiếu)."""
    at = await session.scalar(select(Vehicle.station_id).where(Vehicle.id == vehicle_id))
    if at == st.id:
        return None
    return await _route(session, await positions.vehicle_position(session, vehicle_id), st)


async def _estimate_fare(
    session: AsyncSession, user: CurrentUser, vehicle_type: str, route: Route
) -> Fare | None:
    renter = await accounts_repo.get(session, user.id)
    if renter is None or renter.renter_kind is None:
        return None
    tariff = await select_tariff(
        session, RenterKind(renter.renter_kind), VehicleType(vehicle_type), clock.now()
    )
    return compute_fare(tariff, route.duration_s, route.length_m)


async def estimate(
    session: AsyncSession, user: CurrentUser, vehicle_code: str, station_id: uuid.UUID
) -> Plan:
    """Tuyến và Cước ước tính từ Xe tới Bãi điểm đến. Không có tuyến thì `route`, `fare` là None."""
    v = await service._vehicle(session, vehicle_code, None)
    st = await destination(session, v.id, v.vehicle_type, station_id)
    route = await _first_route(session, v.id, st)
    fare = await _estimate_fare(session, user, v.vehicle_type, route) if route else None
    return Plan(st.id, st.name, route, fare)


async def save_plan(
    session: AsyncSession,
    user: CurrentUser,
    command_id: uuid.UUID,
    vehicle: Vehicle,
    station_id: uuid.UUID | None,
    helmet_check_id: uuid.UUID | None = None,
) -> None:
    """Giữ điểm đến, Cước ước tính và lượt Ảnh đội mũ của lệnh mở tới khi Xe xác nhận."""
    if station_id is None and helmet_check_id is None:
        return
    route, fare = None, None
    if station_id is not None:
        st = await destination(session, vehicle.id, vehicle.vehicle_type, station_id)
        route = await _first_route(session, vehicle.id, st)
        if route is not None:
            fare = await _estimate_fare(session, user, vehicle.vehicle_type, route)
    session.add(
        UnlockPlan(
            command_id=command_id,
            destination_station_id=station_id,
            helmet_check_id=helmet_check_id,
            route=_line_wkt(route.line) if route else None,
            route_m=route.length_m if route else None,
            estimated_fare=fare.total if fare else None,
        )
    )
    await session.flush()


async def apply_plan(session: AsyncSession, trip: Trip, command_id: uuid.UUID) -> uuid.UUID | None:
    """Chép điểm đến và Tuyến gợi ý của lệnh mở lên Chuyến vừa tạo; trả lượt Ảnh đội mũ nếu có."""
    row = (
        await session.execute(
            select(
                UnlockPlan.destination_station_id,
                UnlockPlan.route_m,
                func.ST_AsEWKT(UnlockPlan.route),
                UnlockPlan.estimated_fare,
                UnlockPlan.helmet_check_id,
            ).where(UnlockPlan.command_id == command_id)
        )
    ).first()
    if row is None:
        return None
    (
        trip.destination_station_id,
        trip.suggested_route_m,
        trip.suggested_route,
        trip.estimated_fare,
        helmet,
    ) = row
    await session.execute(delete(UnlockPlan).where(UnlockPlan.command_id == command_id))
    await session.flush()
    return helmet


class DestinationChanged(BaseModel):
    """Sự kiện nội bộ `trips.destination_changed` (không qua SSE). `id` là mã Chuyến."""

    id: uuid.UUID


async def change_destination(
    session: AsyncSession, user: CurrentUser, station_id: uuid.UUID
) -> tuple[Trip, Plan]:
    """Chọn hoặc đổi điểm đến giữa Chuyến: vẽ tuyến từ vị trí hiện tại, km tính theo thực tế."""
    trip = await repo.open_trip_for_renter(session, user.id, for_update=True)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "no open trip", status_code=404)
    vehicle_type = await session.scalar(
        select(Vehicle.vehicle_type).where(Vehicle.id == trip.vehicle_id)
    )
    st = await destination(session, trip.vehicle_id, vehicle_type or "", station_id)
    origin: Point | None = None
    if trip.last_lon is not None and trip.last_lat is not None:
        origin = (trip.last_lon, trip.last_lat)
    else:
        origin = await positions.vehicle_position(session, trip.vehicle_id)
    route = await _route(session, origin, st)
    trip.destination_station_id = st.id
    trip.destination_changed = True
    trip.suggested_route = _line_wkt(route.line) if route else None
    trip.suggested_route_m = route.length_m if route else None
    trip.off_route_since = None
    await session.flush()
    events.emit(session, events.Event("trips.destination_changed", DestinationChanged(id=trip.id)))
    return trip, Plan(st.id, st.name, route, None)


async def guide(session: AsyncSession, user: CurrentUser, station_id: uuid.UUID) -> Plan:
    """Đường từ vị trí Xe tới một Bãi để chỉ đường giữa Chuyến (hộp chưa trả xe, yêu cầu trả xe).

    Chỉ đọc: không đổi điểm đến, không đặt `destination_changed`, nên km vẫn tính như cũ."""
    trip = await repo.open_trip_for_renter(session, user.id)
    if trip is None:
        raise AppError("TRIP_NOT_FOUND", "no open trip", status_code=404)
    vehicle_type = await session.scalar(
        select(Vehicle.vehicle_type).where(Vehicle.id == trip.vehicle_id)
    )
    st = await destination(session, trip.vehicle_id, vehicle_type or "", station_id)
    origin: Point | None = None
    if trip.last_lon is not None and trip.last_lat is not None:
        origin = (trip.last_lon, trip.last_lat)
    else:
        origin = await positions.vehicle_position(session, trip.vehicle_id)
    return Plan(st.id, st.name, await _route(session, origin, st), None)


async def check_off_route(
    session: AsyncSession, trip: Trip, lon: float, lat: float, at: datetime
) -> None:
    """Đo khoảng cách tới Tuyến gợi ý; xa hơn 100 m liên tục quá 60 giây thì Lệch tuyến."""
    if trip.off_route or trip.suggested_route is None:
        return
    point = func.ST_GeogFromText(f"SRID=4326;POINT({lon} {lat})")
    d = await session.scalar(
        select(func.ST_Distance(Trip.suggested_route, point)).where(Trip.id == trip.id)
    )
    if d is None or float(d) <= OFF_ROUTE_M:
        trip.off_route_since = None
        return
    if trip.off_route_since is None:
        trip.off_route_since = at
    elif at - trip.off_route_since > OFF_ROUTE_AFTER:
        trip.off_route = True
        log.info("trip off route", extra={"trip_id": str(trip.id)})


def bills_by_route(trip: Trip) -> bool:
    """Km tính cước theo Tuyến gợi ý? Gọi sau khi đã đặt `end_station_id`."""
    return (
        trip.suggested_route_m is not None
        and trip.destination_station_id is not None
        and not trip.destination_changed
        and not trip.off_route
        and trip.end_station_id == trip.destination_station_id
    )


async def route_line(session: AsyncSession, trip: Trip) -> list[Point] | None:
    """Toạ độ Tuyến gợi ý đang lưu trên Chuyến (để app vẽ lại khi mở màn Chuyến đang chạy)."""
    if trip.suggested_route is None:
        return None
    raw = await session.scalar(
        select(func.ST_AsGeoJSON(Trip.suggested_route)).where(Trip.id == trip.id)
    )
    if raw is None:
        return None
    return [(float(x), float(y)) for x, y in json.loads(raw)["coordinates"]]
