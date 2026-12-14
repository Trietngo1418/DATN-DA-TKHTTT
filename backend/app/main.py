"""Điểm vào FastAPI: cấu hình, log JSON, lỗi chuẩn và tài liệu OpenAPI ở `/docs`."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, Literal

from fastapi import APIRouter, FastAPI
from fastapi.openapi.utils import get_openapi
from pydantic import BaseModel

from app import internal
from app import mqtt as app_mqtt
from app.core.config import get_settings
from app.core.db import dispose_engine
from app.core.errors import ErrorOut, install_error_handlers
from app.core.logging import RequestContextMiddleware, configure_logging
from app.jobs import registry as job_registry
from app.modules.catalog.router import public as catalog_public
from app.modules.discovery.router import public as discovery_public
from app.modules.fleet.router import public as fleet_public
from app.modules.fleet.router import staff as fleet_staff
from app.modules.simcontrol.router import staff as simcontrol_staff

TITLE = "Hệ thống chia sẻ xe hai bánh UEH"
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
    app.openapi_schema = spec
    return spec


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # MQTT, scheduler, SSE hub khởi động ở đây từ các story sau (AD-1).
    try:
        # Cổng nội bộ cho EMQX, bộ nhận MQTT, lịch chạy (story 3.2); mỗi phần tự bỏ qua khi tắt.
        async with internal.serve(), app_mqtt.run(), job_registry.run():
            yield
    finally:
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
    # API nhân viên (story 3.5). TODO(gộp story 2.1): kiểm vai trò trên từng router.
    for router in (fleet_staff, simcontrol_staff):
        app.include_router(router, prefix="/api/v1")
    app.openapi = lambda: build_openapi(app)  # type: ignore[method-assign]
    return app


app = create_app()
