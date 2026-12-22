"""API Xe bên quản trị (story 5.8, FR-23, FR-28, NFR-11; QT-05, QT-06, QT-07).

Mọi Nhân viên xem danh sách, chi tiết và nhãn QR; chỉ Quản trị viên thêm, sửa, xóa (quyền
`catalog.manage`, Nhân viên vận hành gọi thì 403). Tách tệp riêng khỏi `router.py`, `staff_api.py`
để gộp dễ với các story đang sửa fleet song song.
"""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.deps import SessionDep
from app.core.enums import CampusCode, VehicleStatus, VehicleType
from app.core.permissions import CurrentUser, Perm, require
from app.modules.fleet import vehicles
from app.modules.fleet.vehicle_schemas import (
    VEHICLE_PAGE_MAX,
    VEHICLE_PAGE_SIZE,
    VehicleCreatedOut,
    VehicleDetailOut,
    VehicleIn,
    VehicleMove,
    VehicleMoveOut,
    VehiclePage,
    VehiclePatch,
)

staff = APIRouter(prefix="/staff", tags=["vehicles"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.VEHICLES_VIEW))]
Mover = Annotated[CurrentUser, Depends(require(Perm.FLEET_COMMAND))]
Manager = Annotated[CurrentUser, Depends(require(Perm.CATALOG_MANAGE))]


@staff.get(
    "/vehicles",
    response_model=VehiclePage,
    summary="Danh sách Xe lọc theo Loại xe, trạng thái, pin, Cơ sở, Bãi xe; phân trang",
)
async def list_vehicles(
    session: SessionDep,
    _: Viewer,
    vehicle_type: VehicleType | None = None,
    vehicle_status: Annotated[VehicleStatus | None, Query(alias="status")] = None,
    battery_gte: Annotated[int | None, Query(ge=0, le=100, description="Pin từ (%)")] = None,
    battery_lt: Annotated[
        int | None, Query(ge=1, le=101, description="Pin dưới (%); lọc pin thì bỏ xe đạp")
    ] = None,
    campus: CampusCode | None = None,
    station_id: uuid.UUID | None = None,
    q: Annotated[str | None, Query(max_length=12, description="Tìm theo mã xe")] = None,
    simulated: Annotated[
        bool | None, Query(description="Chỉ xe giả lập (true) hay chỉ xe thật (false)")
    ] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=VEHICLE_PAGE_MAX)] = VEHICLE_PAGE_SIZE,
) -> VehiclePage:
    f = vehicles.VehicleFilter(
        vehicle_type=vehicle_type,
        status=vehicle_status,
        battery_gte=battery_gte,
        battery_lt=battery_lt,
        campus=campus,
        station_id=station_id,
        q=q,
        simulated=simulated,
    )
    async with session.begin():
        return await vehicles.list_vehicles(session, f, page=page, page_size=page_size)


# `GET /staff/vehicles/{id}` là panel xe của bản đồ đội xe (maintenance/panel_api, story 5.3);
# màn chi tiết Xe QT-04 đọc thêm phần quản lý (Mã thiết bị, QR, ngày thêm) ở đường con này.
@staff.get(
    "/vehicles/{vehicle_id}/info",
    response_model=VehicleDetailOut,
    summary="Hồ sơ Xe cho màn chi tiết: Mã thiết bị, link QR, trạng thái, bản tin gần nhất",
)
async def get_vehicle(vehicle_id: uuid.UUID, session: SessionDep, _: Viewer) -> VehicleDetailOut:
    async with session.begin():
        return await vehicles.vehicle_detail(session, vehicle_id)


@staff.get(
    "/vehicles/{vehicle_id}/qr.svg",
    response_class=Response,
    responses={
        200: {
            "content": {"image/svg+xml": {"schema": {"type": "string", "format": "binary"}}},
            "description": "Mã QR dạng SVG",
        }
    },
    summary="Nhãn QR của Xe (PUBLIC_BASE_URL/app/x/<qr_token>) để tải về hoặc in",
)
async def vehicle_qr(
    vehicle_id: uuid.UUID,
    session: SessionDep,
    _: Viewer,
    download: bool = False,
) -> Response:
    async with session.begin():
        code, svg = await vehicles.qr_svg(session, vehicle_id)
    headers = {"Cache-Control": "no-store"}
    if download:
        headers["Content-Disposition"] = f'attachment; filename="qr-{code}.svg"'
    return Response(content=svg, media_type="image/svg+xml", headers=headers)


@staff.post(
    "/vehicles",
    response_model=VehicleCreatedOut,
    status_code=status.HTTP_201_CREATED,
    summary="Thêm Xe: sinh mã QR, Mã thiết bị và khóa bí mật (Xe thật thấy khóa đúng một lần)",
)
async def create_vehicle(session: SessionDep, user: Manager, body: VehicleIn) -> VehicleCreatedOut:
    async with session.begin():
        return await vehicles.create_vehicle(session, user.id, body)


@staff.patch(
    "/vehicles/{vehicle_id}",
    response_model=VehicleDetailOut,
    summary="Sửa mã xe, Loại xe, Bãi xe; Xe đang có Chuyến thì bị chặn",
)
async def update_vehicle(
    vehicle_id: uuid.UUID, session: SessionDep, user: Manager, body: VehiclePatch
) -> VehicleDetailOut:
    async with session.begin():
        return await vehicles.update_vehicle(session, user.id, vehicle_id, body)


@staff.post(
    "/vehicles/{vehicle_id}/move",
    response_model=VehicleMoveOut,
    summary="Ghi vị trí mới của Xe vừa được dời (kéo thả): tới một Bãi xe hoặc một điểm",
)
async def move_vehicle(
    vehicle_id: uuid.UUID, session: SessionDep, user: Mover, body: VehicleMove
) -> VehicleMoveOut:
    async with session.begin():
        return await vehicles.move_vehicle(session, user.id, vehicle_id, body)


@staff.delete(
    "/vehicles/{vehicle_id}",
    response_model=VehicleDetailOut,
    summary="Xóa Xe chưa từng có Chuyến; trả lại Xe vừa xóa",
)
async def delete_vehicle(
    vehicle_id: uuid.UUID, session: SessionDep, user: Manager
) -> VehicleDetailOut:
    async with session.begin():
        return await vehicles.delete_vehicle(session, user.id, vehicle_id)
