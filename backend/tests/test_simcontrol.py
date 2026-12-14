"""Danh sách Xe ảo cho Trình giả lập và kiểm thử tích hợp backend ↔ Trình giả lập (story 3.4).

Kiểm thử tích hợp chạy mã Trình giả lập trong một tiến trình riêng (như khi chạy thật, không
import chéo), thay MQTT bằng ống stdin/stdout: backend phát danh sách, Trình giả lập tự tính khóa
và sinh bản tin, backend xác thực từng Xe rồi nhận bản tin qua đúng bộ xử lý của cầu nối MQTT.
"""

import asyncio
import json
import os
import subprocess
import sys
from collections import Counter
from datetime import timedelta
from pathlib import Path

from fleetutil import KEY, api_client, collect_events, vehicle
from sqlalchemy import func, select, update

from app.core import clock
from app.integrations import mqtt as mqtt_port
from app.modules.fleet import device
from app.modules.fleet import service as fleet
from app.modules.fleet.models import Telemetry, Vehicle
from app.modules.fleet.mqtt import telemetry_handler
from app.modules.simcontrol import mqtt as sim_mqtt
from app.modules.simcontrol import service as simcontrol
from app.seed.catalog import seed_all

SIM_DIR = Path(__file__).resolve().parents[2] / "simulator"


class _NoBridge:
    def on_connected(self, fn) -> None:
        self.connected_hook = fn

    def route(self, topic_filter, qos, handler) -> None:
        self.routes = {**getattr(self, "routes", {}), topic_filter: handler}


def test_danh_sach_xe_ao_giu_lai_qos1_du_50_xe_khong_chua_khoa(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        assert await simcontrol.publish_fleet(sm) == 50

    try:
        run_db(body)
    finally:
        mqtt_port.set_publisher(None)
    [m] = rec.on(simcontrol.FLEET_TOPIC)
    assert m.qos == 1 and m.retain
    msg = m.json()
    assert msg["v"] == 1 and len(msg["vehicles"]) == 50
    kinds = Counter(v["vehicle_type"] for v in msg["vehicles"])
    assert set(kinds) == {"e_scooter", "e_bike", "bike"}
    first = msg["vehicles"][0]
    assert set(first) == {"code", "device_code", "vehicle_type", "lat", "lon", "battery_pct"}
    assert all(v["lat"] and v["lon"] for v in msg["vehicles"])
    assert "secret" not in m.payload.decode() and "sha256" not in m.payload.decode()


def test_danh_muc_xe_doi_thi_phat_lai_sau_commit(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)
    bridge = _NoBridge()

    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(bridge, sm)
        try:
            async with sm() as s, s.begin():
                fleet.catalog_changed(s)
                assert rec.on(simcontrol.FLEET_TOPIC) == []
            for _ in range(20):
                if rec.on(simcontrol.FLEET_TOPIC):
                    break
                await asyncio.sleep(0.05)
            assert len(rec.on(simcontrol.FLEET_TOPIC)) == 1
            # Nối (lại) broker cũng phát lại.
            await bridge.connected_hook()
            assert len(rec.on(simcontrol.FLEET_TOPIC)) == 2
            # Giao dịch hủy thì không phát.
            async with sm() as s:
                await s.begin()
                fleet.catalog_changed(s)
                await s.rollback()
            await asyncio.sleep(0.1)
            assert len(rec.on(simcontrol.FLEET_TOPIC)) == 2
        finally:
            sim_mqtt.uninstall()

    try:
        run_db(body)
    finally:
        mqtt_port.set_publisher(None)


_SIM_SCRIPT = r"""
import asyncio, dataclasses, json, sys
from datetime import datetime, timedelta
from sim import contract
from sim.config import Config
from sim.fleet import Fleet
from sim.routes import RouteBook

class Link:
    def __init__(self, loop, **kw):
        self.kw, self.connected, self.out = kw, False, []
    def start(self):
        self.connected = True
        if "on_connect" in self.kw:
            self.kw["on_connect"]()
    def stop(self):
        self.connected = False
    def publish(self, topic, payload, *, qos=0):
        self.out.append([topic, payload])
        return True

async def main():
    msg = json.loads(sys.stdin.read())
    key = sys.argv[1]
    now = [datetime.fromisoformat(msg["at"])]
    cfg = dataclasses.replace(
        Config.from_env({"SIM_PROVISION_KEY": key, "MQTT_SIM_PASSWORD": "x"}),
        connect_stagger_s=0, seed=1,
    )
    f = Fleet(cfg, RouteBook.load(), clock=lambda: now[0], device_link=Link, control_link=Link)
    f._loop = asyncio.get_running_loop()
    f.apply_fleet(msg)
    await f._start_pending()
    f.tick(now[0])
    # Mở khóa một Xe mỗi Loại rồi cho chạy 30 giây.
    done = set()
    for code, v in f.vehicles.items():
        if v.vehicle_type not in done:
            done.add(v.vehicle_type)
            exp = contract.iso(now[0] + timedelta(seconds=30))
            f.links[code].kw["on_cmd"](contract.encode(
                {"v": 1, "cmd_id": "u-" + code, "kind": "unlock", "expires_at": exp}))
    for _ in range(30):
        now[0] += timedelta(seconds=1)
        f.tick(now[0])
    out = [
        {"code": c, "device_code": l.kw["device_code"], "secret": l.kw["secret"], "out": l.out}
        for c, l in f.links.items()
    ]
    sys.stdout.write("\n" + json.dumps(out) + "\n")

asyncio.run(main())
"""


def test_tich_hop_trinh_gia_lap_ca_ba_loai_xe_vao_csdl_du_truong(run_db, fake_clock) -> None:
    async def published(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            return await simcontrol.fleet_message(s)

    msg = run_db(published)
    proc = subprocess.run(
        [sys.executable, "-c", _SIM_SCRIPT, KEY],
        cwd=SIM_DIR,
        input=json.dumps(msg),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
        env={**os.environ, "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8"},
    )
    assert proc.returncode == 0, proc.stderr
    # Dòng cuối là kết quả; các dòng trước là log JSON của Trình giả lập.
    sims = json.loads(proc.stdout.strip().splitlines()[-1])
    assert len(sims) == 50

    async def body(sm):
        handle = telemetry_handler(sm)
        acks = 0
        with collect_events() as got:
            for d in sims:
                async with sm() as s:
                    assert await device.authenticate_device(
                        s,
                        clientid=d["device_code"],
                        username=d["device_code"],
                        password=d["secret"],
                    )
                for topic, payload in d["out"]:
                    assert device.device_from_topic(topic)[0] == d["device_code"]
                    if topic.endswith("/ack"):
                        acks += 1
                        continue
                    await handle(topic, json.dumps(payload).encode())
        assert acks == 3
        received = [p["code"] for n, p in got if n == "fleet.telemetry_received"]
        assert set(received) == {d["code"] for d in sims}

        async with sm() as s:
            rows = (
                await s.execute(
                    select(
                        Vehicle.vehicle_type,
                        Telemetry.lock_state,
                        Telemetry.speed_kmh,
                        Telemetry.accel_z,
                        Telemetry.tilt_deg,
                        Telemetry.battery_pct,
                        func.ST_Y(func.ST_GeomFromWKB(func.ST_AsBinary(Telemetry.location))),
                    ).join(Vehicle, Vehicle.id == Telemetry.vehicle_id)
                )
            ).all()
        by_type: dict[str, list] = {}
        for r in rows:
            by_type.setdefault(r[0], []).append(r)
        assert set(by_type) == {"e_scooter", "e_bike", "bike"}
        for kind, rs in by_type.items():
            for r in rs:
                assert r[1] in ("locked", "unlocked") and r[3] and r[4] is not None and r[6]
                assert (r[5] is None) == (kind == "bike")
            # Xe được mở khóa của mỗi Loại đã chạy và gửi bản tin 10 giây một lần.
            assert any(r[1] == "unlocked" and r[2] > 2 for r in rs)

        async with sm() as s:
            seen = await s.scalar(select(func.count()).where(Vehicle.last_seen_at.is_not(None)))
        assert seen == 50

    run_db(body)


def test_kich_ban_publish_sim_control_chi_xe_ao_dung_loai(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        n05 = (await vehicle(sm, "N-05")).device_code
        async with api_client(sm, as_admin=True) as client:
            r = await client.post(
                "/api/v1/staff/sim/scenarios",
                json={"vehicle_code": "n-05", "scenario": "battery_drop", "battery_pct": 12},
            )
            assert r.status_code == 202, r.text
            out = r.json()
            assert out["topic"] == "sim/control/battery_drop" and out["params"] == {
                "battery_pct": 12
            }
            [m] = rec.on("sim/control/battery_drop")
            assert m.qos == 1 and not m.retain
            assert m.json() == {
                "v": 1,
                "id": out["id"],
                "at": clock.now().isoformat(),
                "code": "N-05",
                "device_code": n05,
                "params": {"battery_pct": 12},
            }
            for scenario in ("route", "hard_brake", "hard_accel", "fall", "disconnect"):
                r = await client.post(
                    "/api/v1/staff/sim/scenarios",
                    json={"vehicle_code": "N-05", "scenario": scenario, "seconds": 60},
                )
                assert r.status_code == 202
                assert rec.on(f"sim/control/{scenario}")
            assert rec.on("sim/control/disconnect")[0].json()["params"] == {"seconds": 60}
            assert rec.on("sim/control/fall")[0].json()["params"] == {}

            bike = await s_code_of_type(sm, "bike")
            r = await client.post(
                "/api/v1/staff/sim/scenarios",
                json={"vehicle_code": bike, "scenario": "battery_drop"},
            )
            assert r.status_code == 422
            assert r.json()["error"]["code"] == "SCENARIO_NOT_APPLICABLE"
            r = await client.post(
                "/api/v1/staff/sim/scenarios", json={"vehicle_code": "X-99", "scenario": "fall"}
            )
            assert r.status_code == 404
            r = await client.post(
                "/api/v1/staff/sim/scenarios", json={"vehicle_code": "N-05", "scenario": "nuke"}
            )
            assert r.status_code == 422

            async with sm() as s, s.begin():
                await s.execute(
                    update(Vehicle).where(Vehicle.code == "N-06").values(is_simulated=False)
                )
            r = await client.post(
                "/api/v1/staff/sim/scenarios", json={"vehicle_code": "N-06", "scenario": "fall"}
            )
            assert r.status_code == 409
            assert r.json()["error"]["code"] == "VEHICLE_NOT_SIMULATED"

            rec.connected = False
            r = await client.post(
                "/api/v1/staff/sim/scenarios", json={"vehicle_code": "N-05", "scenario": "fall"}
            )
            assert r.status_code == 503

    try:
        run_db(body)
    finally:
        mqtt_port.set_publisher(None)


async def s_code_of_type(sm, kind: str) -> str:
    async with sm() as s:
        return await s.scalar(
            select(Vehicle.code).where(Vehicle.vehicle_type == kind).order_by(Vehicle.code)
        )


def test_trang_thai_trinh_gia_lap_tu_sim_status(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)
    bridge = _NoBridge()

    async def body(sm):
        sim_mqtt.install(bridge, sm)
        try:
            async with api_client(sm, as_admin=True) as client:
                r = await client.get("/api/v1/staff/sim/status")
                assert r.status_code == 200
                assert r.json()["online"] is False and r.json()["last_seen_at"] is None
                status_msg = {
                    "v": 1,
                    "at": "x",
                    "vehicles": 50,
                    "connected": 49,
                    "moving": 2,
                    "active": {"N-03": ["disconnect"]},
                }
                await bridge.routes["sim/status"]("sim/status", json.dumps(status_msg).encode())
                body = (await client.get("/api/v1/staff/sim/status")).json()
                assert body["online"] is True and body["mqtt_connected"] is True
                assert (body["vehicles"], body["connected"], body["moving"]) == (50, 49, 2)
                assert body["active"] == {"N-03": ["disconnect"]}
                # Quá 30 giây không báo: coi như đã tắt.
                fake_clock.advance(timedelta(seconds=31))
                assert (await client.get("/api/v1/staff/sim/status")).json()["online"] is False
                await bridge.routes["sim/status"]("sim/status", b"rac")
        finally:
            sim_mqtt.uninstall()

    try:
        run_db(body)
    finally:
        mqtt_port.set_publisher(None)
