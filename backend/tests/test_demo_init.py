"""Lệnh `demo-init`, `demo-check`: ghép đúng các bước, cờ bỏ bước, mã thoát khi có bước lỗi.

Các bước thật (migrate, seed, huấn luyện, Cảnh báo học máy) đã có test riêng; ở đây chỉ kiểm phần
ghép lệnh. `demo-check` gọi API qua `httpx.MockTransport`, không cần CSDL hay stack chạy thật.
"""

import json

import httpx
import pytest

from app import cli, demo_init


@pytest.fixture
def steps(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    calls: list[str] = []
    monkeypatch.setattr(demo_init, "migrate", lambda: calls.append("migrate"))
    monkeypatch.setattr(demo_init, "seed_trip_count", lambda: 0)
    monkeypatch.setattr(
        cli, "seed_catalog", lambda *, if_empty, sync=False: calls.append(f"catalog {if_empty}")
    )
    monkeypatch.setattr(cli, "seed_accounts", lambda: calls.append("accounts"))

    def trips(count, seed, days, end):  # noqa: ANN001, ANN202
        calls.append(f"trips {count} {days}")
        return 0

    monkeypatch.setattr(cli, "seed_trips", trips)
    monkeypatch.setattr(
        cli, "seed_history", lambda profile, seed, end: calls.append(f"history {profile}")
    )

    async def train(stamp: str) -> list[tuple[str, str, str]]:
        calls.append("train")
        return [(name, f"init-{name}-{stamp}", "succeeded") for name in demo_init.ML_ORDER]

    monkeypatch.setattr(demo_init, "train_all", train)
    return calls


def test_du_sau_buoc_dung_thu_tu(steps: list[str]) -> None:
    assert demo_init.run_init(trips=1000, history=True, models=True) == 0
    assert steps == [
        "migrate",
        "catalog True",
        "accounts",
        "trips 1000 45",
        "history ml",
        "train",
    ]


def test_da_du_chuyen_mau_thi_khong_them(steps: list[str], monkeypatch) -> None:  # noqa: ANN001
    # Mã Chuyến mẫu đổi theo ngày chạy: chạy lại hôm sau không được thêm 1.000 Chuyến nữa.
    monkeypatch.setattr(demo_init, "seed_trip_count", lambda: 1000)
    assert demo_init.run_init(trips=1000, history=False, models=False) == 0
    assert not [s for s in steps if s.startswith("trips")]


def test_co_bo_buoc_qua_cli(steps: list[str]) -> None:
    code = cli.main(["demo-init", "--trips", "0", "--skip-history", "--skip-models"])
    assert code == 0
    assert steps == ["migrate", "catalog True", "accounts"]


def test_mo_hinh_loi_thi_ma_thoat_1(
    steps: list[str], monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    async def train(stamp: str) -> list[tuple[str, str, str]]:
        return [("range", "r", "succeeded"), ("anomaly", "a", "failed")]

    monkeypatch.setattr(demo_init, "train_all", train)
    assert demo_init.run_init(trips=0, history=False, models=True) == 1
    assert "anomaly" in capsys.readouterr().out


def test_chuyen_mau_loi_thi_dung_som(steps: list[str], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cli, "seed_trips", lambda *a: 1)
    assert demo_init.run_init(trips=10, history=True, models=True) == 1
    assert "train" not in steps


# --- demo-check ---------------------------------------------------------------------------------

ONLINE = {"online": True, "connected": 50, "active": {}}


@pytest.fixture
def api(monkeypatch: pytest.MonkeyPatch):  # noqa: ANN201
    """API giả: trạng thái Trình giả lập, mã trả cho từng kịch bản; ghi lại các kịch bản đã gửi."""
    state = {"status": dict(ONLINE), "codes": {"fall": 202, "reset": 202}, "sent": []}

    def handle(req: httpx.Request) -> httpx.Response:
        if req.url.path == "/api/v1/staff/sim/status":
            return httpx.Response(200, json=state["status"])
        if req.url.path == "/api/v1/staff/sim/scenarios":
            body = json.loads(req.content)
            state["sent"].append((body["vehicle_code"], body["scenario"]))
            return httpx.Response(state["codes"][body["scenario"]], json={})
        if req.url.path == "/api/v1/auth/login":
            return httpx.Response(401, json={})
        return httpx.Response(404)

    real = httpx.AsyncClient

    def client(**kw):  # noqa: ANN003, ANN202
        return real(transport=httpx.MockTransport(handle), **kw)

    async def bearer(c: httpx.AsyncClient) -> str:
        return "t"

    async def pick(code: str | None, busy: set[str]) -> tuple[str, str] | None:
        return ("id-1", code or "N-01")

    async def seen(vehicle_id: str, since) -> dict:  # noqa: ANN001
        return {"source": "ml", "status": "new", "severity": "high"}

    monkeypatch.setattr(httpx, "AsyncClient", client)
    monkeypatch.setattr(demo_init, "_bearer", bearer)
    monkeypatch.setattr(demo_init, "_pick_vehicle", pick)
    monkeypatch.setattr(demo_init, "_fall_seen", seen)
    monkeypatch.setattr(demo_init, "READY_WAIT", 0)
    monkeypatch.setattr(demo_init, "POLL_S", 0)
    return state


def _check(code: str | None = None, timeout_s: int = 5) -> int:
    import asyncio

    return asyncio.run(demo_init.run_check(api="http://api", code=code, timeout_s=timeout_s))


def test_dat_thi_gui_do_xe_roi_ve_binh_thuong(api, capsys) -> None:  # noqa: ANN001
    assert _check() == 0
    assert api["sent"] == [("N-01", "fall"), ("N-01", "reset")]
    assert "đạt" in capsys.readouterr().out


def test_trinh_gia_lap_tat_hoac_xe_chua_noi_thi_khong_gui(api, capsys) -> None:  # noqa: ANN001
    api["status"] = {"online": False, "connected": 0}
    assert _check() == 1
    api["status"] = {"online": True, "connected": 0}
    assert _check() == 1
    assert api["sent"] == []
    assert "INTERNAL_API_TOKEN" in capsys.readouterr().err


def test_kich_ban_bi_tu_choi_thi_ma_thoat_1(api) -> None:  # noqa: ANN001
    api["codes"]["fall"] = 503
    assert _check(code="n-05") == 1
    assert api["sent"] == [("N-05", "fall")]


def test_het_gio_van_tra_xe_ve_binh_thuong(api, monkeypatch) -> None:  # noqa: ANN001
    async def never(vehicle_id: str, since) -> None:  # noqa: ANN001
        return None

    monkeypatch.setattr(demo_init, "_fall_seen", never)
    assert _check(timeout_s=0) == 1
    assert api["sent"] == [("N-01", "fall"), ("N-01", "reset")]


def test_khong_jwt_secret_ma_dang_nhap_mau_loi_thi_bao_ro(monkeypatch) -> None:  # noqa: ANN001
    import asyncio

    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "jwt_secret", None)

    async def run() -> None:
        transport = httpx.MockTransport(lambda req: httpx.Response(401, json={}))
        async with httpx.AsyncClient(transport=transport, base_url="http://api") as c:
            await demo_init._bearer(c)

    with pytest.raises(SystemExit, match="JWT_SECRET"):
        asyncio.run(run())
