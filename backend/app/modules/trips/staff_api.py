"""Chuyến bên quản trị: `GET /staff/trips` (story 5.9, 5.11; FR-53, NFR-11, AD-16).

Nhân viên vận hành và Quản trị viên xem mọi Chuyến; chỉ Quản trị viên thấy Cước. Router chọn schema
theo `user.has(Perm.TRIPS_FARE)`: body của nhân viên không có trường `fare` (bỏ hẳn, không null).
File riêng khỏi `router.py` (luồng thuê xe của Người thuê) để hai phía sửa không đụng nhau.
"""

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from pydantic import AwareDatetime

from app.core.deps import SessionDep
from app.core.enums import VehicleType, ViolationStatus
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.modules.trips import repo
from app.modules.trips.schemas import AdminTripPage, AdminTripRow, StaffTripPage, StaffTripRow

staff = APIRouter(prefix="/staff", tags=["trips"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.TRIPS_VIEW))]

PAGE_SIZE = 20
PAGE_MAX = 50


def _staff_row(r: repo.StaffTripRow) -> StaffTripRow:
    t = r.trip
    return StaffTripRow(
        id=t.id,
        renter_id=t.renter_id,
        renter_email=r.renter_email,
        renter_kind=r.renter_kind,
        vehicle_code=r.vehicle_code,
        vehicle_type=r.vehicle_type,
        started_at=t.started_at,
        ended_at=t.ended_at,
        actual_m=t.actual_m,
        rating=t.rating,
        violation_status=t.violation_status,
        is_seed=t.is_seed,
    )


def _admin_row(r: repo.StaffTripRow) -> AdminTripRow:
    return AdminTripRow(**_staff_row(r).model_dump(), fare=r.trip.fare)


def _check_range(start: datetime | None, end: datetime | None) -> None:
    if start is not None and end is not None and end <= start:
        raise AppError(
            "VALIDATION_FAILED",
            "`to` must be after `from`",
            status_code=422,
            details={"fields": [{"loc": ["query", "to"], "type": "range_inverted"}]},
        )


@staff.get(
    "/trips",
    response_model=AdminTripPage | StaffTripPage,
    summary="Mọi Chuyến, mới bắt đầu trước; lọc thời gian, Loại xe, Người thuê, Cờ vi phạm",
    description="Quản trị viên nhận thêm `fare` ở từng dòng; Nhân viên vận hành không có.",
)
async def list_trips(
    session: SessionDep,
    user: Viewer,
    renter_id: uuid.UUID | None = None,
    vehicle_type: VehicleType | None = None,
    violation_status: ViolationStatus | None = None,
    start: Annotated[AwareDatetime | None, Query(alias="from")] = None,
    end: Annotated[AwareDatetime | None, Query(alias="to")] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=PAGE_MAX)] = PAGE_SIZE,
) -> AdminTripPage | StaffTripPage:
    _check_range(start, end)
    f = repo.StaffTripFilter(
        renter_id=renter_id,
        vehicle_type=vehicle_type.value if vehicle_type else None,
        violation_status=violation_status.value if violation_status else None,
        start=start,
        end=end,
    )
    async with session.begin():
        rows, total = await repo.staff_trips(
            session, f, offset=(page - 1) * page_size, limit=page_size
        )
    if user.has(Perm.TRIPS_FARE):
        return AdminTripPage(
            items=[_admin_row(r) for r in rows],
            total=total,
            page=page,
            page_size=page_size,
        )
    return StaffTripPage(
        items=[_staff_row(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
    )
