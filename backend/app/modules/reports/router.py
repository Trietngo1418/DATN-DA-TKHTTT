"""API báo cáo: `/staff/reports/*` (FR-36, FR-37). Doanh thu chỉ Quản trị viên (NFR-09)."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.core.deps import SessionDep
from app.core.enums import CampusCode, VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.reports import operations as ops
from app.modules.reports import revenue as rev
from app.modules.reports import xlsx

staff = APIRouter(prefix="/staff/reports", tags=["reports"])
Revenuer = Annotated[CurrentUser, Depends(require(Perm.REPORTS_REVENUE))]
Operator = Annotated[CurrentUser, Depends(require(Perm.REPORTS_OPS))]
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


class TypeOpsOut(BaseModel):
    vehicle_type: VehicleType
    trips: int
    vehicles: int
    usable_vehicles: int = Field(description="Xe dùng được lúc xem (K1)")
    trips_per_vehicle_day: float = Field(description="K8: Chuyến ÷ Xe dùng được ÷ ngày")
    trip_minutes: int
    available_minutes: int = Field(description="Phút Xe không bảo trì, không mất kết nối")
    utilization: float = Field(description="K9: trip_minutes ÷ available_minutes")


class StationLoadOut(BaseModel):
    station_id: str
    name: str
    campus: CampusCode
    parked: int
    available: int = Field(description="Xe sẵn sàng đang đỗ")
    capacity: int
    load: float = Field(description="Công suất Bãi: parked ÷ capacity")


class OperationsOut(BaseModel):
    start: date
    end: date
    campus: CampusCode | None
    vehicle_type: VehicleType | None
    trips: int
    by_hour: list[float] = Field(description="24 giá trị: Chuyến trung bình mỗi ngày theo giờ")
    by_hour_last_week: list[float] = Field(description="Cùng các thứ của tuần trước")
    peak_hours: list[int] = Field(description="Giờ có số Chuyến từ 80% giờ cao nhất")
    usable_at_peak: int | None = Field(description="K1 lúc cao điểm: Xe dùng được")
    vehicles_at_peak: int | None
    by_type: list[TypeOpsOut]
    stations: list[StationLoadOut]


@staff.get(
    "/operations",
    response_model=OperationsOut,
    summary="Thống kê vận hành theo kỳ, Cơ sở, Loại xe (không có doanh thu)",
)
async def operations(
    session: SessionDep,
    _: Operator,
    start: Start,
    end: End,
    campus: CampusCode | None = None,
    vehicle_type: VehicleType | None = None,
) -> OperationsOut:
    p = rev.period(start, end)
    f = ops.Filters(campus=campus, vehicle_type=vehicle_type)
    async with session.begin():
        r = await ops.operations(session, p, f)
    return OperationsOut(
        start=p.start,
        end=p.end,
        campus=campus,
        vehicle_type=vehicle_type,
        trips=r.trips,
        by_hour=r.by_hour,
        by_hour_last_week=r.by_hour_last_week,
        peak_hours=r.peak_hours,
        usable_at_peak=r.usable_at_peak,
        vehicles_at_peak=r.vehicles_at_peak,
        by_type=[
            TypeOpsOut(
                vehicle_type=VehicleType(t.vehicle_type),
                trips=t.trips,
                vehicles=t.vehicles,
                usable_vehicles=t.usable_vehicles,
                trips_per_vehicle_day=t.trips_per_vehicle_day,
                trip_minutes=t.trip_minutes,
                available_minutes=t.available_minutes,
                utilization=t.utilization,
            )
            for t in r.by_type
        ],
        stations=[
            StationLoadOut(
                station_id=st.station_id,
                name=st.name,
                campus=CampusCode(st.campus),
                parked=st.parked,
                available=st.available,
                capacity=st.capacity,
                load=st.load,
            )
            for st in r.stations
        ],
    )
