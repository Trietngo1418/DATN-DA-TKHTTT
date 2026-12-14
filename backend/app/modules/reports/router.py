"""API báo cáo: `/staff/reports/*` (FR-36, FR-37). Doanh thu chỉ Quản trị viên (NFR-09)."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.core.deps import SessionDep
from app.core.enums import VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.reports import revenue as rev
from app.modules.reports import xlsx

staff = APIRouter(prefix="/staff/reports", tags=["reports"])
Revenuer = Annotated[CurrentUser, Depends(require(Perm.REPORTS_REVENUE))]
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


class RevenueDayOut(BaseModel):
    day: date
    by_type: dict[VehicleType, int] = Field(description="Doanh thu sau hoàn theo Loại xe (đồng)")
    total: int
    previous_total: int = Field(description="Ngày cùng vị trí trong kỳ trước")


class RevenueTypeOut(BaseModel):
    vehicle_type: VehicleType
    trips: int
    fares: int
    refunds: int
    revenue: int
    usable_vehicles: int = Field(description="Xe dùng được lúc xem (K1)")
    per_vehicle_day: int = Field(description="K11: doanh thu sau hoàn ÷ xe dùng được ÷ ngày")


class RevenueOut(BaseModel):
    start: date
    end: date
    vehicle_type: VehicleType | None
    fares: int = Field(description="Tổng Cước của Chuyến kết thúc trong kỳ, kể cả Nợ cước")
    refunds: int = Field(description="Tổng tiền hoàn ghi nhận trong kỳ")
    total: int = Field(description="Doanh thu sau hoàn = fares − refunds (AD-13)")
    previous_total: int
    refund_rate: float = Field(description="Tiền hoàn ÷ tổng Cước")
    pending_complaints: int
    days: list[RevenueDayOut]
    by_type: list[RevenueTypeOut]


Start = Annotated[date, Query(description="Ngày đầu kỳ (giờ Việt Nam)")]
End = Annotated[date, Query(description="Ngày cuối kỳ, tính cả ngày này")]


async def _report(
    session: SessionDep, start: date, end: date, vehicle_type: VehicleType | None
) -> rev.Revenue:
    p = rev.period(start, end)
    async with session.begin():
        return await rev.revenue(session, p, vehicle_type)


@staff.get("/revenue", response_model=RevenueOut, summary="Doanh thu sau hoàn theo ngày và Loại xe")
async def revenue(
    session: SessionDep,
    _: Revenuer,
    start: Start,
    end: End,
    vehicle_type: VehicleType | None = None,
) -> RevenueOut:
    r = await _report(session, start, end, vehicle_type)
    return RevenueOut(
        start=r.period.start,
        end=r.period.end,
        vehicle_type=r.vehicle_type,
        fares=r.fares,
        refunds=r.refunds,
        total=r.total,
        previous_total=r.previous_total,
        refund_rate=r.refund_rate,
        pending_complaints=r.pending_complaints,
        days=[
            RevenueDayOut(
                day=d.day,
                by_type={VehicleType(k): v for k, v in d.by_type.items()},
                total=d.total,
                previous_total=d.previous_total,
            )
            for d in r.days
        ],
        by_type=[
            RevenueTypeOut(
                vehicle_type=VehicleType(t.vehicle_type),
                trips=t.trips,
                fares=t.fares,
                refunds=t.refunds,
                revenue=t.revenue,
                usable_vehicles=t.usable_vehicles,
                per_vehicle_day=t.per_vehicle_day,
            )
            for t in r.by_type
        ],
    )


@staff.get(
    "/revenue.xlsx",
    response_class=Response,
    responses={200: {"content": {XLSX: {"schema": {"type": "string", "format": "binary"}}}}},
    summary="Xuất Chuyến và doanh thu của kỳ ra Excel (FR-37)",
)
async def revenue_xlsx(
    session: SessionDep,
    _: Revenuer,
    start: Start,
    end: End,
    vehicle_type: VehicleType | None = None,
) -> Response:
    p = rev.period(start, end)
    async with session.begin():
        report = await rev.revenue(session, p, vehicle_type)
        trips = await rev.trip_rows(session, p, vehicle_type)
    data = await run_in_threadpool(xlsx.build, report, trips)
    name = f"doanh-thu-{start.isoformat()}-{end.isoformat()}.xlsx"
    return Response(
        content=data,
        media_type=XLSX,
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
