"""NFR-17: /docs, /openapi.json tự sinh; mọi endpoint có response_model và tag; CLI export."""

import json
from pathlib import Path

import pytest
from fastapi import APIRouter
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app import cli
from app.main import app, build_openapi, create_app
from app.modules.reports.router import XLSX


@pytest.mark.req("NFR-17")
def test_docs_va_openapi_mo_duoc() -> None:
    client = TestClient(app)
    assert client.get("/docs").status_code == 200
    res = client.get("/openapi.json")
    assert res.status_code == 200
    assert "/api/v1/health" in res.json()["paths"]


def test_moi_endpoint_co_response_model_va_tag() -> None:
    # Kiểm trên tài liệu OpenAPI: FastAPI 0.165 bọc router con bằng lớp nội bộ, không còn
    # duyệt APIRoute từ app.routes được. response_model hiện ra thành schema của phản hồi 2xx.
    operations = [
        (f"{method.upper()} {path}", op)
        for path, ops in app.openapi()["paths"].items()
        for method, op in ops.items()
    ]
    assert operations
    missing = [
        name
        for name, op in operations
        if not op.get("tags")
        or not any(
            code.startswith("2")
            and (
                resp.get("content", {}).get("application/json", {}).get("schema")
                # Luồng SSE (AD-19): mỗi sự kiện mô tả bằng itemSchema.
                or resp.get("content", {}).get("text/event-stream", {}).get("itemSchema")
                # Tệp xuất Excel (FR-37) khai schema nhị phân.
                or resp.get("content", {}).get(XLSX, {}).get("schema")
                # Ảnh riêng tư (AD-24): GET /media/<khóa> trả JPEG nhị phân.
                or resp.get("content", {}).get("image/jpeg", {}).get("schema")
                # Nhãn QR của Xe (FR-28): SVG tải về hoặc in.
                or resp.get("content", {}).get("image/svg+xml", {}).get("schema")
            )
            for code, resp in op["responses"].items()
        )
    ]
    assert missing == []


def test_phan_hoi_422_tro_vao_error_out() -> None:
    class In(BaseModel):
        n: int

    class Out(BaseModel):
        n: int

    test_app = create_app()
    router = APIRouter(prefix="/api/v1/_t", tags=["test"])

    @router.post("/n", response_model=Out)
    async def echo(body: In) -> Out:
        return Out(n=body.n)

    test_app.include_router(router)
    spec = build_openapi(test_app)
    schema = spec["paths"]["/api/v1/_t/n"]["post"]["responses"]["422"]["content"][
        "application/json"
    ]["schema"]
    assert schema == {"$ref": "#/components/schemas/ErrorOut"}
    schemas = spec["components"]["schemas"]
    assert "HTTPValidationError" not in schemas
    assert {"ErrorOut", "ErrorBody"} <= set(schemas)
    assert "HTTPValidationError" not in json.dumps(spec)


def test_cli_export_openapi_ra_tep(tmp_path) -> None:
    out = tmp_path / "openapi.json"
    assert cli.main(["export-openapi", "--out", str(out)]) == 0
    assert json.loads(out.read_text(encoding="utf-8")) == app.openapi()


def test_cli_export_openapi_ra_stdout(capsys) -> None:
    assert cli.main(["export-openapi"]) == 0
    assert json.loads(capsys.readouterr().out)["info"]["title"] == app.title


def test_moi_thao_tac_co_phan_hoi_loi_default() -> None:
    for ops in app.openapi()["paths"].values():
        for op in ops.values():
            schema = op["responses"]["default"]["content"]["application/json"]["schema"]
            assert schema == {"$ref": "#/components/schemas/ErrorOut"}


def test_build_openapi_giu_tag_va_mo_ta_cua_app() -> None:
    test_app = create_app()
    test_app.description = "mo ta"
    test_app.openapi_tags = [{"name": "system", "description": "he thong"}]
    test_app.openapi_schema = None
    spec = build_openapi(test_app)
    assert spec["info"]["description"] == "mo ta"
    assert spec["tags"] == [{"name": "system", "description": "he thong"}]


def test_cli_export_tao_thu_muc_dich(tmp_path) -> None:
    out = tmp_path / "chua-co" / "openapi.json"
    assert cli.main(["export-openapi", "--out", str(out)]) == 0
    assert out.exists()


def test_openapi_cua_web_khop_backend() -> None:
    """`web/openapi.json` (nguồn của kiểu API frontend) phải khớp OpenAPI hiện tại của backend.

    Lệch thì chạy `npm run gen:api` ở web/ rồi commit cả openapi.json lẫn src/api/schema.d.ts.
    """
    web_spec = Path(__file__).resolve().parents[2] / "web" / "openapi.json"
    assert json.loads(web_spec.read_text(encoding="utf-8")) == create_app().openapi()
