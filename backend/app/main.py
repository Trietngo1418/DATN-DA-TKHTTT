"""Điểm vào FastAPI: cấu hình, log JSON, lỗi chuẩn và tài liệu OpenAPI ở `/docs`."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, FastAPI
from fastapi.openapi.utils import get_openapi
from pydantic import BaseModel

from app import internal
from app import mqtt as app_mqtt
from app.core.audit_api import staff as audit_staff
from app.core.config import get_settings
from app.core.db import dispose_engine
from app.core.enums import enum_schemas
from app.core.errors import ErrorOut, install_error_handlers
from app.core.logging import RequestContextMiddleware, configure_logging
from app.core.media_api import router as media_router
from app.core.permissions import CurrentUser, Perm, require
from app.core.sse import StreamPrincipal, build_stream_router
from app.core.sse import hub as sse_hub
from app.core.sse_events import install_openapi as install_sse_openapi
from app.jobs import registry as job_registry
from app.ml import live as ml_live
from app.ml.api import public as ml_public
from app.ml.api import staff as ml_staff
from app.modules.accounts.router import auth as accounts_auth
from app.modules.accounts.router import me as accounts_me
from app.modules.accounts.staff_accounts_api import staff as staff_accounts_staff
from app.modules.accounts.staff_api import staff as renters_staff
from app.modules.catalog.router import public as catalog_public
from app.modules.catalog.router import staff as catalog_staff
from app.modules.discovery.router import public as discovery_public
from app.modules.fleet.alerts_api import staff as fleet_alerts_staff
from app.modules.fleet.router import public as fleet_public
from app.modules.fleet.router import staff as fleet_commands_staff
from app.modules.fleet.staff_api import staff as fleet_staff
from app.modules.fleet.vehicles_api import staff as vehicles_staff
from app.modules.maintenance import damage_ai
from app.modules.maintenance.jobs_api import staff as maintenance_jobs_staff
from app.modules.maintenance.panel_api import staff as maintenance_panel_staff
from app.modules.maintenance.router import me as maintenance_me
from app.modules.maintenance.router import staff as maintenance_staff
from app.modules.reports.router import monitor_api as reports_monitor
from app.modules.reports.router import staff as reports_staff
from app.modules.simcontrol.router import renter as simcontrol_renter
from app.modules.simcontrol.router import staff as simcontrol_staff
from app.modules.support.chat import me as support_chat
from app.modules.support.router import me as support_me
from app.modules.trips.driving_api import me as driving_me
from app.modules.trips.driving_api import staff as driving_staff
from app.modules.trips.router import me as trips_me
from app.modules.trips.router import staff as trips_staff
from app.modules.wallet import complaint_ai
from app.modules.wallet.router import me as wallet_me
from app.modules.wallet.router import pay as wallet_pay
from app.modules.wallet.router import staff as wallet_staff

TITLE = "Hệ thống chia sẻ xe hai bánh UEH"


async def _stream_principal(
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))],
) -> StreamPrincipal:
    """Luồng SSE theo phiên đăng nhập thật (story 2.1): Bearer hoặc cookie phiên httpOnly.

    EventSource của trình duyệt không đặt được header nhưng gửi cookie cùng nguồn.
    """
    return StreamPrincipal(user_id=user.id, role=user.role.value)


VERSION = "0.1.0"
_SCHEMA_PREFIX = "#/components/schemas/"


class HealthOut(BaseModel):
    status: Literal["ok"]


api_v1 = APIRouter(prefix="/api/v1")


@api_v1.get("/health", response_model=HealthOut, tags=["system"])
async def health() -> HealthOut:
    return HealthOut(status="ok")


def _error_schemas() -> dict[str, Any]:
    schema = ErrorOut.model_json_schema(ref_template=_SCHEMA_PREFIX + "{model}")
    defs = schema.pop("$defs", {})
    return {**defs, "ErrorOut": schema}


def build_openapi(app: FastAPI) -> dict[str, Any]:
    """OpenAPI của app: phản hồi 422 và mọi phản hồi lỗi khác (`default`) đều là `ErrorOut`."""
    if app.openapi_schema:
        return app.openapi_schema
    spec = get_openapi(
        title=app.title,
        version=app.version,
        openapi_version=app.openapi_version,
        summary=app.summary,
        description=app.description,
        routes=app.routes,
        webhooks=app.webhooks.routes,
        tags=app.openapi_tags,
        servers=app.servers,
        terms_of_service=app.terms_of_service,
        contact=app.contact,
        license_info=app.license_info,
        separate_input_output_schemas=app.separate_input_output_schemas,
    )
    error_content = {"application/json": {"schema": {"$ref": _SCHEMA_PREFIX + "ErrorOut"}}}
    for operations in spec.get("paths", {}).values():
        for operation in operations.values():
            responses = operation.setdefault("responses", {})
            if "422" in responses:
                responses["422"] = {"description": "Dữ liệu sai kiểu", "content": error_content}
            # 401/403/404/409/500 cùng dạng; openapi-typescript đọc `default` làm kiểu lỗi.
            responses.setdefault("default", {"description": "Lỗi", "content": error_content})
    schemas = spec.setdefault("components", {}).setdefault("schemas", {})
    schemas.pop("HTTPValidationError", None)
    schemas.pop("ValidationError", None)
    schemas.update(_error_schemas())
    # Mọi bộ mã AD-33 và schema sự kiện SSE (AD-19), kể cả khi chưa endpoint nào dùng.
    for name, enum_schema in enum_schemas().items():
        schemas.setdefault(name, enum_schema)
    install_sse_openapi(spec)
    app.openapi_schema = spec
    return spec


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # MQTT, scheduler, SSE hub khởi động ở đây từ các story sau (AD-1).
    sse_hub.start()
    # AI phân loại khiếu nại chạy nền sau khi Người thuê gửi (story 9.9).
    stop_complaint_ai = complaint_ai.install()
    # AI phân loại ảnh Báo hỏng chạy nền sau khi Người thuê gửi phiếu (story 9.3).
    stop_damage_ai = damage_ai.install()
    # Xe vừa đổ thì học máy chấm ngay, không chờ lượt quét mỗi phút (FR-44).
    stop_fall_watch = ml_live.install()
    try:
        # Cổng nội bộ cho EMQX, bộ nhận MQTT, lịch chạy (story 3.2); mỗi phần tự bỏ qua khi tắt.
        async with internal.serve(), app_mqtt.run(), job_registry.run():
            yield
    finally:
        stop_fall_watch()
        stop_complaint_ai()
        await complaint_ai.shutdown()
        stop_damage_ai()
        await damage_ai.shutdown()
        sse_hub.close()
        # Engine gắn với event loop; đóng pool khi app tắt để loop sau (TestClient mới) tạo lại.
        await dispose_engine()


def create_app() -> FastAPI:
    configure_logging(get_settings().log_level)
    app = FastAPI(title=TITLE, version=VERSION, lifespan=lifespan)
    app.add_middleware(RequestContextMiddleware)
    install_error_handlers(app)
    app.include_router(api_v1)
    # API công khai cho Khách (không token): bản đồ, Bảng giá, Xe theo mã.
    for router in (discovery_public, catalog_public, fleet_public):
        app.include_router(router, prefix="/api/v1")
    # Tài khoản: /auth/* không cần token, /me/* cần token (AD-16).
    app.include_router(accounts_auth, prefix="/api/v1")
    app.include_router(accounts_me, prefix="/api/v1")
    app.include_router(catalog_staff, prefix="/api/v1")
    app.include_router(audit_staff, prefix="/api/v1")
    app.include_router(media_router, prefix="/api/v1")
    app.include_router(wallet_me, prefix="/api/v1")
    app.include_router(trips_me, prefix="/api/v1")
    app.include_router(trips_staff, prefix="/api/v1")
    app.include_router(support_me, prefix="/api/v1")
    app.include_router(wallet_pay, prefix="/api/v1")
    app.include_router(wallet_staff, prefix="/api/v1")
    app.include_router(fleet_staff, prefix="/api/v1")
    app.include_router(reports_staff, prefix="/api/v1")
    app.include_router(reports_monitor, prefix="/api/v1")
    app.include_router(fleet_alerts_staff, prefix="/api/v1")
    app.include_router(renters_staff, prefix="/api/v1")
    app.include_router(vehicles_staff, prefix="/api/v1")
    app.include_router(staff_accounts_staff, prefix="/api/v1")
    app.include_router(maintenance_me, prefix="/api/v1")
    app.include_router(maintenance_staff, prefix="/api/v1")
    app.include_router(maintenance_jobs_staff, prefix="/api/v1")
    app.include_router(maintenance_panel_staff, prefix="/api/v1")
    app.include_router(driving_me, prefix="/api/v1")
    app.include_router(driving_staff, prefix="/api/v1")
    # Luồng SSE theo phiên đăng nhập (AD-19, AD-16).
    app.include_router(build_stream_router(principal=_stream_principal), prefix="/api/v1")
    app.include_router(simcontrol_renter, prefix="/api/v1")
    # API nhân viên của Lệnh xe và Trình giả lập (story 3.5).
    for router in (fleet_commands_staff, simcontrol_staff):
        app.include_router(router, prefix="/api/v1")
    # Học máy: Nguy cơ hỏng, dự báo, Nhóm hành vi, lần chạy mô hình (Epic 11).
    app.include_router(ml_staff, prefix="/api/v1")
    app.include_router(ml_public, prefix="/api/v1")
    app.include_router(support_chat, prefix="/api/v1")
    app.openapi = lambda: build_openapi(app)  # type: ignore[method-assign]
    return app


app = create_app()
