"""Endpoint của catalog. Đợt C: Bảng giá công khai cho Khách (FR-06, FR-35)."""

from fastapi import APIRouter

from app.core import clock
from app.core.deps import SessionDep
from app.modules.catalog import service
from app.modules.catalog.schemas import TariffListOut, TariffOut

public = APIRouter(prefix="/public", tags=["catalog"])


@public.get("/tariffs", response_model=TariffListOut, summary="Bảng giá đang hiệu lực")
async def public_tariffs(session: SessionDep) -> TariffListOut:
    rows = await service.current_tariffs(session, clock.now())
    return TariffListOut(
        items=[
            TariffOut(
                renter_kind=r.renter_kind,
                vehicle_type=r.vehicle_type,
                unlock_fee=r.unlock_fee,
                per_minute=r.per_minute,
                per_km=r.per_km,
                effective_from=r.effective_from,
            )
            for r in rows
        ]
    )
