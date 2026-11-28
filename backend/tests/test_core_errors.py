"""Mọi phản hồi lỗi có dạng {"error": {"code", "message", "details"}} (ma trận story 1.3)."""

import json
import logging

import pytest
from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.errors import AppError
from app.core.logging import JsonFormatter
from app.main import create_app


class LoginIn(BaseModel):
    phone: str
    password: str
    remember: bool


class OkOut(BaseModel):
    ok: bool


def _app() -> FastAPI:
    app = create_app()
    router = APIRouter(prefix="/api/v1/_t", tags=["test"])

    @router.post("/reserve", response_model=OkOut)
    async def reserve() -> OkOut:
        raise AppError(
            "VEHICLE_RESERVED",
            "vehicle already reserved",
            status_code=409,
            details={"vehicle_code": "N-08"},
        )

    @router.post("/login", response_model=OkOut)
    async def login(body: LoginIn) -> OkOut:
        return OkOut(ok=True)

    @router.get("/boom", response_model=OkOut)
    async def boom() -> OkOut:
        raise RuntimeError("secret-xyz")

    app.include_router(router)
    return app


@pytest.fixture
def client() -> TestClient:
    return TestClient(_app(), raise_server_exceptions=False)


def _error(res) -> dict:
    body = res.json()
    assert set(body) == {"error"}
    assert set(body["error"]) == {"code", "message", "details"}
    return body["error"]


def test_loi_nghiep_vu_giu_ma_va_details(client: TestClient) -> None:
    res = client.post("/api/v1/_t/reserve")
    assert res.status_code == 409
    err = _error(res)
    assert err["code"] == "VEHICLE_RESERVED"
    assert err["details"] == {"vehicle_code": "N-08"}


def test_sai_kieu_tra_422_chuan_va_khong_lo_input(client: TestClient) -> None:
    res = client.post(
        "/api/v1/_t/login", json={"phone": "0901", "password": "MatKhau-Bi-Mat", "remember": "x"}
    )
    assert res.status_code == 422
    err = _error(res)
    assert err["code"] == "VALIDATION_FAILED"
    assert err["details"]["fields"] == [{"loc": ["body", "remember"], "type": "bool_parsing"}]
    assert "MatKhau-Bi-Mat" not in res.text
    assert '"x"' not in res.text


def test_thieu_body_cung_la_422_chuan(client: TestClient) -> None:
    res = client.post("/api/v1/_t/login")
    assert res.status_code == 422
    assert _error(res)["code"] == "VALIDATION_FAILED"


def test_route_khong_co_tra_404_chuan(client: TestClient) -> None:
    res = client.get("/api/v1/khong-co")
    assert res.status_code == 404
    assert _error(res)["code"] == "NOT_FOUND"


def test_sai_method_tra_405_chuan_giu_allow(client: TestClient) -> None:
    res = client.delete("/api/v1/health")
    assert res.status_code == 405
    assert _error(res)["code"] == "METHOD_NOT_ALLOWED"
    assert "GET" in res.headers["allow"]


def test_ngoai_le_la_tra_500_khong_lo_chi_tiet(client: TestClient) -> None:
    res = client.get("/api/v1/_t/boom", headers={"X-Request-ID": "req-500"})
    assert res.status_code == 500
    assert _error(res)["code"] == "INTERNAL_ERROR"
    assert "secret-xyz" not in res.text
    assert "Traceback" not in res.text
    assert res.headers["x-request-id"] == "req-500"


def test_ngoai_le_la_ghi_mot_dong_log_error_co_request_id(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.ERROR, logger="app.errors"):
        client.get("/api/v1/_t/boom", headers={"X-Request-ID": "req-boom"})
    records = [r for r in caplog.records if r.name == "app.errors"]
    assert len(records) == 1
    entry = json.loads(JsonFormatter().format(records[0]))
    assert entry["level"] == "error"
    assert entry["request_id"] == "req-boom"
    assert "RuntimeError" in entry["exc"]


def test_ma_loi_phai_screaming_snake() -> None:
    with pytest.raises(ValueError):
        AppError("vehicleReserved")
    with pytest.raises(ValueError):
        AppError("VEHICLE__RESERVED")
    assert AppError("HTTP_409").code == "HTTP_409"


def test_http_exception_giu_detail_dict_va_ma_chuan() -> None:
    from fastapi import HTTPException

    app = create_app()

    @app.get("/_t/a", response_model=OkOut, tags=["test"])
    async def a() -> OkOut:
        raise HTTPException(status_code=403, detail={"reason": "NOT_OWNER"})

    @app.get("/_t/b", response_model=OkOut, tags=["test"])
    async def b() -> OkOut:
        raise HTTPException(status_code=422)

    c = TestClient(app)
    err = _error(c.get("/_t/a"))
    assert err["code"] == "FORBIDDEN"
    assert err["details"] == {"reason": "NOT_OWNER"}
    assert _error(c.get("/_t/b"))["code"] == "VALIDATION_FAILED"


def test_ma_loi_co_xuong_dong_bi_tu_choi() -> None:
    with pytest.raises(ValueError):
        AppError("VEHICLE_RESERVED\n")
