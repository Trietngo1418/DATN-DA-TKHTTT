"""Màn giả lập một chạm (21/12): Xe ảo của Chuyến tự chạy tới bãi đích người thuê chọn, kịch bản
chạy tới một bãi, tua nhanh (km vẫn cộng đủ), danh sách Xe ảo cho màn."""

import asyncio
from datetime import timedelta

import pytest
import test_trip_flow as flow
from authutil import bearer, client_for, make_user
from fleetutil import KEY, api_client
from geoalchemy2 import WKTElement
from sqlalchemy import select, update
from test_trip_flow import (
    CURRENT,
    DEST,
    UNLOCK,
    _ack_last,
    _fund,
    _ping,
    _station_of,
    _two_stations,
    _vehicle,
)

from app.core import clock
from app.core.enums import UserRole
from app.modules.catalog import repo as catalog_repo
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import mqtt as sim_mqtt
from app.modules.simcontrol import service as simcontrol
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

SCENARIOS = "/api/v1/staff/sim/scenarios"

# Dùng lại fixture của luồng Chuyến (đồng hồ giờ thật, MQTT ghi lại, tìm đường giả).
now_clock = flow.now_clock
rec = flow.rec
fake_routes = flow.fake_routes


@pytest.fixture(autouse=True)
def _clean_sim_state():
    simcontrol.clear_status()
    yield
    simcontrol.clear_status()


class _NoBridge:
    def on_connected(self, fn) -> None:
        self.connected_hook = fn

    def route(self, topic_filter, qos, handler) -> None:
        pass


async def _routes_sent(rec, n: int) -> list[dict]:
    """Chờ handler sau commit (chạy thành task) gửi đủ `n` kịch bản route."""
    for _ in range(100):
        got = [m.json() for m in rec.on("sim/control/route")]
        if len(got) >= n:
            return got
        await asyncio.sleep(0.02)
    return [m.json() for m in rec.on("sim/control/route")]


def test_xe_ao_cua_chuyen_tu_chay_toi_bai_dich_va_bai_moi_khi_doi(
    run_db, now_clock, rec, fake_routes
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            hu = bearer(u)
            await _fund(sm, u, 50_000)
            _, here, _ = await _two_stations(sm)
            async with sm() as s:
                rows = await catalog_repo.list_stations(s)
                # Đi sang Cơ sở khác thì cảnh 3D không có đường: Xe tự chạy tới bãi đích.
                v = (
                    await s.execute(
                        select(Vehicle)
                        .where(
                            Vehicle.station_id == here.id,
                            Vehicle.vehicle_type == "bike",
                            Vehicle.status == "available",
                        )
                        .limit(1)
                    )
                ).scalar_one()
            there = next(r for r in rows if r.campus_code == "A")
            other = next(r for r in rows if r.campus_code == "B")
            async with client_for(sm) as c:
                await c.post(
                    UNLOCK,
                    json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                    headers=hu,
                )
                await _ack_last(sm, rec, v)
                first = await _routes_sent(rec, 1)
                await c.put(DEST, json={"station_id": str(other.id)}, headers=hu)
                both = await _routes_sent(rec, 2)
            async with api_client(sm, as_admin=True) as admin:
                for to in (other.name, there.name):
                    await admin.post(
                        SCENARIOS,
                        json={"vehicle_code": v.code, "scenario": "route", "to_station": to},
                    )
            clicks = (await _routes_sent(rec, 4))[2:]
        finally:
            sim_mqtt.uninstall()
        return v, there, other, first, both, clicks

    v, there, other, first, both, clicks = run_db(body)
    # Quản trị bấm đúng bãi đích của Chuyến: vẫn đi đường app vẽ; bãi khác thì tuyến lưu sẵn.
    assert clicks[0]["params"]["path"] == both[1]["params"]["path"]
    assert clicks[1]["params"] == {"to": there.name}
    assert [m["params"]["to"] for m in first] == [there.name]
    assert first[0]["code"] == v.code and first[0]["device_code"] == v.device_code
    assert [m["params"]["to"] for m in both] == [there.name, other.name]
    # Kèm đường app vẽ cho Chuyến (Tuyến gợi ý): Xe ảo chạy đúng đường người thuê thấy.
    for m in both:
        path = m["params"]["path"]
        assert len(path) >= 2 and all(len(p) == 2 for p in path)
    assert both[0]["params"]["path"][-1] != both[1]["params"]["path"][-1]


@pytest.mark.parametrize("kind", ["e_scooter", "bike"])
def test_xe_di_trong_co_so_n_dung_yen_cho_nguoi_thue_tu_lai(
    run_db, now_clock, rec, fake_routes, kind
) -> None:
    """Một luồng duy nhất: mở khóa hay đổi điểm đến đều không làm Xe tự chạy tranh với người lái."""

    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            await _fund(sm, u, 50_000)
            v, here, there = await _two_stations(sm)
            async with sm() as s:
                v = (
                    await s.execute(
                        select(Vehicle)
                        .where(
                            Vehicle.station_id == here.id,
                            Vehicle.vehicle_type == kind,
                            Vehicle.status == "available",
                        )
                        .limit(1)
                    )
                ).scalar_one()
            async with client_for(sm) as c:
                await c.post(
                    UNLOCK,
                    json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                    headers=bearer(u),
                )
                await _ack_last(sm, rec, v)
                await asyncio.sleep(0.3)
                held = [m.json() for m in rec.on("sim/control/drive_end")]
                r = await c.put(DEST, json={"station_id": str(here.id)}, headers=bearer(u))
                await asyncio.sleep(0.3)
        finally:
            sim_mqtt.uninstall()
        return v, held, r.status_code

    v, held, changed = run_db(body)
    assert [(m["code"], m["device_code"]) for m in held] == [(v.code, v.device_code)]
    assert changed == 200 and rec.on("sim/control/route") == []
    assert {m.json()["code"] for m in rec.on("sim/control/drive_end")} == {v.code}


def test_nhan_vien_mo_khoa_tu_xa_thi_xe_ao_dung_yen(run_db, now_clock, rec) -> None:
    """Không ai lên xe: Xe ảo không được tự chạy đi rồi mở cảnh báo chạy khi không có chuyến."""

    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            admin = await make_user(sm, "ql@ueh.edu.vn", role=UserRole.ADMIN)
            v, *_ = await _two_stations(sm)
            sent = []
            async with client_for(sm) as c:
                for kind in ("unlock", "lock"):
                    r = await c.post(
                        f"/api/v1/staff/vehicles/{v.id}/commands",
                        json={"kind": kind},
                        headers=bearer(admin),
                    )
                    assert r.status_code < 300, r.text
                    await _ack_last(sm, rec, v)
                    await asyncio.sleep(0.3)
                    sent.append(len(rec.on("sim/control/drive_end")))
        finally:
            sim_mqtt.uninstall()
        return v, sent

    v, sent = run_db(body)
    assert sent == [1, 1]  # mở khóa thì bảo đứng yên, khóa lại thì không cần
    assert rec.on("sim/control/drive_end")[0].json()["code"] == v.code


def test_tuyen_dung_ngoai_bai_thi_xe_van_chay_han_vao_bai(
    run_db, now_clock, rec, fake_routes
) -> None:
    """Tuyến gợi ý bám lòng đường, dừng cách tâm bãi hơn bán kính bãi: Xe vẫn phải vào bãi."""

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _fund(sm, u, 50_000)
        v, _, there = await _two_stations(sm)
        async with client_for(sm) as c:
            await c.post(
                UNLOCK,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=bearer(u),
            )
            await _ack_last(sm, rec, v)
        got = []
        for off in (0.0003, 0.00001):  # khoảng 33 m và 1 m
            line = f"LINESTRING(106.64 10.70, {there.lon + off} {there.lat})"
            async with sm() as s, s.begin():
                await s.execute(update(Trip).values(suggested_route=WKTElement(line, srid=4326)))
            async with sm() as s:
                got.append(await simcontrol._trip_path(s, v.id, there.name))
        return got, there

    (far, near), there = run_db(body)
    assert len(far) == 3 and far[-1] == pytest.approx([there.lon, there.lat], abs=1e-6)
    assert len(near) == 2


def test_mo_khoa_thieu_diem_den_thi_bi_tu_choi_khong_gui_lenh(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            await _fund(sm, u, 50_000)
            v = await _vehicle(sm)
            async with client_for(sm) as c:
                r = await c.post(UNLOCK, json={"vehicle_code": v.code}, headers=bearer(u))
                await asyncio.sleep(0.2)
                assert r.status_code == 422
                assert flow._cmds(rec, v) == []
        finally:
            sim_mqtt.uninstall()

    run_db(body)
    assert rec.on("sim/control/route") == []


def test_chay_toi_bai_tua_nhanh_va_ve_binh_thuong(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        out = []
        async with api_client(sm, as_admin=True) as client:

            async def send(**kw):
                r = await client.post(SCENARIOS, json={"vehicle_code": "N-05", **kw})
                out.append((r.status_code, r.json()))
                return r

            await send(scenario="route", to_station="Bãi tòa N1")
            await send(scenario="route", to_station="Bãi không có")
            await send(scenario="pace")
            fast = simcontrol.pace_of("N-05")
            await send(scenario="pace", pace=1)
            slow = simcontrol.pace_of("N-05")
            await send(scenario="pace", pace=11)
            await send(scenario="pace")
            await send(scenario="reset")
            after_reset = simcontrol.pace_of("N-05")
        simcontrol.clear_status()
        return out, fast, slow, after_reset

    out, fast, slow, after_reset = run_db(body)
    assert out[0][0] == 202 and out[0][1]["params"] == {"to": "Bãi tòa N1"}
    assert out[1][0] == 422 and out[1][1]["error"]["code"] == "NO_ROUTE_TO_STATION"
    assert out[2][0] == 202 and out[2][1]["params"] == {"factor": 10}
    assert out[3][1]["params"] == {"factor": 1}
    assert out[4][0] == 422
    assert (fast, slow, after_reset) == (10, 1, 1)


def test_xe_ao_tua_nhanh_van_cong_du_km(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        sim_mqtt.install(_NoBridge(), sm)
        async with client_for(sm) as c, api_client(sm, as_admin=True) as admin:
            await c.post(UNLOCK, json=await flow._go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            # ~333 m mỗi 10 giây (120 km/h): chạy thường là bước nhảy GPS, bị bỏ.
            now_clock.advance(timedelta(seconds=10))
            await _ping(sm, v, lon, lat + 0.003)
            skipped = (await c.get(CURRENT, headers=hu)).json()["actual_m"]
            r = await admin.post(SCENARIOS, json={"vehicle_code": v.code, "scenario": "pace"})
            assert r.status_code == 202
            for i in range(2, 5):
                now_clock.advance(timedelta(seconds=10))
                await _ping(sm, v, lon, lat + 0.003 * i)
            counted = (await c.get(CURRENT, headers=hu)).json()["actual_m"]
        sim_mqtt.uninstall()
        return skipped, counted

    skipped, counted = run_db(body)
    assert skipped == 0
    assert 950 <= counted <= 1050, counted


def test_danh_sach_xe_ao_chuyen_truoc_kem_bai_dich_chi_quan_tri_vien(
    run_db, now_clock, rec, fake_routes
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _fund(sm, u, 50_000)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        v, _here, there = await _two_stations(sm)
        async with client_for(sm) as c:
            await c.post(
                UNLOCK,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=bearer(u),
            )
            await _ack_last(sm, rec, v)
            denied = await c.get("/api/v1/staff/sim/vehicles", headers=bearer(ops))
            # Xe chạy tới bãi đích: màn hiện bãi theo vị trí, không theo bãi gán.
            async with sm() as s:
                rows_st = await catalog_repo.list_stations(s)
            dst = next(r for r in rows_st if r.id == there.id)
            await _ping(sm, v, dst.lon, dst.lat)
        async with api_client(sm, as_admin=True) as admin:
            rows = (await admin.get("/api/v1/staff/sim/vehicles")).json()
        return v, there, denied, rows

    v, there, denied, rows = run_db(body)
    assert rows[0]["station_name"] == there.name and rows[0]["trip_started_at"]
    assert denied.status_code == 403
    assert rows[0]["code"] == v.code and rows[0]["in_trip"] is True
    assert rows[0]["destination"] == there.name
    assert all(not r["in_trip"] and r["destination"] is None for r in rows[1:])
    assert len(rows) == 50
    assert all(r["battery_pct"] is None for r in rows if r["vehicle_type"] == "bike")
    assert all(r["pace"] == 1 for r in rows)


def test_xe_that_va_chuyen_da_ket_thuc_khong_gui_tuyen(run_db, now_clock, rec, fake_routes) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            await _fund(sm, u, 50_000)
            v, _here, there = await _two_stations(sm)
            async with client_for(sm) as c:
                await c.post(
                    UNLOCK,
                    json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                    headers=bearer(u),
                )
                await _ack_last(sm, rec, v)
            async with sm() as s:
                tid = (await s.execute(select(Trip.id).where(Trip.vehicle_id == v.id))).scalar_one()
                await s.execute(
                    update(Vehicle).where(Vehicle.id == v.id).values(is_simulated=False)
                )
                await s.commit()
            sent = len(rec.on("sim/control/route"))
            real = await simcontrol.route_to_destination(sm, tid)
            async with sm() as s:
                await s.execute(update(Vehicle).where(Vehicle.id == v.id).values(is_simulated=True))
                await s.execute(update(Trip).where(Trip.id == tid).values(ended_at=clock.now()))
                await s.commit()
            ended = await simcontrol.route_to_destination(sm, tid)
        finally:
            sim_mqtt.uninstall()
        return real, ended, sent

    real, ended, sent = run_db(body)
    assert real is None and ended is None
    assert len(rec.on("sim/control/route")) == sent == 0


def _status(now, active: dict) -> None:
    simcontrol.record_status({"v": 1, "vehicles": 50, "active": active}, at=now)


def test_he_so_tua_nhanh_theo_ban_bao_va_lenh_vua_gui(now_clock, rec) -> None:
    rec.connected = True
    now = clock.now()
    # API vừa khởi động lại, chưa gửi lệnh nào: theo bản báo.
    _status(now, {"N-05": ["pace"]})
    assert simcontrol.pace_of("N-05") == 10
    # Vừa tắt tua nhanh nhưng Trình giả lập chưa kịp báo: giữ ×10 trong mốc chờ.
    simcontrol._pace["N-05"] = (1, now)
    assert simcontrol.pace_of("N-05") == 10
    # Hết mốc chờ, bản báo mới không còn pace: về ×1.
    now_clock.advance(timedelta(seconds=25))
    _status(clock.now(), {})
    assert simcontrol.pace_of("N-05") == 1
    # Trình giả lập khởi động lại (bản báo mới không còn pace) sau lệnh bật cũ: tin bản báo.
    simcontrol._pace["N-05"] = (10, clock.now() - timedelta(seconds=60))
    assert simcontrol.pace_of("N-05") == 1
    # Mất bản báo (quá 30 giây): dùng lệnh gửi gần nhất.
    now_clock.advance(timedelta(seconds=40))
    assert simcontrol.pace_of("N-05") == 10


def test_dang_sang_co_so_khac_doi_ve_co_so_n_thi_dung_lai_cho_nguoi_lai(
    run_db, now_clock, rec, fake_routes
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        sim_mqtt.install(_NoBridge(), sm)
        try:
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            await _fund(sm, u, 50_000)
            _, here, there = await _two_stations(sm)
            async with sm() as s:
                far = next(r for r in await catalog_repo.list_stations(s) if r.campus_code == "A")
                v = (
                    await s.execute(
                        select(Vehicle)
                        .where(
                            Vehicle.station_id == here.id,
                            Vehicle.vehicle_type == "bike",
                            Vehicle.status == "available",
                        )
                        .limit(1)
                    )
                ).scalar_one()
            info = "/api/v1/me/trips/current/drive"
            async with client_for(sm) as c:
                await c.post(
                    UNLOCK,
                    json={"vehicle_code": v.code, "destination_station_id": str(far.id)},
                    headers=bearer(u),
                )
                await _ack_last(sm, rec, v)
                await _routes_sent(rec, 1)
                away = (await c.get(info, headers=bearer(u))).json()
                start = await c.post(
                    f"{info}/start", json={"session_id": "phien-0001"}, headers=bearer(u)
                )
                stopped = len(rec.on("sim/control/drive_end"))
                await c.put(DEST, json={"station_id": str(there.id)}, headers=bearer(u))
                await asyncio.sleep(0.3)
                home = (await c.get(info, headers=bearer(u))).json()
        finally:
            sim_mqtt.uninstall()
        return away, start, stopped, home

    away, start, stopped, home = run_db(body)
    assert away["in_area"] is False and home["in_area"] is True
    assert start.status_code == 422 and start.json()["error"]["code"] == "DRIVE_OUT_OF_AREA"
    assert stopped == 0 and len(rec.on("sim/control/drive_end")) == 1
    assert len(rec.on("sim/control/route")) == 1
    assert home["speed_limit_kmh"] == 25
