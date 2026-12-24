"""Lái xe trong app (22/12): người thuê gửi khung lái cho Xe ảo của Chuyến mình, backend kiểm rồi
chuyển cho Trình giả lập qua `sim/control/drive`; thông tin cho màn lái (ngưỡng, điểm trừ, Điểm
lái tạm tính, Cảnh báo)."""

import json
from datetime import timedelta

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY
from sqlalchemy import func, select, text, update

from app.core import clock
from app.core.enums import UserRole, VehicleStatus
from app.integrations import mqtt as mqtt_port
from app.modules.catalog.models import Tariff
from app.modules.fleet import repo as fleet_repo
from app.modules.fleet.models import Vehicle
from app.modules.simcontrol import drive
from app.modules.trips import repo as trips_repo
from app.modules.trips.models import Trip, TripPhoto
from app.seed.catalog import seed_all

INFO = "/api/v1/me/trips/current/drive"
FRAME = INFO
START = f"{INFO}/start"
END = f"{INFO}/end"
# Tâm Cơ sở N (gốc cảnh 3D, web/src/three/geo.ts).
N = (106.640577, 10.706015)
SID = "phien-lai-0001"


@pytest.fixture(autouse=True)
def _fresh():
    drive.reset()
    yield
    drive.reset()
    mqtt_port.set_publisher(None)


def frame(**over) -> dict:
    body = {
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
        "ebike": next(c for c, t in codes if t == "e_bike" and c.startswith("N-")),
        "far": next(c for c, t in codes if t == "e_scooter" and c.startswith("A-")),
    }


def test_thong_tin_man_lai_theo_chuyen_dang_mo(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        c = await _codes(sm)
        who = {}
        for name in ("scooter", "ebike", "far"):
            u = await make_user(sm, f"{name}@st.ueh.edu.vn")
            who[name] = bearer(u)
            await _open_trip(sm, u, c[name], at_n=name != "far")
        idle = bearer(await make_user(sm, "ranh@st.ueh.edu.vn"))
        admin = bearer(await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN))
        out = {}
        async with client_for(sm) as h:
            for name, tok in {**who, "idle": idle, "admin": admin}.items():
                out[name] = await h.get(INFO, headers=tok)
        return c, out

    c, out = run_db(body)
    assert out["admin"].status_code == 403
    assert out["idle"].status_code == 404
    assert out["idle"].json()["error"]["code"] == "TRIP_NOT_FOUND"
    assert out["scooter"].status_code == 200, out["scooter"].text
    d = out["scooter"].json()
    assert d["code"] == c["scooter"] and d["in_area"] is True
    assert d["hard_brake_ms2"] == -6.5 and d["hard_accel_ms2"] == 4.5
    # Chưa học mô hình bất thường thì ngưỡng đổ mặc định.
    assert d["fall_tilt_deg"] == drive.FALL_TILT_FALLBACK
    assert d["weights"] == {"hard_brake": 8, "hard_accel": 5, "fall": 20, "overspeed": 10}
    assert d["speed_limit_kmh"] == 15
    assert d["trip"]["driving_score"] == 100 and d["open_alerts"] == [] and d["driving"] is False
    assert d["blocked"] is None
    assert out["ebike"].json()["in_area"] is True
    assert out["ebike"].json()["speed_limit_kmh"] == 25
    assert out["far"].status_code == 200 and out["far"].json()["in_area"] is False


def test_nguoi_thue_cung_biet_xe_ra_khoi_vung(run_db) -> None:
    """Web quản trị báo ra khỏi vùng thì app người thuê cũng phải báo (23/12)."""

    async def body(sm):
        await seed_all(sm, KEY)
        c = await _codes(sm)
        u = await make_user(sm, "lai@st.ueh.edu.vn")
        await _open_trip(sm, u, c["scooter"])
        tok = bearer(u)
        async with client_for(sm) as h:
            info = (await h.get(INFO, headers=tok)).json()
            inside = (await h.get("/api/v1/me/trips/current", headers=tok)).json()
            async with sm() as s, s.begin():
                await s.execute(
                    update(Vehicle)
                    .where(Vehicle.code == c["scooter"])
                    .values(last_location=func.ST_GeogFromText("POINT(106.66 10.72)"))
                )
            outside = (await h.get("/api/v1/me/trips/current", headers=tok)).json()
        return info, inside, outside

    info, inside, outside = run_db(body)
    assert info["zone"] and all(r[0] == r[-1] and len(r) >= 4 for r in info["zone"])
    assert inside["out_of_zone"] is False
    assert outside["out_of_zone"] is True


def test_khung_lai_chuyen_qua_mqtt_dung_ma_thiet_bi(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        code = (await _codes(sm))["scooter"]
        await _open_trip(sm, u, code)
        async with sm() as s:
            dev, pos = (
                await s.execute(
                    select(
                        Vehicle.device_code,
                        func.ST_AsGeoJSON(Vehicle.last_location, 7),
                    ).where(Vehicle.code == code)
                )
            ).one()
        h0 = bearer(u)
        out = {}
        async with client_for(sm) as h:
            # Mở màn lái: Xe đứng nguyên chỗ, Trình giả lập thôi tự chạy.
            out["start"] = await h.post(START, json={"session_id": SID}, headers=h0)
            fake_clock.advance(timedelta(seconds=30))
            out["first"] = await h.post(FRAME, json=frame(), headers=h0)
            # Khung thứ hai sát khung trước: bỏ, không lỗi. Khung có sự kiện thì không bỏ.
            out["fast"] = await h.post(FRAME, json=frame(), headers=h0)
            out["event"] = await h.post(
                FRAME, json=frame(ax=-7.1, events=["hard_brake"]), headers=h0
            )
            fake_clock.advance(timedelta(milliseconds=250))
            out["later"] = await h.post(FRAME, json=frame(heading=360), headers=h0)
            out["outside"] = await h.post(FRAME, json=frame(lon=N[0] + 0.02), headers=h0)
            out["bad_event"] = await h.post(FRAME, json=frame(events=["overspeed"]), headers=h0)
            out["tilt"] = await h.post(FRAME, json=frame(tilt_deg=120), headers=h0)
            out["end"] = await h.post(END, json={"session_id": SID}, headers=h0)
        return code, dev, json.loads(pos)["coordinates"], out

    code, dev, pos, out = run_db(body)
    assert out["start"].status_code == 202, out["start"].text
    assert out["first"].status_code == 202 and out["first"].json() == {
        "accepted": True,
        "others": [],
    }
    assert out["fast"].json() == {"accepted": False, "others": []}
    assert out["event"].json() == {"accepted": True, "others": []}
    assert out["later"].json() == {"accepted": True, "others": []}
    assert out["outside"].status_code == 422
    assert out["outside"].json()["error"]["code"] == "DRIVE_OUT_OF_AREA"
    assert out["bad_event"].status_code == 422 and out["tilt"].status_code == 422
    assert out["end"].status_code == 202

    sent = rec.on(drive.DRIVE_TOPIC)
    assert len(sent) == 4
    hold, first, event, later = (m.json() for m in sent)
    assert hold["frame"]["speed_kmh"] == 0
    assert [hold["frame"]["lon"], hold["frame"]["lat"]] == pytest.approx(pos, abs=1e-6)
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
    assert sent[1].qos == 0 and sent[2].qos == 1
    assert event["frame"]["events"] == ["hard_brake"] and event["frame"]["ax"] == -7.1
    assert later["frame"]["heading"] == 0.0
    assert len({first["id"], event["id"], later["id"]}) == 3
    [end] = rec.on(drive.DRIVE_END_TOPIC)
    assert end.json()["device_code"] == dev and end.qos == 1


def test_khong_noi_broker_thi_bao_503(run_db) -> None:
    mqtt_port.set_publisher(None)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _open_trip(sm, u, (await _codes(sm))["scooter"])
        async with client_for(sm) as h:
            return await h.post(FRAME, json=frame(), headers=bearer(u))

    r = run_db(body)
    assert r.status_code == 503 and r.json()["error"]["code"] == "MQTT_UNAVAILABLE"


async def _open_trip(sm, renter, code: str, *, at_n: bool = True) -> None:
    async with sm() as s, s.begin():
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        vid = await s.scalar(select(Vehicle.id).where(Vehicle.code == code))
        s.add(
            Trip(renter_id=renter.id, vehicle_id=vid, tariff_id=tariff.id, started_at=clock.now())
        )
        if not at_n:
            return
        # Khung lái trong test bắt đầu ở tâm Cơ sở N: đặt Xe ở đó.
        await s.execute(
            update(Vehicle)
            .where(Vehicle.id == vid)
            .values(last_location=func.ST_GeogFromText(f"POINT({N[0]} {N[1]})"))
        )


def test_khoang_cach_va_ngay_gio_dong_ho() -> None:
    # Một phần nghìn độ vĩ độ khoảng 111 m.
    assert drive.distance_m(N[0], N[1], N[0], N[1] + 0.001) == pytest.approx(111.2, abs=0.2)
    assert clock.now() is not None


def test_mot_phien_moi_chuyen_bo_khung_nhay_va_su_kien_day(run_db, fake_clock) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _open_trip(sm, u, (await _codes(sm))["scooter"])
        a = bearer(u)
        out = {}
        step = timedelta(milliseconds=250)
        async with client_for(sm) as h:
            out["a"] = await h.post(FRAME, json=frame(), headers=a)
            fake_clock.advance(step)
            other = {"session_id": "the-khac-01"}
            out["other_tab"] = await h.post(FRAME, json=frame(**other), headers=a)
            out["other_start"] = await h.post(START, json=other, headers=a)
            out["other_end"] = await h.post(END, json=other, headers=a)
            # 0,002 độ kinh tuyến khoảng 220 m sau 0,25 giây: nhảy, bỏ.
            out["jump"] = await h.post(FRAME, json=frame(lon=N[0] + 0.002), headers=a)
            out["e1"] = await h.post(FRAME, json=frame(events=["hard_brake"]), headers=a)
            fake_clock.advance(step)
            out["e2"] = await h.post(FRAME, json=frame(events=["hard_brake", "fall"]), headers=a)
            fake_clock.advance(timedelta(seconds=1))
            out["e3"] = await h.post(FRAME, json=frame(events=["hard_brake"]), headers=a)
            # Phiên cũ quá 10 giây: máy khác lái được, nhưng phải từ chỗ Xe đang đứng.
            fake_clock.advance(timedelta(seconds=11))
            far = frame(lon=N[0] + 0.002, **other)
            out["takeover_far"] = await h.post(FRAME, json=far, headers=a)
            out["takeover"] = await h.post(FRAME, json=frame(**other), headers=a)
            out["old_end"] = await h.post(END, json={"session_id": SID}, headers=a)
        return out

    out = run_db(body)
    assert out["a"].json() == {"accepted": True, "others": []}
    for k in ("other_tab", "other_start", "other_end", "old_end"):
        assert out[k].status_code == 409, k
        assert out[k].json()["error"]["code"] == "DRIVE_BUSY"
    assert out["jump"].json() == {"accepted": False, "others": []}
    assert out["e1"].json() == {"accepted": True, "others": []}
    assert out["e2"].json() == {"accepted": True, "others": []}
    assert out["takeover_far"].json() == {"accepted": False, "others": []}
    assert out["takeover"].json() == {"accepted": True, "others": []}
    events = [m.json()["frame"]["events"] for m in rec.on(drive.DRIVE_TOPIC)]
    # Phanh gấp thứ hai sau 0,25 giây bị gạt, đổ vẫn đi; sau 1 giây phanh gấp lại được báo.
    assert events == [[], ["hard_brake"], ["fall"], ["hard_brake"], []]
    assert rec.on(drive.DRIVE_END_TOPIC) == []


def test_su_kien_gui_lai_khong_tinh_hai_lan_va_khung_tre_khong_mo_lai_phien(
    run_db, fake_clock
) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _open_trip(sm, u, (await _codes(sm))["scooter"])
        a = bearer(u)
        async with client_for(sm) as h:
            braked = frame(events=["hard_brake"], event_ids=["b-1"])
            await h.post(FRAME, json=braked, headers=a)
            fake_clock.advance(timedelta(seconds=2))
            await h.post(FRAME, json=braked, headers=a)
            fake_clock.advance(timedelta(seconds=2))
            again = frame(events=["hard_brake"], event_ids=["b-2"])
            await h.post(FRAME, json=again, headers=a)
            assert (await h.post(END, json={"session_id": SID}, headers=a)).status_code < 300
            late = await h.post(FRAME, json=frame(), headers=a)
            fake_clock.advance(timedelta(seconds=3))
            return late, await h.post(FRAME, json=frame(), headers=a)

    late, resumed = run_db(body)
    assert late.json() == {"accepted": False, "others": []} and resumed.json() == {
        "accepted": True,
        "others": [],
    }
    events = [m.json()["frame"]["events"] for m in rec.on(drive.DRIVE_TOPIC)]
    assert events == [["hard_brake"], [], ["hard_brake"], []]


def test_bao_hong_giua_chuyen_van_dua_xe_toi_bai_het_chuyen_thi_thoi(run_db) -> None:
    rec = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(rec)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        code = (await _codes(sm))["scooter"]
        await _open_trip(sm, u, code)
        h0 = bearer(u)
        out = {}
        async with sm() as s, s.begin():
            v = await s.scalar(select(Vehicle).where(Vehicle.code == code))
            v.status = VehicleStatus.MAINTENANCE.value
        async with client_for(sm) as h:
            out["fixed"] = await h.post(FRAME, json=frame(), headers=h0)
            out["fixed_info"] = await h.get(INFO, headers=h0)
        async with sm() as s, s.begin():
            trip = (await s.execute(select(Trip))).scalar_one()
            await s.delete(trip)
        async with client_for(sm) as h:
            out["over"] = await h.post(FRAME, json=frame(), headers=h0)
        return out

    out = run_db(body)
    # Báo hỏng nặng giữa Chuyến: Xe đã sang bảo trì mà không cho đi tiếp thì không bao giờ trả được.
    assert out["fixed"].status_code == 202 and out["fixed"].json()["accepted"] is True
    assert out["fixed_info"].json()["blocked"] is None
    assert out["over"].status_code == 404
    assert len(rec.on(drive.DRIVE_TOPIC)) == 1


def test_lai_chung_thay_nguoi_khac_khong_lo_ten(run_db, fake_clock) -> None:
    mqtt_port.set_publisher(mqtt_port.RecordingPublisher())

    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        async with sm() as s:
            rows = await s.execute(
                select(Vehicle.code)
                .where(Vehicle.vehicle_type == "e_scooter", Vehicle.code.like("N-%"))
                .order_by(Vehicle.code)
                .limit(2)
            )
            one, two = rows.scalars().all()
        await _open_trip(sm, a, one)
        await _open_trip(sm, b, two)
        out = {}
        async with client_for(sm) as h:
            fake_clock.advance(timedelta(seconds=30))
            out["alone"] = await h.post(FRAME, json=frame(), headers=bearer(a))
            fake_clock.advance(timedelta(milliseconds=120))
            walker = {"lon": N[0], "lat": N[1], "heading": 30}
            out["b"] = await h.post(
                FRAME,
                json=frame(session_id="phien-lai-0002", heading=45, walker=walker, waves=2),
                headers=bearer(b),
            )
            fake_clock.advance(timedelta(milliseconds=250))
            out["a"] = await h.post(FRAME, json=frame(), headers=bearer(a))
            # B im quá lâu thì A thôi thấy.
            fake_clock.advance(drive.OTHERS_TTL)
            out["gone"] = await h.post(FRAME, json=frame(), headers=bearer(a))
        return one, two, {k: r.json() for k, r in out.items()}

    one, two, out = run_db(body)
    assert out["alone"]["others"] == []
    assert [o["vehicle_code"] for o in out["b"]["others"]] == [one]
    [seen] = out["a"]["others"]
    assert seen == {
        "vehicle_code": two,
        "vehicle_type": "e_scooter",
        "lon": N[0],
        "lat": N[1],
        "heading": 45,
        "speed_kmh": 12.5,
        "tilt_deg": 5,
        "walker": {"lon": N[0], "lat": N[1], "heading": 30},
        "waves": 2,
        "age_ms": 250,
        "away": False,
    }
    # B rớt mạng: chiếc xe vẫn đứng đó cho A thấy và tránh, không còn người.
    [left] = out["gone"]["others"]
    assert (left["vehicle_code"], left["away"], left["walker"]) == (two, True, None)
    assert left["speed_kmh"] == 0


def test_hai_xe_chong_mot_o_bi_chan_xe_da_doi_di_thi_thoi(run_db, fake_clock) -> None:
    mqtt_port.set_publisher(mqtt_port.RecordingPublisher())
    aside = {"lon": N[0] + 0.00001}  # khoảng 1,1 m: ô bên cạnh

    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        async with sm() as s:
            rows = await s.execute(
                select(Vehicle.code)
                .where(Vehicle.vehicle_type == "e_scooter", Vehicle.code.like("N-%"))
                .order_by(Vehicle.code)
                .limit(2)
            )
            one, two = rows.scalars().all()
            await s.execute(
                update(Vehicle)
                .where(Vehicle.code.in_([one, two]))
                .values(last_location=f"SRID=4326;POINT({N[0]} {N[1]})")
            )
            await s.commit()
        await _open_trip(sm, a, one)
        await _open_trip(sm, b, two)
        out = {}
        async with client_for(sm) as h, sm() as s:
            fake_clock.advance(timedelta(seconds=30))
            sid = {"session_id": "phien-lai-0002"}
            await h.post(FRAME, json=frame(speed_kmh=0), headers=bearer(a))
            await h.post(FRAME, json=frame(**sid, speed_kmh=0), headers=bearer(b))
            out["same"] = await drive.clash(s, one)
            fake_clock.advance(timedelta(seconds=1))
            await h.post(FRAME, json=frame(**aside, speed_kmh=0), headers=bearer(a))
            out["next"] = await drive.clash(s, one)
            fake_clock.advance(timedelta(seconds=1))
            await h.post(FRAME, json=frame(speed_kmh=0), headers=bearer(a))
            # B rời màn: xe còn đó, vẫn chắn ô.
            await h.post(FRAME + "/end", json=sid, headers=bearer(b))
            out["left"] = await drive.clash(s, one)
            # Quản trị viên kéo xe B đi: ô trống lại.
            await s.execute(
                update(Vehicle)
                .where(Vehicle.code == two)
                .values(last_location=f"SRID=4326;POINT({N[0] + 0.001} {N[1]})")
            )
            await s.commit()
            fake_clock.advance(drive.LEFT_CHECK)
            out["moved"] = await drive.clash(s, one)
        return two, out

    two, out = run_db(body)
    assert out == {"same": two, "next": None, "left": two, "moved": None}


def test_ban_tin_va_anh_tra_xe_khong_khoa_cheo(run_db) -> None:
    """23/12: bản tin khóa Xe rồi Chuyến, ảnh trả xe khóa Chuyến rồi tham chiếu Xe; hai bên gặp nhau
    thì Postgres hủy một bên (deadlock), người thuê thấy lỗi lúc trả xe."""

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        code = (await _codes(sm))["scooter"]
        await _open_trip(sm, u, code)
        async with sm() as fix, sm() as shot, fix.begin(), shot.begin():
            device_code = await fix.scalar(select(Vehicle.device_code).where(Vehicle.code == code))
            v = await fleet_repo.vehicle_by_device(fix, device_code, for_update=True)
            assert v is not None
            await shot.execute(text("SET LOCAL lock_timeout = '1500ms'"))
            trip = await trips_repo.open_trip_for_renter(shot, u.id, for_update=True)
            assert trip is not None
            shot.add(
                TripPhoto(
                    media_key="k",
                    kind="return",
                    renter_id=u.id,
                    vehicle_id=v.id,
                    trip_id=trip.id,
                    attempt=1,
                    verdict="pass",
                    created_at=clock.now(),
                )
            )
            await shot.flush()
            return True

    assert run_db(body)
