"""Endpoint của catalog: Bảng giá công khai (FR-06) và Bảng giá bên quản trị (FR-35, QT-21)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core import clock
from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog import service, tariffs
from app.modules.catalog import settings as system_settings
from app.modules.catalog.schemas import (
    SettingsIn,
    SettingsOut,
    TariffAdminOut,
    TariffIn,
    TariffListOut,
    TariffOut,
    TariffPatch,
)

public = APIRouter(prefix="/public", tags=["catalog"])
staff = APIRouter(prefix="/staff", tags=["catalog"])

# Mọi Nhân viên xem được Bảng giá (FLEET_VIEW có ở cả hai vai trò nhân viên); chỉ Quản trị
# viên thêm, sửa, xóa.
StaffViewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
TariffManager = Annotated[CurrentUser, Depends(require(Perm.TARIFF_MANAGE))]
SettingsManager = Annotated[CurrentUser, Depends(require(Perm.SETTINGS_MANAGE))]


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


@staff.get("/tariffs", response_model=list[TariffAdminOut], summary="Mọi dòng Bảng giá")
async def staff_tariffs(session: SessionDep, _: StaffViewer) -> list[TariffAdminOut]:
    return await tariffs.list_for_staff(session)


@staff.post(
    "/tariffs",
    response_model=TariffAdminOut,
    status_code=status.HTTP_201_CREATED,
    summary="Thêm dòng giá có ngày hiệu lực ở tương lai",
)
async def create_tariff(session: SessionDep, user: TariffManager, body: TariffIn) -> TariffAdminOut:
    return await tariffs.create(session, user.id, body)


@staff.patch(
    "/tariffs/{tariff_id}",
    response_model=TariffAdminOut,
    summary="Sửa dòng giá chưa hiệu lực",
)
async def update_tariff(
    session: SessionDep, user: TariffManager, tariff_id: uuid.UUID, body: TariffPatch
) -> TariffAdminOut:
    return await tariffs.update(session, user.id, tariff_id, body)


@staff.delete(
    "/tariffs/{tariff_id}",
    response_model=TariffAdminOut,
    summary="Xóa dòng giá chưa hiệu lực, trả lại dòng vừa xóa",
)
async def delete_tariff(
    session: SessionDep, user: TariffManager, tariff_id: uuid.UUID
) -> TariffAdminOut:
    return await tariffs.delete(session, user.id, tariff_id)


@staff.get("/settings", response_model=SettingsOut, summary="Cấu hình hệ thống theo 6 nhóm")
async def get_settings_screen(session: SessionDep, _: SettingsManager) -> SettingsOut:
    return await system_settings.screen(session)


@staff.put("/settings", response_model=SettingsOut, summary="Lưu cấu hình; sai ô nào báo ô đó")
async def put_settings(session: SessionDep, user: SettingsManager, body: SettingsIn) -> SettingsOut:
    return await system_settings.save(session, dict(body.values), user.id)
