"""Lái thử (21/12): khung lái từ màn lái của quản trị thay chuyển động tự chạy của Xe ảo."""

import asyncio
import json
from datetime import timedelta
from typing import Any

from conftest import KTX, T0, cmd, make_vehicle
from test_fleet import FakeLink, fleet_msg, make_fleet, start

from sim import contract
from sim.vehicle import FALLEN_TILT_DEG, PARKED_TILT_DEG


def frame(**over: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "lon": KTX[0] + 0.0001,
        "lat": KTX[1],
        "heading": 90.0,
        "speed_kmh": 12.0,
        "ax": 0.8,
        "ay": 0.2,
        "tilt_deg": 4.0,
        "events": [],
    }
    base.update(over)
    return base


def parsed(**over: Any) -> contract.DriveFrame:
    f = contract.parse_drive(frame(**over))
    assert f is not None
    return f


def test_parse_drive_bo_khung_sai() -> None:
    assert parsed().events == ()
    assert parsed(events=["hard_brake", "fall"]).events == ("hard_brake", "fall")
    assert parsed(heading=360).heading == 0
    for bad in (
        {"lon": 200},
        {"speed_kmh": -1},
        {"speed_kmh": 61},
        {"tilt_deg": 95},
        {"ax": "1"},
        {"ax": True},
        {"events": ["overspeed"]},
        {"events": ["fall", "fall"]},
        {"events": "fall"},
    ):
        assert contract.parse_drive(frame(**bad)) is None, bad
    missing = frame()
    del missing["lat"]
    assert contract.parse_drive(missing) is None
    assert contract.parse_drive(None) is None


def test_khung_lai_thay_chuyen_dong_va_gui_moi_giay(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.start_ride(routes.by_name["n-ktx-giang-duong"])
    v.drive(parsed(), T0 + timedelta(seconds=1))
    assert v.manual and v.ride is None
    p = v.step(T0 + timedelta(seconds=1))[0]
    assert p["speed_kmh"] == 12.0 and p["lon"] == round(KTX[0] + 0.0001, 7)
    assert p["tilt_deg"] == 4.0 and p["accel"]["x"] == 0.8
    # Đang lái: một bản tin mỗi giây, vị trí giữ theo khung, không tự chạy theo tuyến cũ.
    assert v.step(T0 + timedelta(seconds=1.5)) == []
    v.drive(parsed(lon=KTX[0] + 0.0002), T0 + timedelta(seconds=1.6))
    p = v.step(T0 + timedelta(seconds=2.1))[0]
    assert p["lon"] == round(KTX[0] + 0.0002, 7)
    # Pin hao theo quãng giữa hai khung (khoảng 11 m).
    assert v.battery is not None and v.battery < 80


def test_bao_dinh_gia_toc_va_su_kien_gui_ngay(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.drive(parsed(), T0)
    v.step(T0)
    t = T0 + timedelta(milliseconds=300)
    v.drive(parsed(ax=-7.2, speed_kmh=6.0, events=["hard_brake"]), t)
    v.drive(parsed(ax=-2.0, speed_kmh=3.0), t + timedelta(milliseconds=250))
    p = v.step(t + timedelta(milliseconds=300))[0]
    assert [e["kind"] for e in p["events"]] == ["hard_brake"]
    assert p["events"][0]["ts"] == contract.iso(t)
    # Bản tin báo đỉnh của cú phanh, không phải gia tốc của khung cuối.
    assert p["accel"]["x"] == -7.2 and p["speed_kmh"] == 3.0
    assert v.step(t + timedelta(seconds=1.4))[0]["accel"]["x"] == -2.0


def test_do_xe_nam_do_khi_thoi_lai(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.drive(parsed(tilt_deg=85, speed_kmh=0, events=["fall"]), T0)
    p = v.step(T0)[0]
    assert [e["kind"] for e in p["events"]] == ["fall"] and p["tilt_deg"] == 85
    assert v.fallen
    assert v.end_drive(T0 + timedelta(seconds=2))
    p = v.step(T0 + timedelta(seconds=2))[0]
    assert p["tilt_deg"] == FALLEN_TILT_DEG and p["speed_kmh"] == 0
    assert not v.manual
    # Dựng xe rồi mới thôi lái thì đứng thẳng.
    v.drive(parsed(tilt_deg=3, speed_kmh=0), T0 + timedelta(seconds=3))
    v.end_drive(T0 + timedelta(seconds=4))
    assert v.step(T0 + timedelta(seconds=4))[0]["tilt_deg"] == PARKED_TILT_DEG
    assert not v.end_drive(T0 + timedelta(seconds=5))


def test_vua_nam_xuong_la_bao_ngay(routes) -> None:
    """Cú đổ báo sự kiện lúc xe mới nghiêng; nằm hẳn thì gửi liền, không chờ hết giây."""
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.drive(parsed(tilt_deg=17, events=["fall"]), T0)
    assert v.step(T0)[0]["tilt_deg"] == 17
    v.drive(parsed(tilt_deg=85, speed_kmh=0), T0 + timedelta(milliseconds=400))
    assert v.step(T0 + timedelta(milliseconds=400))[0]["tilt_deg"] == 85
    v.drive(parsed(tilt_deg=85, speed_kmh=0), T0 + timedelta(milliseconds=650))
    assert v.step(T0 + timedelta(milliseconds=650)) == []


def test_do_roi_dung_ngay_van_bao_goc_nam(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.drive(parsed(), T0)
    assert v.step(T0)[0]["tilt_deg"] == 4.0
    # Nằm rồi dựng lại trước lần gửi kế: bản tin vẫn mang góc nằm, sau đó về góc thật.
    v.drive(parsed(tilt_deg=85, speed_kmh=0), T0 + timedelta(milliseconds=300))
    v.drive(parsed(tilt_deg=3, speed_kmh=0), T0 + timedelta(milliseconds=600))
    assert v.step(T0 + timedelta(seconds=1))[0]["tilt_deg"] == 85
    assert v.tilt_deg == 3
    v.drive(parsed(tilt_deg=3, speed_kmh=0), T0 + timedelta(seconds=1.5))
    assert v.step(T0 + timedelta(seconds=2))[0]["tilt_deg"] == 3


def test_mat_tin_hieu_10_giay_thi_dung_yen(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    assert v.handle_cmd(cmd("unlock", T0), T0) is not None
    v.drive(parsed(), T0 + timedelta(seconds=1))
    v.step(T0 + timedelta(seconds=1))
    here = v.position
    v.step(T0 + timedelta(seconds=10))
    assert v.manual
    p = v.step(T0 + timedelta(seconds=11.5))[0]
    assert not v.manual and p["speed_kmh"] == 0 and p["lock"] == "unlocked"
    # Đứng yên tại chỗ, không tự chọn tuyến dù đang mở khóa.
    for s in range(12, 40):
        v.step(T0 + timedelta(seconds=s))
    assert v.position == here and v.ride is None


def test_fleet_nhan_khung_qua_mqtt_va_bao_dang_lai(routes) -> None:
    async def run() -> None:
        f, clock = make_fleet(routes)
        f.apply_fleet(fleet_msg(3))
        await start(f)
        code, dev = "N-01", "dev-000000000001"

        def msg(sid: str, **body: Any) -> bytes:
            return json.dumps(
                {"v": 1, "id": sid, "code": code, "device_code": dev, **body}
            ).encode()

        f.on_control(contract.DRIVE_TOPIC, msg("d-1", frame=frame(events=["hard_accel"])))
        assert f.vehicles[code].manual
        assert f.active()[code] == ["manual"]
        f.tick(clock.now)
        link = f.links[code]
        sent = [p for t, p, _ in link.sent if t == contract.telemetry_topic(dev)]
        assert [e["kind"] for e in sent[-1]["events"]] == ["hard_accel"]
        # Tin gửi lại (QoS 1) không sinh sự kiện lần hai.
        f.on_control(contract.DRIVE_TOPIC, msg("d-1", frame=frame(events=["hard_accel"])))
        clock.now += timedelta(seconds=1)
        f.tick(clock.now)
        sent = [p for t, p, _ in link.sent if t == contract.telemetry_topic(dev)]
        assert sent[-1]["events"] == []
        # Sai mã thiết bị, khung sai: bỏ.
        bad = json.dumps({"v": 1, "id": "d-9", "code": code, "device_code": "dev-x"}).encode()
        assert not f.apply_drive(json.loads(bad))
        assert not f.apply_drive(json.loads(msg("d-3", frame={"lon": 1})))
        f.on_control(contract.DRIVE_END_TOPIC, msg("e-1"))
        assert not f.vehicles[code].manual and code not in f.active()

    asyncio.run(run())


def test_bat_dau_va_thoi_lai_thi_bao_trang_thai_ngay(routes) -> None:
    async def run() -> None:
        f, clock = make_fleet(routes)
        f.control = FakeLink(None)
        f.control.start()
        f.apply_fleet(fleet_msg(3))
        await start(f)
        code, dev = "N-01", "dev-000000000001"
        t = clock.now
        f._report(t)
        base = {"v": 1, "code": code, "device_code": dev}
        assert f.apply_drive({**base, "id": "d-1", "frame": frame()})
        f._report(t + timedelta(seconds=1))
        f._report(t + timedelta(seconds=2))
        assert f.apply_drive({**base, "id": "e-1"}, end=True)
        f._report(t + timedelta(seconds=3))
        sent = [p for topic, p, _ in f.control.sent if topic == contract.STATUS_TOPIC]
        # Không chờ chu kỳ 10 giây: một lần lúc bắt đầu lái, một lần lúc thôi.
        assert len(sent) == 3
        assert sent[1]["active"][code] == ["manual"]
        assert code not in sent[2]["active"]

    asyncio.run(run())


def test_xe_vua_mo_khoa_duoc_bao_dung_yen_thi_khong_tu_chay(routes) -> None:
    """Người thuê tự lái: backend gửi `drive_end` ngay khi Chuyến bắt đầu."""
    for wait in (1, 8):  # trước và sau lúc Xe tự chọn tuyến (5 giây)
        v = make_vehicle(routes=routes)
        v.step(T0)
        v.handle_cmd(cmd("unlock", T0), T0)
        assert v.ride_at is not None
        for i in range(1, wait + 1):
            v.step(T0 + timedelta(seconds=i))
        assert v.end_drive(T0 + timedelta(seconds=wait))
        at = v.position
        for i in range(wait + 1, wait + 30):
            v.step(T0 + timedelta(seconds=i))
        assert v.position == at and v.speed_kmh == 0 and not v.manual


def test_doi_xe_dung_yen_o_cho_moi_va_bao_ngay(routes) -> None:
    async def main() -> None:
        f, _ = make_fleet(routes)
        await start(f)
        f.on_control(contract.FLEET_TOPIC, json.dumps(fleet_msg(2)).encode())
        code, v = next(iter(f.vehicles.items()))
        v.send_now = False
        msg = {
            "v": 1,
            "id": "p1",
            "code": code,
            "device_code": v.device_code,
            "lon": KTX[0] + 0.002,
            "lat": KTX[1],
        }
        f.on_control(contract.PLACE_TOPIC, json.dumps(msg).encode())
        assert v.position == (KTX[0] + 0.002, KTX[1]) and v.send_now
        assert v.ride is None and v.speed_kmh == 0
        # Tin trùng, sai thiết bị, thiếu tọa độ: bỏ.
        for bad in ({}, {"id": "p2", "device_code": "dev-x"}, {"id": "p3", "lat": None}):
            f.on_control(contract.PLACE_TOPIC, json.dumps({**msg, "lon": KTX[0], **bad}).encode())
            assert v.position == (KTX[0] + 0.002, KTX[1])

    asyncio.run(main())
