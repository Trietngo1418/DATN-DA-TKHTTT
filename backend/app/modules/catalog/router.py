"""Endpoint của catalog: Bảng giá công khai (FR-06), Bảng giá bên quản trị (FR-35, QT-21),
Bãi xe và vùng bên quản trị (FR-29, FR-30, QT-19, QT-20)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.core import clock
from app.core.config import get_settings
from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog import places, service, tariffs
from app.modules.catalog import settings as system_settings
from app.modules.catalog.schemas import (
    PublicRulesOut,
    SettingsIn,
    SettingsOut,
    StationAdminOut,
    StationIn,
    StationPatch,
    TariffAdminOut,
    TariffIn,
    TariffListOut,
    TariffOut,
    TariffPatch,
    ZoneIn,
    ZoneOut,
    ZonePatch,
)

public = APIRouter(prefix="/public", tags=["catalog"])
staff = APIRouter(prefix="/staff", tags=["catalog"])

# Mọi Nhân viên xem được Bảng giá (FLEET_VIEW có ở cả hai vai trò nhân viên); chỉ Quản trị
# viên thêm, sửa, xóa.
StaffViewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]
TariffManager = Annotated[CurrentUser, Depends(require(Perm.TARIFF_MANAGE))]
SettingsManager = Annotated[CurrentUser, Depends(require(Perm.SETTINGS_MANAGE))]
CatalogManager = Annotated[CurrentUser, Depends(require(Perm.CATALOG_MANAGE))]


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


@public.get("/rules", response_model=PublicRulesOut, summary="Luật thuê công khai")
async def public_rules(session: SessionDep) -> PublicRulesOut:
    s = get_settings()
    return PublicRulesOut(
        min_unlock_balance=s.min_unlock_balance,
        low_battery_pct=s.low_battery_pct,
        fare_warn_pct=s.fare_warn_pct,
        reservation_hold_minutes=await system_settings.get(session, "reservation_hold_minutes"),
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


# --- Bãi xe và vùng (story 6.2): mọi Nhân viên xem, chỉ Quản trị viên thêm, sửa, xóa ----------


@staff.get("/stations", response_model=list[StationAdminOut], summary="Mọi Bãi xe")
async def staff_stations(session: SessionDep, _: StaffViewer) -> list[StationAdminOut]:
    async with session.begin():
        return await places.list_stations(session)


@staff.post(
    "/stations",
    response_model=StationAdminOut,
    status_code=status.HTTP_201_CREATED,
    summary="Thêm Bãi xe trong ranh một Cơ sở",
)
async def create_station(
    session: SessionDep, user: CatalogManager, body: StationIn
) -> StationAdminOut:
    async with session.begin():
        return await places.create_station(session, user.id, body)


@staff.patch("/stations/{station_id}", response_model=StationAdminOut, summary="Sửa Bãi xe")
async def update_station(
    session: SessionDep, user: CatalogManager, station_id: uuid.UUID, body: StationPatch
) -> StationAdminOut:
    async with session.begin():
        return await places.update_station(session, user.id, station_id, body)


@staff.delete(
    "/stations/{station_id}",
    response_model=StationAdminOut,
    summary="Xóa Bãi xe không còn Xe gắn vào, trả lại bãi vừa xóa",
)
async def delete_station(
    session: SessionDep, user: CatalogManager, station_id: uuid.UUID
) -> StationAdminOut:
    async with session.begin():
        return await places.delete_station(session, user.id, station_id)


@staff.get("/zones", response_model=list[ZoneOut], summary="Vùng hoạt động và Vùng cấm đỗ")
async def staff_zones(session: SessionDep, _: StaffViewer) -> list[ZoneOut]:
    async with session.begin():
        return await places.list_zones(session)


@staff.post(
    "/zones",
    response_model=ZoneOut,
    status_code=status.HTTP_201_CREATED,
    summary="Thêm vùng từ một đa giác khép kín",
)
async def create_zone(session: SessionDep, user: CatalogManager, body: ZoneIn) -> ZoneOut:
    async with session.begin():
        return await places.create_zone(session, user.id, body)


@staff.patch("/zones/{zone_id}", response_model=ZoneOut, summary="Đổi tên hoặc vẽ lại vùng")
async def update_zone(
    session: SessionDep, user: CatalogManager, zone_id: uuid.UUID, body: ZonePatch
) -> ZoneOut:
    async with session.begin():
        return await places.update_zone(session, user.id, zone_id, body)


@staff.delete(
    "/zones/{zone_id}", response_model=ZoneOut, summary="Xóa Vùng cấm đỗ, trả lại vùng vừa xóa"
)
async def delete_zone(session: SessionDep, user: CatalogManager, zone_id: uuid.UUID) -> ZoneOut:
    async with session.begin():
        return await places.delete_zone(session, user.id, zone_id)
