"""API báo cáo: `/staff/reports/*` (FR-36, FR-37). Doanh thu chỉ Quản trị viên (NFR-09)."""

from dataclasses import asdict
from datetime import date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from app.core.deps import SessionDep
from app.core.enums import (
    CampusCode,
    ComplaintCategory,
    RenterKind,
    VehicleStatus,
    VehicleType,
)
from app.core.permissions import CurrentUser, Perm, require
from app.modules.reports import behavior as beh
from app.modules.reports import monitor, xlsx
from app.modules.reports import operations as ops
from app.modules.reports import revenue as rev

staff = APIRouter(prefix="/staff/reports", tags=["reports"])
monitor_api = APIRouter(prefix="/staff", tags=["reports"])
Watcher = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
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
    prev_trips: int = Field(description="Kỳ trước cùng độ dài")
    prev_fares: int
    prev_refunds: int
    unlock_fares: int = Field(description="Phần Cước từ phí mở khóa")
    minute_fares: int = Field(description="Phần Cước từ số phút")
    distance_fares: int = Field(description="Phần Cước từ số km")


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
    renters: int = Field(description="Số Người thuê có Chuyến kết thúc trong kỳ")
    prev_renters: int
    prev_days_with_trips: int = Field(description="Số ngày kỳ trước có Chuyến kết thúc")
    prev_comparable: bool = Field(description="Kỳ trước có Chuyến ở ≥ 80% số ngày")
    oldest_pending_at: datetime | None = Field(description="Khiếu nại chờ xét cũ nhất")
    refunded_complaints: int = Field(description="Khiếu nại được hoàn tiền, xét trong kỳ")
    top_refund_category: ComplaintCategory | None
    top_refund_count: int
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
        renters=r.renters,
        prev_renters=r.prev_renters,
        prev_days_with_trips=r.prev_days_with_trips,
        prev_comparable=r.prev_comparable,
        oldest_pending_at=r.oldest_pending_at,
        refunded_complaints=r.refunded_complaints,
        top_refund_category=(
            ComplaintCategory(r.top_refund_category) if r.top_refund_category else None
        ),
        top_refund_count=r.top_refund_count,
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
                prev_trips=t.prev_trips,
                prev_fares=t.prev_fares,
                prev_refunds=t.prev_refunds,
                unlock_fares=t.unlock_fares,
                minute_fares=t.minute_fares,
                distance_fares=t.distance_fares,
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
    prev_trips: int = Field(description="Chuyến của kỳ trước cùng độ dài")


class LotHoursOut(BaseModel):
    by_hour: list[float | None] = Field(
        description="Số Xe đỗ trung bình mỗi giờ, từ 6 đến 21 giờ (16 giá trị)"
    )
    empty_share: float = Field(description="Phần thời gian bãi không còn Xe nào (6–22 giờ)")
    full_share: float = Field(description="Phần thời gian số Xe đỗ từ sức chứa trở lên (6–22 giờ)")


class StationLoadOut(BaseModel):
    station_id: str
    name: str
    campus: CampusCode
    parked: int
    available: int = Field(description="Xe sẵn sàng đang đỗ")
    capacity: int
    load: float = Field(description="Công suất Bãi: parked ÷ capacity")
    hours: LotHoursOut | None = Field(description="Trong kỳ; null khi kỳ chưa có bản tin nào")


class HandlingOut(BaseModel):
    kind: str = Field(description="alert | damage | violation")
    subtype: str = Field(
        description="Cảnh báo: moving_without_trip, out_of_zone, other; "
        "Báo hỏng: major, minor (chưa đặt mức tính là minor); Cờ vi phạm: pending"
    )
    opened: int = Field(description="Việc mở trong kỳ")
    claimed: int
    closed: int
    median_claim_minutes: float | None = Field(description="K10: trung vị phút tới lúc nhận")
    median_close_minutes: float | None = Field(description="K10: trung vị phút tới lúc xong")
    claim_deadline_minutes: int | None = Field(description="Hạn nhận theo bảng K3")
    close_deadline_minutes: int | None = Field(description="Hạn xong theo bảng K3")


class VehicleFlagOut(BaseModel):
    code: str
    vehicle_type: VehicleType
    status: VehicleStatus
    station: str | None
    hours: float | None = Field(description="Giờ ngừng hoặc giờ nằm không")
    failed: int = Field(description="Lần mở khóa hỏng trong 24 giờ")
    tries: int = Field(description="Lần thử mở khóa trong 24 giờ")


class NotRentableOut(BaseModel):
    count: int = Field(description="Xe pin yếu, bảo trì hoặc mất kết nối lúc xem")
    total: int
    down_hours: float = Field(description="Giờ Xe ngừng trong kỳ, theo lịch sử trạng thái")
    longest: VehicleFlagOut | None


class BusiestOut(BaseModel):
    median_vehicles: int = Field(description="Trung vị qua các ngày của đỉnh Xe cùng chạy")
    max_vehicles: int
    hour: int | None = Field(description="Giờ hay có đỉnh nhất")
    fleet: int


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
    handling: list[HandlingOut] = Field(description="K10 theo loại việc, thứ tự cố định")
    prev_days_with_trips: int = Field(description="Số ngày có Chuyến của kỳ trước cùng độ dài")
    prev_comparable: bool = Field(description="Kỳ trước có Chuyến ở ≥ 80% số ngày")
    prev_trips: int
    peak_utilization: dict[str, float] = Field(description="Theo Loại xe, chỉ giờ cao điểm")
    busiest: BusiestOut
    not_rentable: NotRentableOut
    idle: list[VehicleFlagOut] = Field(description="Tối đa 3 Xe nằm không lâu nhất (≥ 48 giờ)")
    idle_count: int
    unlock_failures: list[VehicleFlagOut] = Field(description="Tối đa 3 Xe mở khóa hỏng 24 giờ")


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
                prev_trips=t.prev_trips,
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
                hours=LotHoursOut(**asdict(st.hours)) if st.hours else None,
            )
            for st in r.stations
        ],
        handling=[HandlingOut(**asdict(h)) for h in r.handling],
        prev_days_with_trips=r.prev_days_with_trips,
        prev_comparable=r.prev_comparable,
        prev_trips=r.prev_trips,
        peak_utilization=r.peak_utilization,
        busiest=BusiestOut(**asdict(r.busiest)),
        not_rentable=NotRentableOut(
            count=r.not_rentable.count,
            total=r.not_rentable.total,
            down_hours=r.not_rentable.down_hours,
            longest=_flag(r.not_rentable.longest) if r.not_rentable.longest else None,
        ),
        idle=[_flag(v) for v in r.idle],
        idle_count=r.idle_count,
        unlock_failures=[_flag(v) for v in r.unlock_failures],
    )


def _flag(v: ops.VehicleFlag) -> VehicleFlagOut:
    return VehicleFlagOut(
        code=v.code,
        vehicle_type=VehicleType(v.vehicle_type),
        status=VehicleStatus(v.status),
        station=v.station,
        hours=v.hours,
        failed=v.failed,
        tries=v.tries,
    )


# --- Nhóm hành vi (story 12.5, FR-51, K12) ---------------------------------------------------

BehaviorViewer = Annotated[CurrentUser, Depends(require(Perm.BEHAVIOR_VIEW))]


class BehaviorGroupOut(BaseModel):
    cluster_id: str | None = Field(description='None với nhóm "Khác" (gộp nhóm dưới 5 người)')
    name: str | None = Field(description='Tên đang dùng; None với nhóm "Khác"')
    renamed: bool
    size: int = Field(description="Cỡ nhóm lúc phân cụm")
    renters: int = Field(description="Thành viên có Chuyến khớp bộ lọc")
    trips: int
    revenue: int = Field(description="Tổng Cước (đồng)")
    renter_share: float
    trip_share: float
    revenue_share: float
    trips_per_week: float = Field(description="Chuyến mỗi tuần mỗi người")
    avg_distance_km: float
    inter_campus_share: float = Field(description="Tỉ lệ Chuyến liên cơ sở")
    standout: bool = Field(description="Tỉ trọng Chuyến từ gấp đôi tỉ trọng người")


class BehaviorOut(BaseModel):
    run_id: str | None
    data_start: datetime | None
    data_end: datetime | None
    renters: int
    trips: int
    revenue: int
    groups: list[BehaviorGroupOut]
    unassigned_renters: int = Field(
        0, description="Người có Chuyến trong 30 ngày nhưng dưới 3 Chuyến nên chưa xếp nhóm"
    )
    unassigned_trips: int = Field(0, description="Số Chuyến của những người đó")


@staff.get(
    "/behavior",
    response_model=BehaviorOut,
    summary="Số Người thuê, Chuyến, doanh thu theo Nhóm hành vi (chỉ số tổng hợp)",
)
async def behavior_report(
    session: SessionDep,
    _: BehaviorViewer,
    renter_kind: RenterKind | None = None,
    vehicle_type: VehicleType | None = None,
) -> BehaviorOut:
    async with session.begin():
        r = await beh.behavior(session, renter_kind, vehicle_type)
    return BehaviorOut(
        run_id=r.run_id,
        data_start=r.data_start,
        data_end=r.data_end,
        renters=r.renters,
        trips=r.trips,
        revenue=r.revenue,
        groups=[BehaviorGroupOut(**asdict(g)) for g in r.groups],
        unassigned_renters=r.unassigned_renters,
        unassigned_trips=r.unassigned_trips,
    )


# --- Hàng việc và dải số màn giám sát (story 5.7; K1, K2, K3) --------------------------------


class WorkItemOut(BaseModel):
    kind: str = Field(description="alert | damage | violation")
    id: str
    subtype: str = Field(description="Loại Cảnh báo, mức Báo hỏng, hoặc pending với Cờ vi phạm")
    vehicle_id: str
    vehicle_code: str
    station_name: str | None
    opened_at: datetime
    age_minutes: int
    status: str = Field(description="new | in_progress")
    assignee_name: str | None
    deadline_at: datetime | None = Field(description="Hạn theo bảng K3 (nhận việc hoặc xong)")
    overdue: bool
    urgent: bool = Field(description="Di chuyển khi không có Chuyến hoặc ra khỏi vùng")
    category: str | None = Field(None, description="Loại lỗi của Báo hỏng; Cảnh báo, cờ thì null")
    campus: CampusCode | None = Field(
        None, description="Cơ sở của Xe; web đếm việc theo Cơ sở bằng trường này"
    )


class K1Out(BaseModel):
    campus: CampusCode
    usable: int
    total: int
    need: int = Field(description="Cần ít nhất 90% tổng xe")
    red: bool = Field(description="Dưới 85%")


class K2Out(BaseModel):
    station_id: str
    station_name: str
    campus: CampusCode
    minutes: int | None = Field(description="Phút hết xe liên tục; None khi chưa rõ lúc bắt đầu")
    level: str = Field(description="ok | warn | alert theo ngưỡng cao điểm hay ngoài cao điểm")


class StripOut(BaseModel):
    k1: list[K1Out]
    k2: K2Out | None = Field(description="Bãi hết xe lâu nhất")
    empty_stations: int
    in_peak: bool
    overdue: int = Field(
        description="Việc quá hạn (Cảnh báo, Báo hỏng), cùng hàm đếm với hàng việc"
    )
    oldest_overdue_minutes: int | None


@monitor_api.get(
    "/work-queue",
    response_model=list[WorkItemOut],
    summary="Hàng việc: Cảnh báo, Báo hỏng, Cờ vi phạm có tuổi và hạn",
)
async def work_queue(session: SessionDep, _: Watcher) -> list[WorkItemOut]:
    async with session.begin():
        items = await monitor.work_queue(session)
    return [
        WorkItemOut(
            kind=i.kind,
            id=i.id,
            subtype=i.subtype,
            vehicle_id=i.vehicle_id,
            vehicle_code=i.vehicle_code,
            station_name=i.station_name,
            opened_at=i.opened_at,
            age_minutes=i.age_minutes,
            status=i.status,
            assignee_name=i.assignee_name,
            deadline_at=i.deadline_at,
            overdue=i.overdue,
            urgent=i.urgent,
            category=i.category,
            campus=i.campus,
        )
        for i in items
    ]


@monitor_api.get(
    "/monitor-strip",
    response_model=StripOut,
    summary="Dải số màn giám sát: K1 Xe dùng được, K2 Bãi hết xe, việc quá hạn",
)
async def monitor_strip(session: SessionDep, _: Watcher) -> StripOut:
    async with session.begin():
        s = await monitor.strip(session)
    return StripOut(
        k1=[
            K1Out(campus=k.campus, usable=k.usable, total=k.total, need=k.need, red=k.red)
            for k in s.k1
        ],
        k2=K2Out(
            station_id=s.k2.station_id,
            station_name=s.k2.station_name,
            campus=s.k2.campus,
            minutes=s.k2.minutes,
            level=s.k2.level,
        )
        if s.k2
        else None,
        empty_stations=s.empty_stations,
        in_peak=s.in_peak,
        overdue=s.overdue,
        oldest_overdue_minutes=s.oldest_overdue_minutes,
    )
