"""Lượt chạy khách mô phỏng trên CSDL: từ lúc khách đến tới khi Chuyến đóng và trừ Ví, hết xe thì bỏ
đi, chừa Xe cho khách thật, dừng, nhận lại Chuyến dở, xóa Chuyến, và không lẫn vào báo cáo.

MQTT thay bằng `RecordingPublisher`; `Pump` đóng vai Trình giả lập: ack lệnh, báo Xe tới
bãi đích.
"""

import asyncio
import json
from datetime import timedelta
from zoneinfo import ZoneInfo

import pytest
import test_trip_flow as flow
from authutil import bearer, client_for, make_user
from fleetutil import KEY, ack, telemetry
from sqlalchemy import func, select, update

from app.core import clock, events
from app.core.enums import UserRole
from app.integrations.ai import set_llm
from app.integrations.routing import set_routing
from app.integrations.routing.fake import FakeRouting
from app.modules.accounts.models import UserAccount
from app.modules.fleet import commands, device
from app.modules.fleet.models import DrivingEvent, Vehicle, VehicleCommand
from app.modules.fleet.mqtt import ack_handler, telemetry_handler
from app.modules.simcontrol import mqtt as sim_mqtt
from app.modules.simcontrol import npc
from app.modules.simcontrol import npc_model as model
from app.modules.simcontrol import service as simcontrol
from app.modules.simcontrol.npc import NpcState, RunStatus
from app.modules.simcontrol.npc_marks import is_npc_id
from app.modules.simcontrol.npc_model import NpcScenario
from app.modules.support.models import Notification
from app.modules.trips.models import HelmetCheck, Reservation, Trip, TripPhoto
from app.modules.wallet import service as wallet
from app.modules.wallet.models import Wallet, WalletTxn
from app.seed.catalog import seed_all

NPC = "/api/v1/staff/sim/npc"
KTX, N1, QT, B = "Bãi ký túc xá", "Bãi tòa N1", "Bãi quảng trường", "Bãi cổng chính B"

now_clock = flow.now_clock
rec = flow.rec
fake_routes = flow.fake_routes


class _NoAi:
    def __getattr__(self, name: str):
        raise AssertionError(f"khách mô phỏng gọi AI: {name}")


class _NoBridge:
    def on_connected(self, fn) -> None: ...

    def route(self, *_a) -> None: ...


@pytest.fixture(autouse=True)
def _clean():
    simcontrol.clear_status()
    set_llm(_NoAi())
    yield
    sim_mqtt.uninstall()
    set_llm(None)


def _guest(origin: str = KTX, dest: str = N1, want: str = "e_scooter", **kw) -> model.Arrival:
    base = dict(
        t=6.5,
        origin=origin,
        dest=dest,
        want=want,
        distance_m=400.0,
        walk_u=0.99,
        strict=False,
        aggressiveness=1.0,
        key=f"thử:{origin}:{dest}:{want}",
    )
    return model.Arrival(**{**base, **kw})


async def _setup(sm) -> None:
    await seed_all(sm, KEY)
    sim_mqtt.install(_NoBridge(), sm)
    simcontrol.record_status({"v": 1, "active": {}})


async def _start(monkeypatch, *guests: model.Arrival, **kw) -> npc.Run:
    monkeypatch.setattr(model, "arrivals", lambda code, seed: list(guests))
    moments = kw.pop("moments", [])
    monkeypatch.setattr(model, "driving_events", lambda a, metres, rng: list(moments))
    simcontrol.record_status({"v": 1, "active": {}})
    kw = {"hold_back": 0, "seed": 1, "autorun": False, **kw}
    return await npc.start(NpcScenario.MORNING_RUSH, **kw)


class Pump:
    """Trình giả lập tối giản: xác nhận mọi lệnh; Xe có tuyến thì `arrive` giây sau ở bãi đích."""

    def __init__(self, sm, rec, fc, *, arrive: int = 15, acks: bool = True) -> None:
        self.sm, self.rec, self.fc, self.arrive, self.acks = sm, rec, fc, arrive, acks
        self.seen = 0
        self.riding: dict[str, tuple[str, object]] = {}
        self.lock: dict[str, str] = {}

    async def _bus(self) -> None:
        while events._tasks:
            await asyncio.gather(*list(events._tasks), return_exceptions=True)

    async def step(self, run: npc.Run) -> None:
        await run.tick(wait=True)
        await self._bus()
        while self.seen < len(self.rec.messages):
            msg = self.rec.messages[self.seen]
            self.seen += 1
            if msg.topic == "sim/control/route":
                body = msg.json()
                due = clock.now() + timedelta(seconds=self.arrive)
                self.riding[body["device_code"]] = (body["params"]["to"], due)
            elif msg.topic.endswith("/cmd") and self.acks:
                dev, cmd = msg.topic.split("/")[2], msg.json()
                self.lock[dev] = "locked" if cmd["kind"] == "lock" else "unlocked"
                await ack_handler(self.sm)(
                    device.ack_topic(dev), ack(cmd["cmd_id"], clock.now(), lock=self.lock[dev])
                )
                await self._bus()
        self.fc.advance(timedelta(seconds=1))
        for dev, (to, due) in list(self.riding.items()):
            if clock.now() >= due:
                # Tới nơi rồi vẫn báo vị trí đều đặn như Xe thật.
                self.riding[dev] = (to, clock.now() + timedelta(seconds=10))
                st = run.stations[to]
                body = telemetry(
                    clock.now(), lon=st.lon, lat=st.lat, lock=self.lock.get(dev, "unlocked")
                )
                await telemetry_handler(self.sm)(device.telemetry_topic(dev), body)

    async def until_done(self, run: npc.Run, limit: int = 400) -> None:
        for _ in range(limit):
            if not run.active:
                return
            await self.step(run)
        raise AssertionError(f"chưa xong: {[(n.state, n.vehicle_code) for n in run.npcs]}")


async def _count(sm, model_, *where) -> int:
    async with sm() as s:
        return (
            await s.execute(select(func.count()).select_from(model_).where(*where))
        ).scalar_one()


def _balanced(run: npc.Run) -> bool:
    c = run.count(NpcState.LOST, NpcState.FAILED, NpcState.DONE)
    live = sum(n.state not in npc._ENDED for n in run.npcs)
    return len(run.npcs) == c + live


def test_mot_khach_tu_luc_den_toi_khi_chuyen_dong_va_tru_vi(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        run = await _start(monkeypatch, _guest(), _guest(QT, B, "e_bike", distance_m=9600.0))
        pump = Pump(sm, rec, now_clock)
        for _ in range(400):
            await pump.step(run)
            assert _balanced(run)
            if run.count(NpcState.DONE) == 2:
                break
        run.stop()
        await pump.until_done(run)
        async with sm() as s:
            trips = list((await s.execute(select(Trip).order_by(Trip.started_at))).scalars())
            charges = list(
                (
                    await s.execute(select(WalletTxn).where(WalletTxn.kind == "trip_charge"))
                ).scalars()
            )
            helmet = (await s.execute(select(HelmetCheck))).scalar_one()
            photo = (await s.execute(select(TripPhoto))).scalar_one()
            names = {st.id: st.name for st in run.stations.values()}
        return run, trips, charges, helmet, photo, names

    run, trips, charges, helmet, photo, names = run_db(body)
    assert run.status is RunStatus.DONE and run.served == 2
    assert len(trips) == 2 and all(t.ended_at and t.fare > 0 for t in trips)
    assert {names[t.end_station_id] for t in trips} == {N1, B}
    assert {c.trip_id: c.amount for c in charges} == {t.id: t.fare for t in trips}
    # Xe đạp điện có lượt Ảnh đội mũ ghi thẳng, không có tệp ảnh.
    assert helmet.used_at is not None and photo.deleted_at is not None
    assert photo.media_key.startswith("npc/") and photo.ai_meta == {"npc": True}
    assert not any(t.is_seed for t in trips)
    # Tua nhanh khi thuê, về thường khi trả.
    pace = [(m.json()["code"], m.json()["params"]["factor"]) for m in rec.on("sim/control/pace")]
    assert sorted(f for _, f in pace) == [1, 1, 10, 10]
    kinds = [e.kind for e in run.events]
    assert kinds.count("arrive") == kinds.count("unlock") == kinds.count("return") == 2


def test_het_xe_thi_bo_di_khong_gui_lenh(run_db, now_clock, rec, fake_routes, monkeypatch) -> None:
    async def body(sm):
        await _setup(sm)
        async with sm() as s, s.begin():
            await s.execute(update(Vehicle).values(status="maintenance"))
        run = await _start(monkeypatch, _guest())
        await run.tick(wait=True)
        async with client_for(sm) as c:
            admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
            st = (await c.get(f"{NPC}/runs/current", headers=bearer(admin))).json()
        return run, st, await _count(sm, VehicleCommand)

    run, st, cmds = run_db(body)
    assert run.count(NpcState.LOST) == 1 and cmds == 0
    row = next(r for r in st["stations"] if r["station_name"] == KTX)
    assert (row["arrived"], row["lost"], row["served"], row["available"]) == (1, 1, 0, 0)
    assert [e["kind"] for e in st["events"]] == ["lost", "arrive"]
    assert st["counters"]["lost"] == 1 and st["counters"]["active"] == 0


def test_khong_lay_xe_dang_giu_cho_va_xe_chua_lai_het_thi_di_bo(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        async with sm() as s, s.begin():
            ktx = await s.scalar(select(npc.Station.id).where(npc.Station.name == KTX))
            await s.execute(
                update(Vehicle).where(Vehicle.station_id == ktx).values(status="maintenance")
            )
            cars = list(
                (
                    await s.execute(
                        select(Vehicle)
                        .where(Vehicle.station_id == ktx, Vehicle.vehicle_type == "e_scooter")
                        .order_by(Vehicle.code)
                    )
                ).scalars()
            )[:3]
            for v, status, pin in zip(
                cars, ("reserved", "available", "available"), (99, 90, 60), strict=True
            ):
                v.status, v.battery_pct = status, pin
            held, best, other = (v.code for v in cars)
        # Khách 1 lấy Xe còn lại; khách 2 chịu đi bộ nên sang bãi khác, khách 3 không chịu.
        run = await _start(
            monkeypatch,
            _guest(dest=QT),
            _guest(dest=QT, walk_u=0.0, key="k2"),
            _guest(dest=QT, key="k3"),
            hold_back=1,
        )
        run._sem = asyncio.Semaphore(1)  # ba khách tới cùng lúc: xét lần lượt đúng thứ tự
        for _ in range(20):
            await run.tick(wait=True)
            now_clock.advance(timedelta(seconds=1))
        return run, held, best, other

    run, held, best, other = run_db(body)
    first, second, third = run.npcs
    assert first.vehicle_code == other
    assert second.walked and second.at != KTX and second.vehicle_code not in (None, held, best)
    assert third.state is NpcState.LOST
    t = run.tally[KTX]
    assert (t.arrived, t.walked_away, t.lost) == (3, 1, 1)


def test_xe_khong_xac_nhan_thi_loi_ky_thuat_khong_tinh_la_bo_di(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        run = await _start(monkeypatch, _guest())
        pump = Pump(sm, rec, now_clock, acks=False)
        for _ in range(35):
            await pump.step(run)
        async with sm() as s, s.begin():
            await commands.expire_overdue(s)
        for _ in range(3):
            await pump.step(run)
        return run, await _count(sm, Trip)

    run, trips = run_db(body)
    assert run.count(NpcState.FAILED) == 1 and run.count(NpcState.LOST) == 0 and trips == 0
    assert run.events[-1].kind == "failed"
    # Tài khoản và Xe dùng lại được.
    assert len(run._pool) == npc.ACCOUNTS and not run._claimed


def test_do_xe_thi_nghi_roi_di_tiep_dung_duong(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        run = await _start(
            monkeypatch, _guest(QT, B, "bike", distance_m=9600.0), moments=[(0.1, "fall")]
        )
        pump = Pump(sm, rec, now_clock, arrive=60)
        for _ in range(500):
            await pump.step(run)
            if run.count(NpcState.DONE):
                break
        return run

    run = run_db(body)
    assert run.count(NpcState.DONE) == 1
    topics = [m.topic.removeprefix("sim/control/") for m in rec.messages if "control" in m.topic]
    i = topics.index("fall")
    assert topics[i : i + 4] == ["fall", "reset", "pace", "route"]


def test_mat_tuyen_lien_co_so_thi_doi_bai_co_tuyen_luu_san(
    run_db, now_clock, rec, monkeypatch
) -> None:
    set_routing(FakeRouting(fail=True))

    async def body(sm):
        await _setup(sm)
        run = await _start(monkeypatch, _guest(N1, "Bãi cổng chính A", "bike", distance_m=9000.0))
        for _ in range(3):
            await run.tick(wait=True)
        return run

    try:
        run = run_db(body)
    finally:
        set_routing(None)
    assert run.npcs[0].dest == B and run.npcs[0].command_id is not None


def test_api_khoi_dong_lai_nhan_chuyen_do_ve_bai(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        h = bearer(await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN))
        run = await _start(monkeypatch, _guest())
        pump = Pump(sm, rec, now_clock)
        while not run.count(NpcState.RIDING):
            await pump.step(run)
        npc.shutdown()  # api tắt giữa chừng
        npc.configure(sm)
        pump.riding.clear()
        await npc.recover(sm, autorun=False)
        again = npc.current()
        assert again is not None and again is not run
        await pump.until_done(again)
        await npc.recover(sm, autorun=False)  # nối lại broker lần nữa: không làm gì
        async with client_for(sm) as c:
            st = (await c.get(f"{NPC}/runs/current", headers=h)).json()
        return again, st, npc.current(), await _count(sm, Trip, Trip.ended_at.is_(None))

    again, st, cur, still_open = run_db(body)
    assert cur is again and again.status is RunStatus.DONE and still_open == 0
    assert st["interrupted"] is True and st["scenario"] is None and st["stations"] == []


def test_lenh_duong_bi_lac_thi_gui_lai_va_khong_can_luot_moi(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    """Trình giả lập khởi động lại cùng lúc với api: lệnh đường đầu tiên không ai nghe."""

    async def body(sm):
        await _setup(sm)
        run = await _start(monkeypatch, _guest())
        pump = Pump(sm, rec, now_clock)
        while not run.count(NpcState.RIDING):
            await pump.step(run)
        npc.shutdown()
        npc.configure(sm)
        held = run.npcs[0].vehicle_id
        fresh = await _start(monkeypatch, _guest())
        assert fresh._claimed == {held}  # khách mới không lấy Xe của Chuyến còn dở
        npc.shutdown()
        npc.configure(sm)
        await npc.recover(sm, autorun=False)
        again = npc.current()
        dev = next(iter(pump.riding))
        at = run.stations[run.npcs[0].arrival.origin]
        for _ in range(3):
            await pump.step(again)
        pump.riding.clear()  # lệnh lạc: Xe đứng nguyên ở bãi đi, vẫn báo vị trí
        sent = len([m for m in rec.messages if m.topic == "sim/control/route"])
        for _ in range(6):
            body_ = telemetry(clock.now(), lon=at.lon, lat=at.lat, lock="unlocked")
            await telemetry_handler(sm)(device.telemetry_topic(dev), body_)
            for _ in range(5):
                await pump.step(again)
        resent = len([m for m in rec.messages if m.topic == "sim/control/route"]) - sent
        busy, waiting = npc._busy(), again.pending_adopted()
        await pump.until_done(again)
        return resent, busy, waiting, await _count(sm, Trip, Trip.ended_at.is_(None))

    resent, busy, waiting, still_open = run_db(body)
    assert resent == 1 and waiting == 1 and not busy and still_open == 0


def test_api_bat_dau_dung_va_tu_choi_luot_thu_hai(run_db, now_clock, rec, fake_routes) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        npc.configure(sm)
        admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        h = bearer(admin)
        body = {"scenario": "cao_diem_sang", "seed": 5}
        async with client_for(sm) as c:
            denied = [
                (await c.request(m, NPC + p, headers=bearer(op), json=body)).status_code
                for m, p in (
                    ("GET", "/scenarios"),
                    ("POST", "/runs"),
                    ("GET", "/runs/current"),
                    ("POST", "/runs/current/stop"),
                    ("DELETE", "/trips"),
                )
            ]
            scen = (await c.get(f"{NPC}/scenarios", headers=h)).json()
            idle = (await c.get(f"{NPC}/runs/current", headers=h)).json()
            offline = await c.post(f"{NPC}/runs", json=body, headers=h)
            simcontrol.record_status({"v": 1, "active": {}})
            bad = await c.post(f"{NPC}/runs", json={**body, "pace": 60}, headers=h)
            first = await c.post(f"{NPC}/runs", json=body, headers=h)
            second = await c.post(f"{NPC}/runs", json=body, headers=h)
            wipe = await c.delete(f"{NPC}/trips", headers=h)
            stopped = (await c.post(f"{NPC}/runs/current/stop", headers=h)).json()
        npc.shutdown()
        return denied, scen, idle, offline, bad, first, second, wipe, stopped

    denied, scen, idle, offline, bad, first, second, wipe, stopped = run_db(body)
    assert denied == [403] * 5
    assert [s["code"] for s in scen] == [c.value for c in NpcScenario]
    rush = scen[1]
    assert (rush["start"], rush["end"], rush["minutes"], rush["people"]) == (
        "06:30",
        "07:30",
        6,
        28.0,
    )
    assert all(s["sources"] and any(n["assumed"] for n in s["sources"]) for s in scen)
    assert idle["status"] == "idle" and idle["scenario"] is None and idle["clock"] is None
    assert offline.status_code == 503 and offline.json()["error"]["code"] == "MQTT_UNAVAILABLE"
    assert bad.status_code == 422
    st = first.json()
    assert first.status_code == 202 and st["status"] == "running" and st["clock"] == "06:30"
    assert st["total_minutes"] == 60 and st["pace"] == 10 and st["hold_back"] == 1
    assert st["expected"] == {"total": 28.0, "now": 0.0, "low": 0, "high": 0}
    assert st["expected_lost"]["low"] <= st["expected_lost"]["high"]
    assert len(st["stations"]) == 6 and all(s["available"] > 0 for s in st["stations"])
    assert len(st["curve"]) == 41 and st["curve"][0]["actual"] == 0
    assert st["curve"][1]["actual"] is None
    for r in (second, wipe):
        assert r.status_code == 409 and r.json()["error"]["code"] == "NPC_RUN_ACTIVE"
    assert stopped["status"] == "draining"


def test_dung_thi_khach_dang_di_van_di_het_chuyen(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        run = await _start(monkeypatch, _guest(), _guest(t=7.2, key="sau"))
        pump = Pump(sm, rec, now_clock)
        while not run.count(NpcState.RIDING):
            await pump.step(run)
        run.stop()
        await pump.until_done(run)
        return run, await _count(sm, Trip, Trip.ended_at.is_(None))

    run, still_open = run_db(body)
    assert len(run.npcs) == 1 and run.count(NpcState.DONE) == 1 and still_open == 0


def test_lai_rai_luon_co_nguoi_di_toi_khi_bam_dung(run_db, now_clock, rec, fake_routes) -> None:
    async def body(sm):
        await _setup(sm)
        h = bearer(await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN))
        run = await npc.start(NpcScenario.STEADY, pace=10, seed=4, autorun=False)
        pump = Pump(sm, rec, now_clock, arrive=60)
        riding = []
        for i in range(420):
            await pump.step(run)
            if i > 90:
                riding.append(sum(n.state not in npc._ENDED for n in run.npcs))
        async with client_for(sm) as c:
            st = (await c.get(f"{NPC}/runs/current", headers=h)).json()
        arrived, pace = run.arrived, run.pace
        run.stop()
        await pump.until_done(run)
        async with client_for(sm) as c:
            end = (await c.get(f"{NPC}/runs/current", headers=h)).json()
        return run, riding, st, end, arrived, pace, await _count(sm, Trip, Trip.ended_at.is_(None))

    run, riding, st, end, arrived, pace, still_open = run_db(body)
    assert pace == 1 and run.pace == 10  # dừng thì xe đang đi được tua nhanh về bãi
    assert min(riding) >= 1 and max(riding) <= model.STEADY_HIGH
    assert sum(riding) / len(riding) >= 2.5
    assert st["endless"] and st["status"] == "running" and st["curve"] == []
    c = st["counters"]
    assert c["arrived"] == arrived == c["lost"] + c["failed"] + c["active"] + c["done"]
    assert c["failed"] == 0 and len(run.npcs) < arrived  # khách đã xong được bỏ khỏi bộ nhớ
    assert run.arrived == arrived and end["status"] == "done" and still_open == 0


def test_khach_mo_phong_khong_vao_bao_cao_danh_sach_va_xoa_sach(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    """Báo cáo giống hệt trước và sau; xóa Chuyến mô phỏng không đụng Chuyến và Ví người thật."""

    async def body(sm):
        await _setup(sm)
        real = await make_user(sm, "sv@st.ueh.edu.vn")
        admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        h, hu = bearer(admin), bearer(real)
        await flow._fund(sm, real, 80_000)
        v = await flow._vehicle(sm, "bike")
        lon, lat = await flow._station_of(sm, v)
        day = clock.now().astimezone(ZoneInfo("Asia/Ho_Chi_Minh")).date().isoformat()
        q = {"start": day, "end": day}

        async def seen(c):
            rev = (await c.get("/api/v1/staff/reports/revenue", params=q, headers=h)).json()
            ops = (await c.get("/api/v1/staff/reports/operations", params=q, headers=h)).json()
            ren = (await c.get("/api/v1/staff/renters", headers=h)).json()
            cnt = (await c.get("/api/v1/staff/renters/counts", headers=h)).json()
            keep = ("trips", "by_hour", "peak_hours", "busiest", "peak_utilization", "handling")
            types = [(t["vehicle_type"], t["trips"], t["trip_minutes"]) for t in ops["by_type"]]
            return (
                (rev["total"], rev["fares"], rev["by_type"]),
                {k: ops[k] for k in keep},
                types,
                (ren["total"], [r["email"] for r in ren["items"]]),
                cnt,
            )

        async with client_for(sm) as c:
            await c.post(flow.UNLOCK, json=await flow._go(sm, v), headers=hu)
            await flow._ack_last(sm, rec, v)
            now_clock.advance(timedelta(minutes=5))
            await flow._ping(sm, v, lon, lat)
            await c.post(flow.END, headers=hu)
            await flow._ack_last(sm, rec, v, lock="locked")
            before = await seen(c)

            run = await _start(
                monkeypatch, _guest(), _guest(QT, B, "e_bike", distance_m=9600.0), _guest(N1, QT)
            )
            pump = Pump(sm, rec, now_clock)
            pump.seen = len(rec.messages)
            while run.count(NpcState.DONE) < 3:
                await pump.step(run)
            run.stop()
            await pump.until_done(run)
            async with sm() as s, s.begin():
                mine = (
                    (await s.execute(select(Trip).where(is_npc_id(Trip.renter_id))))
                    .scalars()
                    .first()
                )
                mine.violation_status = "pending"
                s.add(
                    DrivingEvent(
                        vehicle_id=mine.vehicle_id,
                        trip_id=mine.id,
                        kind="hard_brake",
                        source="device",
                        ts=mine.started_at,
                        received_at=mine.started_at,
                        location="SRID=4326;POINT(106.64 10.70)",
                    )
                )
                # Một Chuyến lỗi còn mở: Xe phải được khóa và cho thuê lại.
                stuck = run.npcs[2]
                await s.execute(update(Trip).where(Trip.id == stuck.trip_id).values(ended_at=None))
            npc_trips = await _count(sm, Trip, is_npc_id(Trip.renter_id))
            profile = await c.get(f"/api/v1/staff/renters/{mine.renter_id}", headers=h)
            after = await seen(c)
            npc.shutdown()  # api khởi động lại: màn hình vẫn biết còn Chuyến để xóa
            npc.configure(sm)
            kept = (await c.get(f"{NPC}/runs/current", headers=h)).json()
            sent = len(rec.messages)
            removed = await c.delete(f"{NPC}/trips", headers=h)
            paces = [m.json() for m in rec.messages[sent:] if m.topic == "sim/control/pace"]
            assert (kept["status"], kept["trips_left"]) == ("idle", 3)
            assert (await c.get(f"{NPC}/runs/current", headers=h)).json()["trips_left"] == 0
            # Xe của Chuyến lỗi về tốc độ thường, không để người thuê sau chạy nhanh gấp mười.
            assert [p["params"]["factor"] for p in paces] == [1]
            assert not npc._busy()
            await pump.step(run)
            cleaned = await seen(c)
        async with sm() as s:
            left = {
                m.__tablename__: await _count(sm, m, is_npc_id(col))
                for m, col in (
                    (Trip, Trip.renter_id),
                    (WalletTxn, WalletTxn.user_id),
                    (VehicleCommand, VehicleCommand.requested_by),
                    (HelmetCheck, HelmetCheck.renter_id),
                    (TripPhoto, TripPhoto.renter_id),
                    (Reservation, Reservation.renter_id),
                    (Notification, Notification.recipient_id),
                )
            }
            money = await s.scalar(
                select(func.sum(Wallet.balance + Wallet.debt)).where(is_npc_id(Wallet.user_id))
            )
            keep_accounts = await _count(sm, UserAccount, is_npc_id(UserAccount.id))
            own = (await s.execute(select(Trip))).scalars().all()
            bal = await wallet.balance_of(s, real.id)
            status = await s.scalar(select(Vehicle.status).where(Vehicle.id == stuck.vehicle_id))
        locks = [json.loads(m.payload)["kind"] for m in rec.messages if m.topic.endswith("/cmd")][
            -1
        ]
        return (
            before, after, cleaned, npc_trips, profile, removed, left, money, keep_accounts, own,
            bal, status, locks, real,
        )  # fmt: skip

    (before, after, cleaned, npc_trips, profile, removed, left, money, accounts, own, bal, status,
     last_cmd, real) = run_db(body)  # fmt: skip
    assert npc_trips == 3 and before[1]["trips"] == 1
    assert before == after == cleaned
    assert before[3] == (1, ["sv@st.ueh.edu.vn"]) and before[4]["total"] == 1
    # Mở hồ sơ từ một Chuyến mô phỏng vẫn được.
    assert profile.status_code == 200 and profile.json()["full_name"].startswith("Khách mô phỏng")
    assert removed.json() == {"removed": 3}
    assert set(left.values()) == {0} and money == 0 and accounts == npc.ACCOUNTS
    assert [t.renter_id for t in own] == [real.id]
    assert bal.balance == 80_000 - own[0].fare
    assert last_cmd == "lock" and status == "available"


def test_khoa_npc_tach_khoi_khoa_thuong() -> None:
    assert len({npc.npc_uuid(n) for n in range(1, 41)}) == 40
    assert str(npc.npc_uuid(1)).startswith("5a5a0a9c")


def test_vang_khach_thi_tua_toi_khach_ke_tiep_khong_vuot_qua(
    run_db, now_clock, rec, fake_routes, monkeypatch
) -> None:
    async def body(sm):
        await _setup(sm)
        late = 6.5 + 14 / 60
        run = await _start(monkeypatch, _guest(t=late), _guest(t=7.2, key="sau"))
        last, idle_ticks = run.t(), 0
        while not run.npcs:
            now_clock.advance(timedelta(seconds=1))
            await run.tick(wait=True)
            assert last < run.t()
            # Chưa ai đến thì đồng hồ chưa qua giờ khách; quá tối đa một nhịp chạy thường.
            assert run.t() <= late + run.pace / 3600 + 1e-9
            last = run.t()
            idle_ticks += 1
        # Có khách đang đi: đồng hồ chạy đúng nhịp thường.
        assert run.skipping is False
        skipped = run._skipped
        pump = Pump(sm, rec, now_clock)
        for _ in range(5):
            await pump.step(run)
            assert run._skipped == skipped and run.skipping is False
        npc.shutdown()
        simcontrol.record_status({"v": 1, "active": {}})
        npc.configure(sm)
        slow = await _start(monkeypatch, _guest(t=late), pace=1)
        for _ in range(5):
            now_clock.advance(timedelta(seconds=1))
            await slow.tick(wait=True)
        return idle_ticks, slow

    idle_ticks, slow = run_db(body)
    # 14 phút kịch bản ở ×10 là 84 giây thật; tua lúc vắng còn khoảng 14 giây.
    assert 13 <= idle_ticks <= 16
    assert slow._skipped == 0 and slow.skipping is False
