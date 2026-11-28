"""Log JSON một dòng có request_id, che mật khẩu, OTP, token (ma trận story 1.3)."""

import json
import logging

import pytest
from fastapi.testclient import TestClient

from app.core.logging import MASK, JsonFormatter, redact
from app.main import create_app


def _format(record: logging.LogRecord) -> dict:
    line = JsonFormatter().format(record)
    assert "\n" not in line
    return json.loads(line)


def test_formatter_ghi_mot_dong_json_va_che_khoa_nhay_cam() -> None:
    record = logging.makeLogRecord(
        {
            "name": "app.accounts",
            "levelno": logging.INFO,
            "levelname": "INFO",
            "msg": "dang nhap",
            "password": "x",
            "OTP": "123456",
            "token": "t",
            "Authorization": "Bearer abc",
            "api_key": "k",
            "body": {"user": {"refresh_token": "r", "phone": "0901"}, "items": [{"secret": "s"}]},
        }
    )
    entry = _format(record)
    assert entry["msg"] == "dang nhap"
    assert entry["level"] == "info"
    for key in ("password", "OTP", "token", "Authorization", "api_key"):
        assert entry[key] == MASK
    assert entry["body"]["user"] == {"refresh_token": MASK, "phone": "0901"}
    assert entry["body"]["items"] == [{"secret": MASK}]
    for raw in ("123456", "Bearer abc", '"r"', '"s"', '"k"'):
        assert raw not in json.dumps(entry)


def test_tat_access_log_cua_uvicorn_va_bo_color_message() -> None:
    create_app()
    assert logging.getLogger("uvicorn.access").disabled
    record = logging.makeLogRecord({"msg": "x", "color_message": "\x1b[36mx\x1b[0m"})
    assert "color_message" not in _format(record)


def test_redact_giu_nguyen_khoa_thuong() -> None:
    assert redact({"phone": "0901", "vehicle_id": 1}) == {"phone": "0901", "vehicle_id": 1}


def test_formatter_co_traceback_khi_loi() -> None:
    try:
        raise ValueError("hong")
    except ValueError:
        import sys

        record = logging.makeLogRecord(
            {"levelname": "ERROR", "msg": "loi", "exc_info": sys.exc_info()}
        )
    entry = _format(record)
    assert "ValueError" in entry["exc"]


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


def test_request_id_dung_lai_khi_hop_le(client: TestClient) -> None:
    res = client.get("/api/v1/health", headers={"X-Request-ID": "abc-123"})
    assert res.headers["x-request-id"] == "abc-123"


@pytest.mark.parametrize("bad", [None, "a" * 65, "co dau cach", "x;y", ""])
def test_request_id_sinh_moi_khi_thieu_hoac_la(client: TestClient, bad: str | None) -> None:
    headers = {"X-Request-ID": bad} if bad is not None else {}
    res = client.get("/api/v1/health", headers=headers)
    rid = res.headers["x-request-id"]
    assert rid != bad
    assert len(rid) == 32 and rid.isalnum()


def test_moi_request_mot_dong_log_khong_query(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.DEBUG, logger="app.request"):
        client.get("/api/v1/health?token=bi-mat", headers={"X-Request-ID": "req-log"})
    records = [r for r in caplog.records if r.name == "app.request"]
    assert len(records) == 1
    entry = _format(records[0])
    assert entry["request_id"] == "req-log"
    assert entry["path"] == "/api/v1/health"
    assert entry["status"] == 200
    assert "bi-mat" not in json.dumps(entry)


def test_che_ca_ten_header_gach_ngang() -> None:
    keys = ("x-api-key", "Proxy-Authorization", "Set-Cookie")
    out = redact({**dict.fromkeys(keys, "v"), "x-trace": "ok"})
    assert out == {**dict.fromkeys(keys, MASK), "x-trace": "ok"}


def test_extra_khong_ghi_de_truong_loi() -> None:
    record = logging.makeLogRecord(
        {"levelname": "ERROR", "msg": "that", "level": "info", "at": "x", "logger": "gia"}
    )
    entry = _format(record)
    assert entry["level"] == "error"
    assert entry["msg"] == "that"
    assert entry["at"] != "x"


def test_loc_bo_dong_exception_trung_cua_uvicorn() -> None:
    from app.core.logging import _drop_uvicorn_asgi_exception

    dup = logging.makeLogRecord({"name": "uvicorn.error", "msg": "Exception in ASGI application\n"})
    keep = logging.makeLogRecord({"name": "uvicorn.error", "msg": "Started server process"})
    assert not _drop_uvicorn_asgi_exception(dup)
    assert _drop_uvicorn_asgi_exception(keep)


def test_healthcheck_chi_ghi_debug(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.DEBUG, logger="app.request"):
        client.get("/api/v1/health")
        client.get("/api/v1/khong-co")
    levels = {r.path: r.levelno for r in caplog.records if r.name == "app.request"}
    assert levels == {"/api/v1/health": logging.DEBUG, "/api/v1/khong-co": logging.INFO}


def test_log_level_tu_env_ap_vao_root(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.core.config import get_settings

    monkeypatch.setenv("LOG_LEVEL", "warning")
    get_settings.cache_clear()
    try:
        create_app()
        assert logging.getLogger().level == logging.WARNING
    finally:
        monkeypatch.delenv("LOG_LEVEL")
        get_settings.cache_clear()
        create_app()
