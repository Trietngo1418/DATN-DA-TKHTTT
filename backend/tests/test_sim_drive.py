"""Lái thử (21/12): màn lái của quản trị gửi khung lái, backend kiểm rồi chuyển cho Trình giả lập
qua `sim/control/drive`; thông tin cho màn lái (ngưỡng, điểm trừ, Điểm lái tạm tính, Cảnh báo)."""

from datetime import timedelta

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY
from sqlalchemy import select

from app.core import clock
from app.core.enums import UserRole, VehicleStatus
from app.integrations import mqtt as mqtt_port
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import drive
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

INFO = "/api/v1/staff/sim/drive/{}"
FRAME = "/api/v1/staff/sim/drive"
END = "/api/v1/staff/sim/drive/end"
# Tâm Cơ sở N (gốc cảnh 3D, web/src/three/geo.ts).
N = (106.640577, 10.706015)
SID = "phien-lai-0001"


@pytest.fixture(autouse=True)
def _fresh():
    drive.reset()
    yield
    drive.reset()
    mqtt_port.set_publisher(None)


def frame(code: str, **over) -> dict:
    body = {
        "vehicle_code": code,
        "session_id": SID,
        "lon": N[0],
        "lat": N[1],
        "heading": 90,
        "speed_kmh": 12.5,
        "ax": 0.6,
        "ay": 0.1,
        "tilt_deg": 5,
        "events": [],
    }
    body.update(over)
    return body


async def _codes(sm) -> dict[str, str]:
    """Một scooter ảo ở Cơ sở N, một xe đạp điện, một scooter ở Cơ sở A."""
    async with sm() as s:
        rows = (await s.execute(select(Vehicle.code, Vehicle.vehicle_type))).all()
    codes = sorted(rows)
    return {
        "scooter": next(c for c, t in codes if t == "e_scooter" and c.startswith("N-")),
        "ebike": next(c for c, t in codes if t == "e_bike"),
        "far": next(c for c, t in codes if t == "e_scooter" and c.startswith("A-")),
    }


def test_thong_tin_man_lai_chi_quan_tri_vien(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        c = await _codes(sm)
        async with client_for(sm) as h:
            ok = await h.get(INFO.format(c["scooter"].lower()), headers=bearer(admin))
            denied = await h.get(INFO.format(c["scooter"]), headers=bearer(ops))
            ebike = await h.get(INFO.format(c["ebike"]), headers=bearer(admin))
            far = await h.get(INFO.format(c["far"]), headers=bearer(admin))
            missing = await h.get(INFO.format("N-99"), headers=bearer(admin))
        return c, ok, denied, ebike, far, missing

    c, ok, denied, ebike, far, missing = run_db(body)
    assert denied.status_code == 403
    assert ok.status_code == 200, ok.text
    d = ok.json()
    assert d["code"] == c["scooter"] and d["in_area"] is True
    assert d["hard_brake_ms2"] == -6.5 and d["hard_accel_ms2"] == 4.5
    # Chưa học mô hình bất thường thì ngưỡng đổ mặc định.
    assert d["fall_tilt_deg"] == drive.FALL_TILT_FALLBACK
    assert d["weights"] == {"hard_brake": 8, "hard_accel": 5, "fall": 20}
    assert d["speed_limit_kmh"] == 15
    assert d["trip"] is None and d["open_alerts"] == [] and d["driving"] is False
    assert d["blocked"] is None
    assert ebike.status_code == 422 and ebike.json()["error"]["code"] == "DRIVE_SCOOTER_ONLY"
    assert far.status_code == 200 and far.json()["in_area"] is False
    assert missing.status_code == 404


def test_khung_lai_chuyen_qua_mqtt_dung_ma_thiet_bi(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        c = await _codes(sm)
        code = c["scooter"]
        async with sm() as s:
            dev = await s.scalar(select(Vehicle.device_code).where(Vehicle.code == code))
        h0 = bearer(admin)
        out = {}
        async with client_for(sm) as h:
            out["first"] = await h.post(FRAME, json=frame(code), headers=h0)
            # Khung thứ hai sát khung trước: bỏ, không lỗi. Khung có sự kiện thì không bỏ.
            out["fast"] = await h.post(FRAME, json=frame(code), headers=h0)
            out["event"] = await h.post(
                FRAME, json=frame(code, ax=-7.1, events=["hard_brake"]), headers=h0
            )
            fake_clock.advance(timedelta(milliseconds=250))
            out["later"] = await h.post(FRAME, json=frame(code, heading=360), headers=h0)
            out["outside"] = await h.post(FRAME, json=frame(code, lon=N[0] + 0.02), headers=h0)
            out["bad_event"] = await h.post(
                FRAME, json=frame(code, events=["overspeed"]), headers=h0
            )
            out["tilt"] = await h.post(FRAME, json=frame(code, tilt_deg=120), headers=h0)
            out["ebike"] = await h.post(FRAME, json=frame(c["ebike"]), headers=h0)
            out["end"] = await h.post(
                END, json={"vehicle_code": code, "session_id": SID}, headers=h0
            )
        return code, dev, out

    code, dev, out = run_db(body)
    assert out["first"].status_code == 202 and out["first"].json() == {"accepted": True}
    assert out["fast"].json() == {"accepted": False}
    assert out["event"].json() == {"accepted": True}
    assert out["later"].json() == {"accepted": True}
    assert out["outside"].status_code == 422
    assert out["outside"].json()["error"]["code"] == "DRIVE_OUT_OF_AREA"
    assert out["bad_event"].status_code == 422 and out["tilt"].status_code == 422
    assert out["ebike"].status_code == 422
    assert out["end"].status_code == 202

    sent = rec.on(drive.DRIVE_TOPIC)
    assert len(sent) == 3
    first, event, later = (m.json() for m in sent)
    assert first["code"] == code and first["device_code"] == dev and first["v"] == 1
    assert first["frame"] == {
        "lon": N[0],
        "lat": N[1],
        "heading": 90.0,
        "speed_kmh": 12.5,
        "ax": 0.6,
        "ay": 0.1,
        "tilt_deg": 5.0,
        "events": [],
    }
    assert sent[0].qos == 0 and sent[1].qos == 1
    assert event["frame"]["events"] == ["hard_brake"] and event["frame"]["ax"] == -7.1
    assert later["frame"]["heading"] == 0.0
    assert len({first["id"], event["id"], later["id"]}) == 3
    [end] = rec.on(drive.DRIVE_END_TOPIC)
    assert end.json()["device_code"] == dev and end.qos == 1


def test_khong_noi_broker_thi_bao_503(run_db) -> None:
    mqtt_port.set_publisher(None)

    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        code = (await _codes(sm))["scooter"]
        async with client_for(sm) as h:
            return await h.post(FRAME, json=frame(code), headers=bearer(admin))

    r = run_db(body)
    assert r.status_code == 503 and r.json()["error"]["code"] == "MQTT_UNAVAILABLE"


def test_khoang_cach_va_ngay_gio_dong_ho() -> None:
    # Một phần nghìn độ vĩ độ khoảng 111 m.
    assert drive.distance_m(N[0], N[1], N[0], N[1] + 0.001) == pytest.approx(111.2, abs=0.2)
    assert clock.now() is not None


async def _open_trip(sm, renter, code: str) -> None:
    async with sm() as s, s.begin():
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        vid = await s.scalar(select(Vehicle.id).where(Vehicle.code == code))
        s.add(
            Trip(renter_id=renter.id, vehicle_id=vid, tariff_id=tariff.id, started_at=clock.now())
        )


def test_mot_phien_mot_nguoi_lai_bo_khung_nhay_va_su_kien_day(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        a = bearer(await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN))
        b = bearer(await make_user(sm, "qtv2@ueh.edu.vn", UserRole.ADMIN))
        code = (await _codes(sm))["scooter"]
        out = {}
        step = timedelta(milliseconds=250)
        async with client_for(sm) as h:
            out["a"] = await h.post(FRAME, json=frame(code), headers=a)
            fake_clock.advance(step)
            out["other_user"] = await h.post(FRAME, json=frame(code), headers=b)
            out["other_tab"] = await h.post(
                FRAME, json=frame(code, session_id="the-khac-01"), headers=a
            )
            out["other_end"] = await h.post(
                END, json={"vehicle_code": code, "session_id": "the-khac-01"}, headers=b
            )
            # 0,002 độ kinh tuyến khoảng 220 m sau 0,25 giây: nhảy, bỏ.
            out["jump"] = await h.post(FRAME, json=frame(code, lon=N[0] + 0.002), headers=a)
            out["e1"] = await h.post(FRAME, json=frame(code, events=["hard_brake"]), headers=a)
            fake_clock.advance(step)
            out["e2"] = await h.post(
                FRAME, json=frame(code, events=["hard_brake", "fall"]), headers=a
            )
            fake_clock.advance(timedelta(seconds=1))
            out["e3"] = await h.post(FRAME, json=frame(code, events=["hard_brake"]), headers=a)
            # Phiên cũ quá 10 giây: người khác lái được, vị trí cũ không tính nhảy.
            fake_clock.advance(timedelta(seconds=11))
            out["takeover"] = await h.post(FRAME, json=frame(code, lon=N[0] + 0.002), headers=b)
            out["old_end"] = await h.post(
                END, json={"vehicle_code": code, "session_id": SID}, headers=a
            )
        return out

    out = run_db(body)
    assert out["a"].json() == {"accepted": True}
    for k in ("other_user", "other_tab", "other_end", "old_end"):
        assert out[k].status_code == 409, k
        assert out[k].json()["error"]["code"] == "DRIVE_BUSY"
    assert out["jump"].json() == {"accepted": False}
    assert out["e1"].json() == {"accepted": True}
    assert out["e2"].json() == {"accepted": True}
    assert out["takeover"].json() == {"accepted": True}
    events = [m.json()["frame"]["events"] for m in rec.on(drive.DRIVE_TOPIC)]
    # Phanh gấp thứ hai sau 0,25 giây bị gạt, đổ vẫn đi; sau 1 giây phanh gấp lại được báo.
    assert events == [[], ["hard_brake"], ["fall"], ["hard_brake"], []]
    assert rec.on(drive.DRIVE_END_TOPIC) == []


def test_khong_lai_xe_bao_tri_hay_chuyen_cua_nguoi_khac(run_db) -> None:
    mqtt_port.set_publisher(mqtt_port.RecordingPublisher())

    async def body(sm):
        await seed_all(sm, KEY)
        admin = bearer(await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN))
        demo = await make_user(sm, drive.DEMO_RENTER)
        other = await make_user(sm, "khac@st.ueh.edu.vn")
        codes = sorted(c for c in (await _all_codes(sm)) if c.startswith("N-"))
        fixed, theirs, ours = codes[0], codes[1], codes[2]
        async with sm() as s, s.begin():
            v = await s.scalar(select(Vehicle).where(Vehicle.code == fixed))
            v.status = VehicleStatus.MAINTENANCE.value
        await _open_trip(sm, other, theirs)
        await _open_trip(sm, demo, ours)
        out = {}
        async with client_for(sm) as h:
            for name, code in (("fixed", fixed), ("theirs", theirs), ("ours", ours)):
                out[name] = await h.post(FRAME, json=frame(code), headers=admin)
                out[name + "_info"] = await h.get(INFO.format(code), headers=admin)
        return out

    out = run_db(body)
    assert out["fixed"].status_code == 409
    assert out["fixed"].json()["error"]["code"] == "DRIVE_MAINTENANCE"
    assert out["fixed_info"].json()["blocked"] == "DRIVE_MAINTENANCE"
    assert out["theirs"].status_code == 409
    assert out["theirs"].json()["error"]["code"] == "DRIVE_TRIP_OTHER"
    assert out["theirs_info"].json()["blocked"] == "DRIVE_TRIP_OTHER"
    assert out["ours"].json() == {"accepted": True}
    assert out["ours_info"].json()["blocked"] is None
    assert out["ours_info"].json()["trip"]["driving_score"] == 100


async def _all_codes(sm) -> list[str]:
    async with sm() as s:
        rows = (
            await s.execute(select(Vehicle.code).where(Vehicle.vehicle_type == "e_scooter"))
        ).scalars()
        return list(rows)
