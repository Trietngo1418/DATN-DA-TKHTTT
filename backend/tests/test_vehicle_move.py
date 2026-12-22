"""Kéo thả Xe sang chỗ mới (22/12): `POST /staff/vehicles/{id}/move`; vùng mở rộng."""

import json

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select, update

from app.core.audit import AuditLog
from app.core.enums import UserRole, VehicleType
from app.integrations import mqtt as mqtt_port
from app.modules.catalog import service as catalog
from app.modules.catalog.models import Station
from app.modules.fleet import events
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import service as simcontrol
from app.seed import catalog_data
from app.seed.catalog import seed_all

KEY = "0123456789abcdef" * 4


@pytest.fixture
def rec():
    r = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(r)
    yield r
    mqtt_port.set_publisher(None)


async def _post(sm, user, vid, body):
    async with client_for(sm) as c:
        return await c.post(f"/api/v1/staff/vehicles/{vid}/move", json=body, headers=bearer(user))


async def _vehicle(sm, code: str) -> Vehicle:
    async with sm() as s:
        return (await s.execute(select(Vehicle).where(Vehicle.code == code))).scalar_one()


async def _other_station(sm, v: Vehicle) -> Station:
    async with sm() as s:
        stmt = select(Station).where(Station.id != v.station_id).order_by(Station.name).limit(1)
        return (await s.execute(stmt)).scalar_one()


def test_keo_sang_bai_khac_roi_hoan_tac(run_db, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        v = await _vehicle(sm, "N-05")
        st = await _other_station(sm, v)
        placed: list[events.VehiclePlaced] = []
        off = events.subscribe("fleet.vehicle_placed", lambda ev: placed.append(ev.data))
        try:
            r = await _post(sm, op, v.id, {"station_id": str(st.id)})
            assert r.status_code == 200, r.text
            out = r.json()
            assert out["now"]["station_name"] == st.name
            assert out["before"]["station_id"] == str(v.station_id)
            async with sm() as s:
                inside = await catalog.station_at(s, out["now"]["lon"], out["now"]["lat"]) == (
                    st.id,
                    st.campus_id,
                )
            moved = await _vehicle(sm, "N-05")
            assert inside and moved.station_id == st.id and moved.campus_id == st.campus_id
            # Hoàn tác: về đúng điểm cũ thì thuộc lại bãi cũ.
            b = out["before"]
            r = await _post(sm, op, v.id, {"lon": b["lon"], "lat": b["lat"]})
            assert r.json()["now"]["station_id"] == str(v.station_id)
        finally:
            off()
        assert [(p.code, p.device_code) for p in placed] == [("N-05", v.device_code)] * 2
        async with sm() as s:
            logs = (
                await s.execute(
                    select(AuditLog.old_value, AuditLog.new_value)
                    .where(AuditLog.action == "vehicle.move")
                    .order_by(AuditLog.at)
                )
            ).all()
        assert logs[0].new_value == {"station_name": st.name} and len(logs) == 2

    run_db(body)


def test_tha_ngoai_bai_va_cac_truong_hop_bi_chan(run_db, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        v = await _vehicle(sm, "N-05")
        # Giữa phố, ngoài mọi bãi: không thuộc bãi nào, Cơ sở là Cơ sở gần nhất.
        lon, lat = catalog_data.CAMPUS_CENTERS["B"]
        r = await _post(sm, op, v.id, {"lon": lon + 0.004, "lat": lat})
        assert r.status_code == 200 and r.json()["now"]["station_id"] is None
        away = await _vehicle(sm, "N-05")
        b = await _vehicle(sm, "B-01")
        assert away.station_id is None and away.campus_id == b.campus_id
        for bad in (
            {},
            {"lon": lon},
            {"lon": lat, "lat": lon},
            {"lon": lon, "lat": lat, "station_id": str(b.station_id)},
        ):
            assert (await _post(sm, op, v.id, bad)).status_code == 422, bad
        for status in ("reserved",):
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.id == b.id).values(status=status))
            r = await _post(sm, op, b.id, {"station_id": str(v.station_id)})
            assert (r.status_code, r.json()["error"]["code"]) == (409, "VEHICLE_RESERVED")
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        assert (await _post(sm, renter, v.id, {"lon": lon, "lat": lat})).status_code == 403

    run_db(body)


def test_mat_broker_thi_khong_ghi(run_db, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        v = await _vehicle(sm, "N-05")
        assert v.is_simulated
        rec.connected = False
        st = await _other_station(sm, v)
        r = await _post(sm, op, v.id, {"station_id": str(st.id)})
        assert (r.status_code, r.json()["error"]["code"]) == (503, "MQTT_UNAVAILABLE")
        assert (await _vehicle(sm, "N-05")).station_id == v.station_id

    run_db(body)


def test_xe_trong_cung_bai_khong_chong_nhau(run_db, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        v = await _vehicle(sm, "N-05")
        st = await _other_station(sm, v)
        spots = []
        for code in ("N-05", "N-06", "N-07"):
            car = await _vehicle(sm, code)
            r = await _post(sm, op, car.id, {"station_id": str(st.id)})
            spots.append((round(r.json()["now"]["lon"], 6), round(r.json()["now"]["lat"], 6)))
        assert len(set(spots)) == 3

    run_db(body)


def test_tin_doi_xe_ao(rec) -> None:
    simcontrol.publish_place(
        events.VehiclePlaced(code="N-05", device_code="dev-0123456789ab", lon=106.64, lat=10.7)
    )
    (m,) = rec.on("sim/control/place")
    msg = json.loads(m.payload)
    assert m.qos == 1 and msg["v"] == 1 and msg["code"] == "N-05" and msg["lon"] == 106.64


def test_vung_xe_dap_phu_pho_quanh_ba_co_so(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            for lon, lat in catalog_data.CAMPUS_CENTERS.values():
                near = (lon + 0.004, lat)  # khoảng 440 m, ngoài khuôn viên
                assert await catalog.in_operating_zone(s, VehicleType.E_BIKE, *near)
                assert await catalog.in_operating_zone(s, VehicleType.BIKE, *near)
                assert not await catalog.in_operating_zone(s, VehicleType.E_SCOOTER, *near)
                assert not await catalog.in_operating_zone(s, VehicleType.E_BIKE, lon + 0.05, lat)
            zones = await repo_zones(s)
        # Vẽ lại được trên bản đồ: dưới giới hạn 500 đỉnh của `ZonePatch.ring`.
        assert all(n < 500 and parts == 1 for n, parts in zones)

    run_db(body)


async def repo_zones(s):
    from geoalchemy2 import Geometry

    from app.modules.catalog.models import Zone

    g = Zone.area.cast(Geometry)
    stmt = select(func.ST_NPoints(g), func.ST_NumGeometries(g)).where(
        Zone.vehicle_type != VehicleType.E_SCOOTER.value
    )
    return [tuple(r) for r in (await s.execute(stmt)).all()]
