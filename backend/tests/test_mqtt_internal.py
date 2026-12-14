"""Cổng nội bộ cho EMQX: xác thực Mã thiết bị và ACL theo chủ đề (story 3.2; NFR-14, AD-6)."""

import httpx
import pytest
from fleetutil import KEY, secret_of, vehicle

from app.core.config import get_settings
from app.core.deps import get_session
from app.internal import create_internal_app
from app.modules.fleet import device
from app.seed.catalog import seed_all

TOKEN = "t" * 48
HDR = {"X-Internal-Token": TOKEN}


@pytest.fixture(autouse=True)
def _token(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_TOKEN", TOKEN)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _call(run_db, requests):
    """`requests`: danh sách (đường dẫn, body, header) hoặc hàm nhận Xe N-05, N-06 trả danh sách."""

    async def body(sm):
        await seed_all(sm, KEY)
        a, b = await vehicle(sm, "N-05"), await vehicle(sm, "N-06")
        app = create_internal_app()

        async def session_override():
            async with sm() as s:
                yield s

        app.dependency_overrides[get_session] = session_override
        transport = httpx.ASGITransport(app=app)
        reqs = requests(a, b) if callable(requests) else requests
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return [await client.post(p, json=j, headers=h) for p, j, h in reqs]

    return run_db(body)


def _auth(clientid: str, username: str, password: str):
    body = {"clientid": clientid, "username": username, "password": password}
    return ("/internal/mqtt/auth", body, HDR)


@pytest.mark.req("NFR-14")
def test_xac_thuc_dung_ma_va_khoa_moi_duoc_vao(run_db) -> None:
    rs = _call(
        run_db,
        lambda a, b: [
            _auth(a.device_code, a.device_code, secret_of(a.device_code)),
            # Khóa của xe khác.
            _auth(a.device_code, a.device_code, secret_of(b.device_code)),
            # Mã không có trong CSDL (đúng định dạng, khóa tự tính đúng cách).
            _auth("dev-zzzzzzzzzzzz", "dev-zzzzzzzzzzzz", secret_of("dev-zzzzzzzzzzzz")),
            # Client id khác Mã thiết bị.
            _auth("khac", a.device_code, secret_of(a.device_code)),
            # Không username (ẩn danh).
            _auth("", "", ""),
        ],
    )
    assert [r.status_code for r in rs] == [200] * 5
    assert [r.json()["result"] for r in rs] == ["allow", "deny", "deny", "deny", "deny"]
    assert all(r.json()["is_superuser"] is False for r in rs)


def test_khong_co_hay_sai_token_noi_bo_bi_tu_choi(run_db) -> None:
    body = {"clientid": "x", "username": "x", "password": "x"}
    rs = _call(
        run_db,
        [
            ("/internal/mqtt/auth", body, {}),
            ("/internal/mqtt/auth", body, {"X-Internal-Token": "sai"}),
            ("/internal/mqtt/acl", {"username": "x", "topic": "t", "action": "publish"}, {}),
        ],
    )
    assert [r.status_code for r in rs] == [401, 401, 401]
    assert rs[0].json()["error"]["code"] == "UNAUTHENTICATED"


@pytest.mark.req("NFR-14")
def test_acl_thiet_bi_chi_cham_chu_de_cua_minh(run_db) -> None:
    def reqs(a, b):
        A, B = a.device_code, b.device_code
        cases = [
            (A, device.telemetry_topic(A), "publish"),
            (A, device.ack_topic(A), "publish"),
            (A, device.cmd_topic(A), "subscribe"),
            (A, device.telemetry_topic(B), "publish"),
            (A, device.cmd_topic(B), "subscribe"),
            (A, device.cmd_topic(A), "publish"),
            (A, device.telemetry_topic(A), "subscribe"),
            (A, "v1/dev/+/cmd", "subscribe"),
            (A, "#", "subscribe"),
            (A, "sim/control/fleet", "publish"),
            ("sim", "sim/control/fleet", "publish"),
        ]
        return [
            ("/internal/mqtt/acl", {"username": u, "topic": t, "action": act}, HDR)
            for u, t, act in cases
        ]

    rs = _call(run_db, reqs)
    assert [r.json()["result"] for r in rs] == ["allow"] * 3 + ["deny"] * 8


def test_device_from_topic() -> None:
    assert device.device_from_topic("v1/dev/dev-abcdefabcdef/telemetry") == (
        "dev-abcdefabcdef",
        "telemetry",
    )
    assert device.device_from_topic("v1/dev/khong-hop-le/telemetry") is None
    assert device.device_from_topic("v2/dev/dev-abcdefabcdef/telemetry") is None
    assert device.device_from_topic("sim/control/fleet") is None
