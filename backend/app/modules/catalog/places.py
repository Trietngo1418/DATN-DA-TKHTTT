"""Quản lý Bãi xe và vẽ vùng bên quản trị (story 6.2, FR-29, FR-30, QT-19, QT-20, AD-5, AD-17).

Bãi xe: tọa độ phải trong ranh Cơ sở, bán kính và sức chứa trong miền (kiểm ở schema); xóa bãi còn
Xe gắn vào thì bị chặn kèm lý do. Vùng: mỗi Loại xe đúng một Vùng hoạt động (vẽ lại được, không
xóa); Vùng cấm đỗ thêm, sửa, xóa tự do. Đa giác không khép kín hoặc tự cắt thì báo vẽ lại. Mọi
thay đổi ghi nhật ký thao tác trong cùng giao dịch. Người gọi mở giao dịch; hàm ở đây không commit.
"""

import json
import uuid
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from typing import Any

from geoalchemy2 import WKTElement
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit
from app.core.enums import ZoneKind
from app.core.errors import AppError
from app.modules.catalog import repo
from app.modules.catalog.models import Station, Zone
from app.modules.catalog.schemas import (
    StationAdminOut,
    StationIn,
    StationPatch,
    ZoneIn,
    ZoneOut,
    ZonePatch,
)

STATION = "station"
ZONE = "zone"


def _field(field: str, kind: str, code: str = "VALIDATION_FAILED", status: int = 422) -> AppError:
    # Cùng dạng lỗi 422 của FastAPI để form đánh dấu đúng ô sai.
    return AppError(
        code,
        f"{field}: {kind}",
        status_code=status,
        details={"fields": [{"loc": ["body", field], "type": kind}]},
    )


@asynccontextmanager
async def _savepoint(session: AsyncSession, on_integrity: AppError) -> AsyncIterator[None]:
    """Savepoint quanh thay đổi: vi phạm ràng buộc thì báo lỗi, giao dịch ngoài vẫn dùng tiếp."""
    try:
        async with session.begin_nested():
            yield
            await session.flush()
    except IntegrityError as exc:
        raise on_integrity from exc


# --- Bãi xe -------------------------------------------------------------------------------------


def _station_out(r: repo.StationAdminRow) -> StationAdminOut:
    return StationAdminOut(
        id=str(r.id),
        campus=r.campus_code,
        name=r.name,
        lon=r.lon,
        lat=r.lat,
        radius_m=r.radius_m,
        capacity=r.capacity,
        docks=r.docks,
    )


def _station_snapshot(r: repo.StationAdminRow) -> dict[str, Any]:
    return {
        "campus": r.campus_code,
        "name": r.name,
        "lon": round(r.lon, 6),
        "lat": round(r.lat, 6),
        "radius_m": r.radius_m,
        "capacity": r.capacity,
    }


async def _station_row(session: AsyncSession, station_id: uuid.UUID) -> repo.StationAdminRow:
    row = await repo.station_admin(session, station_id)
    if row is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    return row


async def _require_inside(
    session: AsyncSession, campus_id: uuid.UUID, lon: float, lat: float
) -> None:
    if not await repo.covers_point(session, campus_id, lon, lat):
        raise _field("location", "outside_campus")


async def list_stations(session: AsyncSession) -> list[StationAdminOut]:
    return [_station_out(r) for r in await repo.list_station_admin(session)]


async def create_station(
    session: AsyncSession, actor: uuid.UUID | None, data: StationIn
) -> StationAdminOut:
    campus_id = await repo.campus_id_of(session, data.campus.value)
    await _require_inside(session, campus_id, data.lon, data.lat)
    row = Station(
        campus_id=campus_id,
        name=data.name.strip(),
        location=repo.point_value(data.lon, data.lat),
        radius_m=data.radius_m,
        capacity=data.capacity,
    )
    async with _savepoint(session, _field("name", "taken", "STATION_NAME_TAKEN", 409)):
        session.add(row)
    out = await _station_row(session, row.id)
    await audit.record(
        session, actor, "station.create", STATION, row.id, None, _station_snapshot(out)
    )
    return _station_out(out)


async def update_station(
    session: AsyncSession, actor: uuid.UUID | None, station_id: uuid.UUID, patch: StationPatch
) -> StationAdminOut:
    row = await repo.get_station(session, station_id)
    if row is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    before = await _station_row(session, station_id)
    changes = patch.model_dump(exclude_none=True)
    location = None
    if "lon" in changes or "lat" in changes:
        lon, lat = changes.get("lon", before.lon), changes.get("lat", before.lat)
        await _require_inside(session, row.campus_id, lon, lat)
        location = repo.point_value(lon, lat)
    # Đổi thuộc tính BÊN TRONG savepoint: `begin_nested()` flush mọi thay đổi đang chờ trước khi
    # mở savepoint, nên trùng tên sẽ rơi vào giao dịch ngoài nếu đổi trước.
    async with _savepoint(session, _field("name", "taken", "STATION_NAME_TAKEN", 409)):
        if location is not None:
            row.location = location
        for key in ("name", "radius_m", "capacity"):
            if key in changes:
                setattr(row, key, changes[key].strip() if key == "name" else changes[key])
    after = await _station_row(session, station_id)
    await audit.record(
        session,
        actor,
        "station.update",
        STATION,
        station_id,
        _station_snapshot(before),
        _station_snapshot(after),
    )
    return _station_out(after)


def _in_use(exc: IntegrityError) -> AppError:
    # Bảng nào còn trỏ tới bãi: asyncpg gắn tên ràng buộc khóa ngoại vào lỗi.
    cause = getattr(exc.orig, "__cause__", None)
    constraint = str(getattr(cause, "constraint_name", "") or "")
    table = getattr(cause, "table_name", None)
    if "vehicle" in constraint:
        return AppError(
            "STATION_HAS_VEHICLES",
            "station still has vehicles",
            status_code=409,
            details={"reason": "vehicles"},
        )
    return AppError(
        "STATION_IN_USE",
        "station still referenced",
        status_code=409,
        details={"constraint": constraint, "table": table},
    )


async def delete_station(
    session: AsyncSession, actor: uuid.UUID | None, station_id: uuid.UUID
) -> StationAdminOut:
    """Xóa bãi cùng Dock sạc của bãi; bãi còn Xe gắn vào thì trả 409 `STATION_HAS_VEHICLES`."""
    row = await repo.get_station(session, station_id)
    if row is None:
        raise AppError("STATION_NOT_FOUND", "station not found", status_code=404)
    before = await _station_row(session, station_id)
    try:
        async with session.begin_nested():
            await repo.delete_docks(session, station_id)
            await session.delete(row)
            await session.flush()
    except IntegrityError as exc:
        raise _in_use(exc) from exc
    await audit.record(
        session, actor, "station.delete", STATION, station_id, _station_snapshot(before), None
    )
    return _station_out(before)


# --- Vùng ---------------------------------------------------------------------------------------


def _ring_wkt(ring: Sequence[tuple[float, float]]) -> str:
    """Vòng ngoài → WKT MultiPolygon một đa giác. Chưa khép kín hay ít hơn 3 đỉnh thì báo vẽ lại."""
    if tuple(ring[0]) != tuple(ring[-1]):
        raise _field("ring", "not_closed", "ZONE_NOT_CLOSED")
    if len({tuple(p) for p in ring}) < 3:
        raise _field("ring", "too_few_points", "ZONE_TOO_FEW_POINTS")
    coords = ", ".join(f"{x} {y}" for x, y in ring)
    return f"MULTIPOLYGON((({coords})))"


async def _checked_area(session: AsyncSession, ring: Sequence[tuple[float, float]]) -> WKTElement:
    wkt = _ring_wkt(ring)
    if await repo.polygon_problem(session, wkt) is not None:
        raise _field("ring", "self_intersects", "ZONE_SELF_INTERSECTS")
    return WKTElement(wkt, srid=4326)


def _zone_out(r: repo.ZoneRow) -> ZoneOut:
    return ZoneOut(
        id=str(r.id),
        name=r.name,
        kind=r.kind,
        vehicle_type=r.vehicle_type,
        area=json.loads(r.geojson),
        points=r.points,
    )


def _zone_snapshot(r: repo.ZoneRow) -> dict[str, Any]:
    return {"name": r.name, "kind": r.kind, "vehicle_type": r.vehicle_type, "points": r.points}


async def _zone_row(session: AsyncSession, zone_id: uuid.UUID) -> repo.ZoneRow:
    row = await repo.zone_row(session, zone_id)
    if row is None:
        raise AppError("ZONE_NOT_FOUND", "zone not found", status_code=404)
    return row


async def list_zones(session: AsyncSession) -> list[ZoneOut]:
    return [_zone_out(r) for r in await repo.list_zones(session)]


async def create_zone(session: AsyncSession, actor: uuid.UUID | None, data: ZoneIn) -> ZoneOut:
    vehicle_type = data.vehicle_type.value if data.vehicle_type else None
    if data.kind is ZoneKind.OPERATING:
        if vehicle_type is None:
            raise _field("vehicle_type", "required")
        if await repo.operating_zone_id(session, vehicle_type) is not None:
            raise _field("vehicle_type", "taken", "ZONE_OPERATING_EXISTS", 409)
    else:
        vehicle_type = None
    row = Zone(
        name=data.name.strip(),
        kind=data.kind.value,
        vehicle_type=vehicle_type,
        area=await _checked_area(session, data.ring),
    )
    async with _savepoint(session, _field("name", "taken", "ZONE_NAME_TAKEN", 409)):
        session.add(row)
    out = await _zone_row(session, row.id)
    await audit.record(session, actor, "zone.create", ZONE, row.id, None, _zone_snapshot(out))
    return _zone_out(out)


async def update_zone(
    session: AsyncSession, actor: uuid.UUID | None, zone_id: uuid.UUID, patch: ZonePatch
) -> ZoneOut:
    row = await repo.get_zone(session, zone_id)
    if row is None:
        raise AppError("ZONE_NOT_FOUND", "zone not found", status_code=404)
    before = await _zone_row(session, zone_id)
    area = await _checked_area(session, patch.ring) if patch.ring is not None else None
    async with _savepoint(session, _field("name", "taken", "ZONE_NAME_TAKEN", 409)):
        if patch.name is not None:
            row.name = patch.name.strip()
        if area is not None:
            row.area = area
    after = await _zone_row(session, zone_id)
    await audit.record(
        session, actor, "zone.update", ZONE, zone_id, _zone_snapshot(before), _zone_snapshot(after)
    )
    return _zone_out(after)


async def delete_zone(
    session: AsyncSession, actor: uuid.UUID | None, zone_id: uuid.UUID
) -> ZoneOut:
    """Chỉ xóa được Vùng cấm đỗ; Vùng hoạt động thì vẽ lại, không xóa (Loại xe phải có vùng)."""
    row = await repo.get_zone(session, zone_id)
    if row is None:
        raise AppError("ZONE_NOT_FOUND", "zone not found", status_code=404)
    if row.kind == ZoneKind.OPERATING.value:
        raise AppError(
            "ZONE_OPERATING_REQUIRED", "operating zone cannot be deleted", status_code=409
        )
    before = await _zone_row(session, zone_id)
    await session.delete(row)
    await session.flush()
    await audit.record(session, actor, "zone.delete", ZONE, zone_id, _zone_snapshot(before), None)
    return _zone_out(before)
