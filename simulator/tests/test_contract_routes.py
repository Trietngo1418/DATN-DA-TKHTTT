import ast
import hashlib
import hmac
import random
import tomllib
from pathlib import Path

import pytest
from conftest import KTX, T0

from sim import contract, geo
from sim.config import Config, ConfigError
from sim.routes import Route

ROOT = Path(__file__).resolve().parents[1]


def test_khoa_bi_mat_la_hmac_sha256_hex_cua_ma_thiet_bi() -> None:
    want = hmac.new(b"k" * 64, b"dev-0123456789ab", hashlib.sha256).hexdigest()
    assert contract.device_secret("k" * 64, "dev-0123456789ab") == want
    assert len(want) == 64


def test_chu_de_va_ack_dung_hop_dong() -> None:
    assert contract.telemetry_topic("dev-a") == "v1/dev/dev-a/telemetry"
    assert contract.ack_topic("dev-a") == "v1/dev/dev-a/ack"
    assert contract.cmd_topic("dev-a") == "v1/dev/dev-a/cmd"
    assert contract.ack_payload("c", "locked", T0) == {
        "v": 1,
        "cmd_id": "c",
        "ok": True,
        "lock": "locked",
        "ts": "2026-01-01T00:00:00.000Z",
    }
    assert contract.parse_cmd(b'{"v":2,"cmd_id":"c","kind":"lock","expires_at":"x"}') is None
    assert (
        contract.parse_cmd(b'{"v":1,"cmd_id":"c","kind":"lock","expires_at":"2026-01-01"}') is None
    )


def test_cau_hinh_doc_tu_moi_truong() -> None:
    env = {"SIM_PROVISION_KEY": "k" * 32, "MQTT_SIM_PASSWORD": "pw"}
    dev = Config.from_env(env)
    assert (dev.mqtt_host, dev.mqtt_port, dev.sim_username) == ("mqtt", 1883, "sim")
    assert (dev.moving_interval_s, dev.parked_interval_s) == (10, 300)
    demo = Config.from_env({**env, "APP_PROFILE": "demo", "SIM_ONLY": "n-01, N-02"})
    assert demo.parked_interval_s == 60 and demo.only == {"N-01", "N-02"}
    with pytest.raises(ConfigError):
        Config.from_env({**env, "SIM_PROVISION_KEY": "short"})
    with pytest.raises(ConfigError):
        Config.from_env({"SIM_PROVISION_KEY": "k" * 32})


def test_tuyen_luu_san_doc_duoc_va_noi_suy_dung(routes) -> None:
    assert len(routes.routes) >= 10
    for r in routes.routes:
        assert r.length_m > 20 and r.types
    r = Route("t", [(106.0, 10.0), (106.001, 10.0)])
    mid, heading = r.at(r.length_m / 2)
    assert mid == pytest.approx((106.0005, 10.0))
    assert heading == pytest.approx(90)
    assert r.at(10_000)[0] == (106.001, 10.0)
    here = (106.0, 10.0005)
    assert r.from_here(here).points[0] == here


def test_chon_tuyen_xuat_phat_gan_xe_theo_loai(routes) -> None:
    rng = random.Random(3)
    picks = {routes.pick(KTX, "e_scooter", rng).name for _ in range(30)}
    assert picks == {"n-ktx-quang-truong", "n-ktx-giang-duong", "n-ktx-n1"}
    far = geo.move(KTX, 0, 5000)
    assert routes.pick(far, "e_scooter", rng) is None
    # Scooter điện không sang Cơ sở khác; xe đạp điện thì đôi khi.
    quang_truong = routes.by_name["n-quang-truong-b"].points[0]
    scooter = {routes.pick(quang_truong, "e_scooter", rng).campus for _ in range(50)}
    ebike = {routes.pick(quang_truong, "e_bike", rng).campus for _ in range(200)}
    assert scooter == {"N"} and ebike == {"N", "*"}


def test_trinh_gia_lap_khong_import_backend_hay_thu_vien_csdl() -> None:
    banned = {"app", "sqlalchemy", "asyncpg", "psycopg", "psycopg2", "alembic", "geoalchemy2"}
    for path in (ROOT / "sim").rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            names = []
            if isinstance(node, ast.Import):
                names = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module:
                names = [node.module]
            for n in names:
                assert n.split(".")[0] not in banned, f"{path.name} import {n}"
    deps = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    assert deps["project"]["dependencies"] == ["paho-mqtt==2.2.0"]
