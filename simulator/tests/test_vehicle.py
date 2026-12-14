from datetime import timedelta

import pytest
from conftest import KTX, T0, cmd, make_vehicle

from sim import geo


def run(v, start, seconds: int) -> list[tuple[int, dict]]:
    """Gọi step mỗi giây; trả (giây, bản tin) của các bản tin đã gửi."""
    out = []
    for s in range(seconds + 1):
        for p in v.step(start + timedelta(seconds=s)):
            out.append((s, p))
    return out


@pytest.mark.req("FR-39")
def test_khoi_dong_khoa_va_gui_ngay_roi_do_yen_5_phut_mot_lan() -> None:
    v = make_vehicle()
    sent = run(v, T0, 900)
    assert [s for s, _ in sent] == [0, 300, 600, 900]
    first = sent[0][1]
    assert first["lock"] == "locked" and first["speed_kmh"] == 0
    assert first["v"] == 1 and first["ts"] == "2026-01-01T00:00:00.000Z"


def test_ho_so_demo_rut_chu_ky_do_yen() -> None:
    v = make_vehicle(parked_s=60)
    assert [s for s, _ in run(v, T0, 180)] == [0, 60, 120, 180]


@pytest.mark.req("FR-39")
def test_dang_mo_khoa_gui_10_giay_mot_lan_ke_ca_khi_dung_yen() -> None:
    v = make_vehicle(auto_ride=False)
    v.step(T0)
    ack = v.handle_cmd(cmd("unlock", T0), T0)
    assert ack is not None and ack["ok"] and ack["lock"] == "unlocked"
    sent = run(v, T0, 35)
    # Ngay sau lệnh một bản tin, rồi 10 giây một lần.
    assert [s for s, _ in sent] == [0, 10, 20, 30]
    assert all(p["lock"] == "unlocked" for _, p in sent)


@pytest.mark.req("FR-39")
def test_xe_dap_thuong_khong_gui_pin_xe_dien_co_pin() -> None:
    bike = make_vehicle("bike", battery=None).step(T0)[0]
    scooter = make_vehicle("e_scooter", battery=64).step(T0)[0]
    ebike = make_vehicle("e_bike", battery=None).step(T0)[0]
    assert "battery_pct" not in bike
    assert scooter["battery_pct"] == 64
    # Danh sách không ghi pin thì Xe điện khởi động đầy.
    assert ebike["battery_pct"] == 100
    for p in (bike, scooter, ebike):
        assert set(p) >= {
            "v",
            "ts",
            "lat",
            "lon",
            "speed_kmh",
            "lock",
            "accel",
            "tilt_deg",
            "events",
        }
        assert set(p["accel"]) == {"x", "y", "z"}


def test_mo_khoa_thi_chay_doc_tuyen_hao_pin_roi_dung_o_bai_khac(routes) -> None:
    v = make_vehicle(routes=routes, battery=80)
    v.step(T0)
    v.handle_cmd(cmd("unlock", T0), T0)
    sent = run(v, T0, 240)
    speeds = [p["speed_kmh"] for _, p in sent]
    assert max(speeds) > 8 and max(speeds) < 16
    # Bắt đầu chạy sau 5 giây; đi hết tuyến (240-300 m) rồi dừng ở bãi đích.
    assert v.ride is None and v.speed_kmh == 0
    assert 150 < geo.distance_m(KTX, v.position) < 400
    assert v.battery is not None and 78.7 < v.battery < 79.5
    # Đang chạy: cách nhau 10 giây.
    gaps = [b - a for (a, _), (b, _) in zip(sent, sent[1:], strict=False)]
    assert max(gaps) <= 10


def test_khoa_thi_dung_ngay_va_gui_ban_tin(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    v.handle_cmd(cmd("unlock", T0), T0)
    run(v, T0, 20)
    assert v.moving
    t = T0 + timedelta(seconds=21)
    ack = v.handle_cmd(cmd("lock", t, cmd_id="c-2"), t)
    assert ack is not None and ack["lock"] == "locked"
    p = v.step(t)[0]
    assert p["lock"] == "locked" and p["speed_kmh"] == 0
    assert v.interval() == timedelta(seconds=300)


def test_lenh_trung_tra_ack_cu_lenh_qua_han_va_sai_bi_bo() -> None:
    v = make_vehicle(auto_ride=False)
    a1 = v.handle_cmd(cmd("unlock", T0), T0)
    t = T0 + timedelta(seconds=5)
    a2 = v.handle_cmd(cmd("unlock", T0), t)
    assert a2 == a1
    late = T0 + timedelta(seconds=31)
    assert v.handle_cmd(cmd("lock", T0, cmd_id="c-old"), late) is None
    assert v.lock == "unlocked"
    assert v.handle_cmd(b"not json", T0) is None
    assert v.handle_cmd(cmd("fly", T0, cmd_id="c-x"), T0) is None
    beep = v.handle_cmd(cmd("beep", T0, cmd_id="c-b"), T0)
    assert beep is not None and beep["lock"] == "unlocked"


def test_mat_ket_noi_van_di_chuyen_gui_ngay_khi_noi_lai() -> None:
    v = make_vehicle()
    v.step(T0)
    assert v.step(T0 + timedelta(seconds=400), can_send=False) == []
    assert len(v.step(T0 + timedelta(seconds=401))) == 1


def test_chuyen_dong_luc_dang_khoa_gui_ngay(routes) -> None:
    v = make_vehicle(routes=routes)
    v.step(T0)
    # Bị đẩy đi khi đang khóa (kịch bản di chuyển không có Chuyến dùng cách này).
    v.start_ride(routes.by_name["n-ktx-n1"])
    sent = run(v, T0 + timedelta(seconds=1), 5)
    assert sent and sent[0][0] <= 2
    assert sent[0][1]["lock"] == "locked" and sent[0][1]["speed_kmh"] > 2
