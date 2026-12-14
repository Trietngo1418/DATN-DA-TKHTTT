"""Bảy kịch bản (story 3.5, phần 3.6): Xe ảo đổi hành vi, mọi thay đổi chỉ đi qua bản tin MQTT."""

import asyncio
import json
from datetime import timedelta
from typing import Any

from conftest import KTX, T0, make_vehicle
from test_fleet import FakeLink, fleet_msg, make_fleet, start

from sim import contract, geo


def scenario(name: str, code: str, device_code: str, sid: str = "s-1", **params: Any) -> bytes:
    return json.dumps(
        {"v": 1, "id": sid, "code": code, "device_code": device_code, "params": params}
    ).encode()


def first_payload(v, at) -> dict:
    sent = v.step(at)
    assert len(sent) == 1, "kịch bản phải gửi bản tin ngay"
    return sent[0]


def test_phanh_gap_tang_toc_gap_do_xe_vao_events_va_gui_ngay(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.start_ride(routes.by_name["n-ktx-giang-duong"])
    for s in range(1, 20):
        v.step(T0 + timedelta(seconds=s))
    t = T0 + timedelta(seconds=20)
    speed_before = v.speed_kmh
    assert v.scenario("hard_brake", {}, t)
    p = first_payload(v, t + timedelta(milliseconds=200))
    assert [e["kind"] for e in p["events"]] == ["hard_brake"]
    assert p["events"][0]["ts"] == contract.iso(t)
    assert p["accel"]["x"] == -6.5 and p["speed_kmh"] < speed_before
    # Sự kiện chỉ có trong một bản tin.
    assert v.step(t + timedelta(seconds=1)) == []

    t2 = t + timedelta(seconds=2)
    assert v.scenario("hard_accel", {}, t2)
    p = first_payload(v, t2)
    assert [e["kind"] for e in p["events"]] == ["hard_accel"] and p["accel"]["x"] == 4.5

    t3 = t + timedelta(seconds=3)
    assert v.scenario("fall", {}, t3)
    p = first_payload(v, t3)
    assert [e["kind"] for e in p["events"]] == ["fall"]
    assert p["tilt_deg"] == 85 and p["speed_kmh"] == 0
    # Đổ rồi thì nằm đó tới khi reset.
    later = v.step(t3 + timedelta(seconds=300))
    assert later[0]["tilt_deg"] == 85 and later[0]["events"] == []
    assert v.scenario("reset", {}, t3 + timedelta(seconds=301))
    assert first_payload(v, t3 + timedelta(seconds=301))["tilt_deg"] == 6


def test_tut_pin_chi_cho_xe_dien() -> None:
    v = make_vehicle(battery=80)
    v.step(T0)
    assert v.scenario("battery_drop", {"battery_pct": 12}, T0)
    assert first_payload(v, T0)["battery_pct"] == 12
    assert v.scenario("battery_drop", {}, T0)
    assert first_payload(v, T0)["battery_pct"] == 15
    bike = make_vehicle("bike", battery=None)
    assert not bike.scenario("battery_drop", {"battery_pct": 5}, T0)


def test_chay_theo_tuyen_va_di_chuyen_khi_khong_co_chuyen(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    assert v.scenario("route", {"route": "n-ktx-n1"}, T0)
    assert v.ride is not None and v.ride.route.name == "n-ktx-n1"
    assert not v.scenario("route", {"route": "khong-co"}, T0)

    w = make_vehicle(routes=routes)
    w.step(T0)
    assert w.scenario("move_without_trip", {}, T0)
    sent = [p for s in range(1, 30) for p in w.step(T0 + timedelta(seconds=s))]
    # Khóa mà vẫn chạy chậm: gửi ngay rồi 10 giây một lần.
    assert sent and all(p["lock"] == "locked" for p in sent)
    assert 3 < max(p["speed_kmh"] for p in sent) < 9
    assert geo.distance_m(KTX, w.position) > 20

    # Không có tuyến gần: bị đẩy theo đường thẳng.
    far = make_vehicle()
    far.position = geo.move(KTX, 0, 5000)
    assert far.scenario("move_without_trip", {}, T0)
    assert far.ride is not None and far.ride.route.name == "pushed"


def test_fleet_nhan_kich_ban_qua_chu_de_bo_trung_va_bo_xe_la(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.control = FakeLink(None)
        f.control.start()
        f.apply_fleet(fleet_msg(3))
        await start(f)
        f.tick(clock.now)
        v = f.vehicles["N-02"]
        topic = contract.CONTROL_PREFIX + "battery_drop"
        link = f.links["N-02"]

        def telemetry() -> list[dict]:
            return [p for t, p, _ in link.sent if t.endswith("/telemetry")]

        f.on_control(topic, scenario("battery_drop", "N-02", v.device_code, battery_pct=9))
        assert v.battery == 9
        clock.now = T0 + timedelta(seconds=1)
        f.tick(clock.now)
        # Gửi ngay, không chờ chu kỳ 5 phút.
        assert len(telemetry()) == 2 and telemetry()[-1]["battery_pct"] == 9
        # Cùng id (QoS 1 gửi lại): không làm lại.
        v.battery = 50
        f.on_control(topic, scenario("battery_drop", "N-02", v.device_code, battery_pct=9))
        assert v.battery == 50
        # Mã thiết bị không khớp, kịch bản lạ: bỏ.
        bad = scenario("battery_drop", "N-02", "dev-ffffffffffff", sid="s-2", battery_pct=1)
        f.on_control(topic, bad)
        f.on_control(contract.CONTROL_PREFIX + "khong-co", scenario("x", "N-02", v.device_code))
        assert v.battery == 50
        clock.now = T0 + timedelta(seconds=2)
        f.tick(clock.now)
        assert len(telemetry()) == 2

    asyncio.run(main())


def test_mat_ket_noi_roi_tu_noi_lai(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.control = FakeLink(None)
        f.control.start()
        f.apply_fleet(fleet_msg(2))
        await start(f)
        f.tick(clock.now)
        v = f.vehicles["N-01"]
        old = f.links["N-01"]
        f.on_control(
            contract.CONTROL_PREFIX + "disconnect",
            scenario("disconnect", "N-01", v.device_code, seconds=90),
        )
        await asyncio.gather(*list(f._bg))
        assert old.stopped and not old.connected
        assert f.active()["N-01"] == ["disconnect"]
        # Trong lúc ngắt: không gửi gì, Xe khác vẫn gửi.
        for s in range(1, 90):
            clock.now = T0 + timedelta(seconds=s)
            f.tick(clock.now)
        assert len(old.sent) == 1
        clock.now = T0 + timedelta(seconds=90)
        f.tick(clock.now)
        await start(f)
        new = f.links["N-01"]
        assert new is not old and new.connected
        assert "N-01" not in f.active()
        clock.now = T0 + timedelta(seconds=91)
        f.tick(clock.now)
        # Nối lại thì gửi ngay một bản tin.
        assert [t for t, _, _ in new.sent] == [contract.telemetry_topic(v.device_code)]

    asyncio.run(main())


def test_reset_noi_lai_ngay(routes) -> None:
    async def main() -> None:
        f, clock = make_fleet(routes)
        f.apply_fleet(fleet_msg(1))
        await start(f)
        v = f.vehicles["N-01"]
        f.apply_scenario("disconnect", {"id": "a", "code": "N-01", "device_code": v.device_code})
        await asyncio.gather(*list(f._bg))
        assert "N-01" in f.offline_until
        f.apply_scenario("reset", {"id": "b", "code": "N-01", "device_code": v.device_code})
        await start(f)
        assert "N-01" not in f.offline_until and f.links["N-01"].connected

    asyncio.run(main())
