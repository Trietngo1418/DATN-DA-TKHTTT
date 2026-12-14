"""Panel xe bên quản trị và nút vào, ra bảo trì (story 5.3 gộp 5.4; FR-24, FR-25, UC27–UC29, QT-02).

`GET /staff/vehicles/{id}`: trạng thái, Chuyến hiện tại, tốc độ, pin, bản tin gần nhất, lệnh
khóa/mở đang chờ, bảo trì kèm lý do chặn, Cảnh báo và Báo hỏng chưa xong. Khóa, mở, còi gọi
`POST /staff/vehicles/{id}/commands` (fleet, story 3.5); `lock_needs_confirm` báo giao diện mở
bước hỏi lại trước khi gửi lệnh khóa (FR-24, AD-8).
`POST /staff/vehicles/{id}/maintenance`: vào hoặc ra bảo trì, trả panel mới.

Panel gom dữ liệu của fleet, trips và maintenance nên đặt ở `maintenance` (đã phụ thuộc fleet và
trips); fleet không import trips (AD-3). Story 5.8 (chi tiết Xe) dùng lại panel này và thêm lịch
sử Chuyến; toàn bộ Báo hỏng của Xe lấy ở `GET /staff/damage-reports?vehicle_id=`.
"""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import SessionDep
from app.core.enums import (
    AlertStatus,
    CampusCode,
    DamageCategory,
    DamageSeverity,
    DamageStatus,
    LockState,
    MaintenanceAction,
    MaintenanceBlock,
    VehicleStatus,
    VehicleType,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.modules.accounts import repo as accounts_repo
from app.modules.catalog import service as catalog
from app.modules.fleet import alerts_api, commands, periods
from app.modules.fleet import status as fleet_status
from app.modules.fleet.models import Vehicle
from app.modules.fleet.router import command_out
from app.modules.fleet.schemas import CommandOut
from app.modules.maintenance import manual, service
from app.modules.trips import repo as trips_repo

staff = APIRouter(prefix="/staff", tags=["fleet"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
Commander = Annotated[CurrentUser, Depends(require(Perm.FLEET_COMMAND))]


class PanelTripOut(BaseModel):
    """Chuyến đang mở của Xe. Không có Cước (Nhân viên vận hành không thấy Cước)."""

    id: uuid.UUID
    renter_id: uuid.UUID
    renter_name: str | None
    started_at: datetime
    return_requested_at: datetime | None = Field(
        description="Lúc yêu cầu Người thuê trả xe vì Báo hỏng nặng"
    )


class PanelMaintenanceOut(BaseModel):
    active: bool = Field(description="Xe đang bảo trì")
    since: datetime | None
    note: str | None = Field(description='Ghi chú lúc vào; "damage:<id>" là do Báo hỏng nặng')
    started_by_name: str | None
    action: MaintenanceAction = Field(description="Việc nút bảo trì sẽ làm: vào hoặc ra")
    blocked_reasons: list[MaintenanceBlock] = Field(
        description="Lý do nút bị chặn; rỗng là bấm được"
    )


class PanelDamageOut(BaseModel):
    id: uuid.UUID
    category: DamageCategory
    severity: DamageSeverity | None
    status: DamageStatus
    assignee_name: str | None
    created_at: datetime
    due_at: datetime


class VehiclePanelOut(BaseModel):
    id: uuid.UUID
    code: str = Field(examples=["N-05"])
    vehicle_type: VehicleType
    status: VehicleStatus
    campus: CampusCode
    station_id: uuid.UUID | None
    station_name: str | None
    battery_pct: int
    speed_kmh: float | None = Field(description="Tốc độ trong bản tin gần nhất")
    lock_state: LockState | None
    lon: float | None = Field(description="Vị trí gần nhất; Xe chưa gửi bản tin thì null")
    lat: float | None
    last_seen_at: datetime | None = Field(description="Lúc nhận bản tin gần nhất")
    is_simulated: bool
    lock_needs_confirm: bool = Field(
        description="Xe đang chạy (mở khóa, chuyển động) hoặc có Chuyến: hỏi lại trước khi khóa"
    )
    trip: PanelTripOut | None
    pending_command: CommandOut | None = Field(description="Lệnh khóa/mở đang chờ xe trả lời")
    maintenance: PanelMaintenanceOut
    alerts: list[alerts_api.AlertOut] = Field(description="Cảnh báo chưa xử lý, mới nhất trước")
    damage_reports: list[PanelDamageOut] = Field(
        description="Báo hỏng chưa xong, nặng trước rồi mới nhất trước"
    )


class MaintenanceIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: MaintenanceAction
    note: str | None = Field(None, max_length=500, description="Lý do vào bảo trì")


async def panel(session: AsyncSession, vehicle_id: uuid.UUID) -> VehiclePanelOut:
    geom = func.ST_GeomFromWKB(func.ST_AsBinary(Vehicle.last_location))
    async with session.begin():
        row = (
            await session.execute(
                select(Vehicle, func.ST_X(geom), func.ST_Y(geom)).where(Vehicle.id == vehicle_id)
            )
        ).first()
        if row is None:
            raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
        v, lon, lat = row
        campuses = await catalog.campus_codes(session)
        stations = await catalog.station_names(session)
        trip = await trips_repo.open_trip_for_vehicle(session, v.id)
        starting = await fleet_status.pending_trip_start(session, v.id)
        period = await periods.current(session, v.id)
        if period is None:
            action, blocked = MaintenanceAction.ENTER, await manual.enter_blockers(session, v.id)
        else:
            action, blocked = MaintenanceAction.EXIT, await manual.exit_blockers(session, v.id)
        pending_id = await commands.pending_locking(session, v.id)
        pending = await commands.command_with_code(session, pending_id) if pending_id else None
        reports = await service.open_reports(session, v.id)
        names = await accounts_repo.names_by_id(
            session,
            {
                i
                for i in (
                    trip.renter_id if trip else None,
                    period.started_by if period else None,
                    *(r.assignee_id for r in reports),
                )
                if i is not None
            },
        )
    open_alerts = await alerts_api.search(
        session,
        statuses=[AlertStatus.NEW, AlertStatus.IN_PROGRESS],
        vehicle_id=vehicle_id,
        page_size=50,
    )
    return VehiclePanelOut(
        id=v.id,
        code=v.code,
        vehicle_type=VehicleType(v.vehicle_type),
        status=VehicleStatus(v.status),
        campus=CampusCode(campuses[v.campus_id]),
        station_id=v.station_id,
        station_name=stations.get(str(v.station_id)) if v.station_id else None,
        battery_pct=v.battery_pct,
        speed_kmh=v.speed_kmh,
        lock_state=LockState(v.lock_state) if v.lock_state else None,
        lon=lon,
        lat=lat,
        last_seen_at=v.last_seen_at,
        is_simulated=v.is_simulated,
        lock_needs_confirm=fleet_status.is_moving(v, trip is not None or starting),
        trip=PanelTripOut(
            id=trip.id,
            renter_id=trip.renter_id,
            renter_name=names.get(trip.renter_id),
            started_at=trip.started_at,
            return_requested_at=trip.return_requested_at,
        )
        if trip
        else None,
        pending_command=command_out(*pending) if pending else None,
        maintenance=PanelMaintenanceOut(
            active=period is not None,
            since=period.started_at if period else None,
            note=period.note if period else None,
            started_by_name=names.get(period.started_by) if period and period.started_by else None,
            action=action,
            blocked_reasons=blocked,
        ),
        alerts=open_alerts.items,
        damage_reports=[
            PanelDamageOut(
                id=r.id,
                category=DamageCategory(r.category),
                severity=DamageSeverity(r.severity) if r.severity else None,
                status=DamageStatus(r.status),
                assignee_name=names.get(r.assignee_id) if r.assignee_id else None,
                created_at=r.created_at,
                due_at=service.due_at(r),
            )
            for r in reports
        ],
    )


@staff.get(
    "/vehicles/{vehicle_id}",
    response_model=VehiclePanelOut,
    summary="Panel xe: trạng thái, Chuyến, bản tin gần nhất, lệnh chờ, bảo trì, Cảnh báo, Báo hỏng",
)
async def vehicle_panel(vehicle_id: uuid.UUID, session: SessionDep, _: Viewer) -> VehiclePanelOut:
    return await panel(session, vehicle_id)


@staff.post(
    "/vehicles/{vehicle_id}/maintenance",
    response_model=VehiclePanelOut,
    tags=["maintenance"],
    summary="Vào hoặc ra bảo trì; bị chặn kèm lý do (409 MAINTENANCE_BLOCKED); trả panel mới",
)
async def set_vehicle_maintenance(
    vehicle_id: uuid.UUID, body: MaintenanceIn, session: SessionDep, user: Commander
) -> VehiclePanelOut:
    async with session.begin():
        await manual.apply(session, vehicle_id, body.action, by=user.id, note=body.note)
    return await panel(session, vehicle_id)
