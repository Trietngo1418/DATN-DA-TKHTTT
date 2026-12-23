"""Bảy kịch bản (story 3.5, phần 3.6): Xe ảo đổi hành vi, mọi thay đổi chỉ đi qua bản tin MQTT."""

import asyncio
import json
from datetime import timedelta
from typing import Any

import pytest
from conftest import KTX, T0, cmd, make_vehicle
from test_fleet import FakeLink, fleet_msg, make_fleet, start

from sim import contract, geo
from sim.geo import distance_m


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


# --- Màn giả lập một chạm (21/12): chạy tới bãi, tuyến gửi sớm không bị ghi đè, tua nhanh ---------


def test_tuyen_toi_bai_chon_tuyen_gan_roi_noi_hai_tuyen(routes) -> None:
    assert routes.toward(KTX, "e_scooter", "Bãi tòa N1").name == "n-ktx-n1"
    # Từ ký túc xá sang Cơ sở B: tuyến trong khuôn viên tới quảng trường nối tuyến liên cơ sở.
    long = routes.toward(KTX, "bike", "Bãi cổng chính B")
    assert long.name == "n-ktx-quang-truong+n-quang-truong-b"
    assert long.start == "Bãi ký túc xá" and long.end == "Bãi cổng chính B"
    q, b = routes.by_name["n-ktx-quang-truong"], routes.by_name["n-quang-truong-b"]
    assert long.length_m == pytest.approx(q.length_m + b.length_m, abs=1)
    # Scooter điện không có tuyến sang B; bãi không có tuyến tới thì None.
    assert routes.toward(KTX, "e_scooter", "Bãi cổng chính B") is None
    assert routes.toward(KTX, "bike", "Bãi không có") is None


def test_tuyen_gui_ngay_sau_khi_mo_khoa_khong_bi_tuyen_tu_chon_ghi_de(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.handle_cmd(cmd("unlock", T0), T0)
    assert v.scenario("route", {"to": "Bãi tòa N1"}, T0 + timedelta(seconds=1))
    for s in range(2, 12):
        v.step(T0 + timedelta(seconds=s))
    assert v.ride is not None and v.ride.route.name == "n-ktx-n1"


def test_tua_nhanh_di_xa_gap_muoi_lan_nhung_bao_toc_do_thuong(routes) -> None:
    slow, fast = make_vehicle(routes=routes), make_vehicle(routes=routes)
    for v in (slow, fast):
        v.step(T0)
        v.start_ride(routes.by_name["n-ktx-giang-duong"])
    assert fast.scenario("pace", {"factor": 10}, T0)
    for s in range(1, 6):
        slow.step(T0 + timedelta(seconds=s))
        sent = fast.step(T0 + timedelta(seconds=s))
    assert fast.ride.pos_m == pytest.approx(slow.ride.pos_m * 10, rel=0.15)
    assert fast.speed_kmh <= 14.0
    assert all(p["speed_kmh"] <= 14.0 for p in sent)
    # Tua nhanh thì gửi vị trí dày hơn để xe không nhảy cóc trên bản đồ.
    assert fast.interval() == timedelta(seconds=2) and slow.interval() > fast.interval()
    assert not fast.scenario("pace", {"factor": 50}, T0)
    assert not fast.scenario("pace", {"factor": True}, T0)
    assert fast.scenario("reset", {}, T0 + timedelta(seconds=6)) and fast.pace == 1
    # `dense`: đúng tốc độ thật mà vẫn báo dày; gửi lại hệ số không kèm `dense` thì về nhịp thường.
    slow.lock = "unlocked"
    assert slow.scenario("pace", {"factor": 1, "dense": True}, T0) and slow.pace == 1
    assert slow.interval() == timedelta(seconds=2)
    assert slow.scenario("pace", {"factor": 1}, T0) and slow.interval() > timedelta(seconds=2)


def test_fleet_bao_xe_dang_tua_nhanh(routes) -> None:
    f, _ = make_fleet(routes)
    f.apply_fleet(fleet_msg())
    code, v = next(iter(f.vehicles.items()))
    assert f.apply_scenario("pace", json.loads(scenario("pace", code, v.device_code, factor=10)))
    assert "pace" in f.active()[code]


def test_tuyen_gui_kem_duong_cua_chuyen_thi_xe_chay_dung_duong_do(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    north = geo.move(KTX, 0, 100)
    east = geo.move(north, 90, 100)
    path = [list(KTX), list(north), list(east)]
    assert v.scenario("route", {"to": "Bãi tòa N1", "path": path}, T0)
    assert v.ride.route.name == "chuyen" and v.ride.route.end == "Bãi tòa N1"
    seen = []
    for s in range(1, 120):
        v.step(T0 + timedelta(seconds=s))
        seen.append(v.position)
    # Đi lên phía bắc trước (kinh độ gần như giữ nguyên), rồi sang đông, dừng ở điểm cuối.
    assert any(abs(p[0] - KTX[0]) < 1e-6 and p[1] > KTX[1] + 0.0004 for p in seen)
    assert v.position == pytest.approx(east) and v.speed_kmh == 0
    # Đường sai định dạng thì bỏ qua, dùng tuyến lưu sẵn tới bãi.
    w = make_vehicle(routes=routes)
    w.step(T0)
    assert w.scenario("route", {"to": "Bãi tòa N1", "path": [[1, "x"], [2, 3]]}, T0)
    assert w.ride.route.name == "n-ktx-n1"


@pytest.mark.parametrize(
    ("name", "frac", "to"),
    [
        ("n-ktx-n1", 0.5, "Bãi tòa N1"),
        ("n-quang-truong-ktx", 0.8, "Bãi ký túc xá"),
        ("a-b", 0.5, "Bãi cổng chính B"),
        ("n-quang-truong-b", 0.3, "Bãi cổng chính B"),
    ],
)
def test_xe_dung_giua_tuyen_chay_toi_bai_di_tiep_khong_quay_dau(routes, name, frac, to) -> None:
    r = routes.by_name[name]
    p, _ = r.at(r.length_m * frac)
    found = routes.toward(p, "bike", to)
    assert found is not None
    ride = found.from_here(p)
    # Đi tiếp từ chỗ đứng: quãng còn lại không dài hơn phần còn lại của tuyến cũ (sai số vài mét).
    assert ride.length_m <= r.length_m * (1 - frac) + 5
    assert distance_m(ride.points[0], p) < 1


def test_tuyen_vong_khong_bi_chieu_vao_doan_cuoi(routes) -> None:
    loop = routes.by_name["a-vong"]
    ride = loop.from_here(loop.points[0])
    assert ride.length_m == pytest.approx(loop.length_m, abs=1)
