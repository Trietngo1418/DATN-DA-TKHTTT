"""Endpoint của fleet. Đợt C: thông tin một Xe công khai (mở từ QR, UC08)."""

from fastapi import APIRouter

from app.core.deps import SessionDep
from app.core.errors import AppError
from app.modules.catalog import service as catalog
from app.modules.fleet import service
from app.modules.fleet.schemas import PublicVehicleOut, public_vehicle_out

public = APIRouter(prefix="/public", tags=["fleet"])


@public.get(
    "/vehicles/{code}",
    response_model=PublicVehicleOut,
    summary="Thông tin một Xe theo mã in trên thân",
)
async def public_vehicle(code: str, session: SessionDep) -> PublicVehicleOut:
    row = await service.public_vehicle(session, code.strip().upper())
    if row is None:
        raise AppError(
            "VEHICLE_NOT_FOUND", "vehicle not found", status_code=404, details={"code": code}
        )
    return public_vehicle_out(row, await catalog.station_names(session))
