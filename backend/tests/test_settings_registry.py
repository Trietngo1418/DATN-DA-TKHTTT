"""Sổ khai báo cấu hình FR-55: danh sách đóng 6 nhóm, kiểu, miền. Không cần CSDL."""

import pytest

from app.core import settings_registry as reg
from app.core.errors import AppError


def test_dung_6_nhom_cua_fr55_va_mac_dinh_nam_trong_mien() -> None:
    assert {d.group for d in reg.REGISTRY.values()} == {
        "otp",
        "reservation",
        "login_lock",
        "offline",
        "driving_score",
        "speed_limit",
    }
    for d in reg.REGISTRY.values():
        assert d.min <= d.default <= d.max, d.key
        if d.demo_default is not None:
            assert d.min <= d.demo_default <= d.max, d.key


def test_mac_dinh_theo_prd() -> None:
    expected = {
        "otp_ttl_minutes": 10,
        "reservation_hold_minutes": 10,
        "login_lock_minutes": 15,
        "offline_parked_minutes": 15,
        "offline_moving_seconds": 60,
        "score_weight_hard_brake": 8,
        "score_weight_hard_accel": 5,
        "score_weight_overspeed": 10,
        "score_weight_fall": 20,
        "speed_limit_kmh_e_scooter": 15,
        "speed_limit_kmh_e_bike": 25,
        "speed_limit_kmh_bike": 25,
    }
    # Danh sách đóng: đúng 12 khóa này, không thừa không thiếu.
    assert set(reg.REGISTRY) == set(expected)
    for key, value in expected.items():
        assert reg.default_for(key, "dev") == value, key


def test_ho_so_demo_chi_rut_ngan_khoa_dang_nhap_va_mat_ket_noi_khi_do() -> None:
    changed = {k for k in reg.REGISTRY if reg.default_for(k, "demo") != reg.default_for(k, "dev")}
    assert changed == {"login_lock_minutes", "offline_parked_minutes"}
    assert reg.default_for("login_lock_minutes", "demo") == 2
    assert reg.default_for("offline_parked_minutes", "demo") == 2
    assert reg.default_for("reservation_hold_minutes", "demo") == 10


@pytest.mark.parametrize(
    ("key", "value", "code"),
    [
        ("score_weight_hard_brake", -1, "SETTING_OUT_OF_RANGE"),
        ("score_weight_hard_brake", 101, "SETTING_OUT_OF_RANGE"),
        ("reservation_hold_minutes", 0, "SETTING_OUT_OF_RANGE"),
        ("reservation_hold_minutes", "10", "SETTING_INVALID_TYPE"),
        ("reservation_hold_minutes", True, "SETTING_INVALID_TYPE"),
        ("reservation_hold_minutes", 1.5, "SETTING_INVALID_TYPE"),
        ("reservation_hold_minutes", None, "SETTING_INVALID_TYPE"),
        ("abc", 1, "SETTING_UNKNOWN"),
    ],
)
def test_validate_tu_choi_voi_422(key: str, value: object, code: str) -> None:
    with pytest.raises(AppError) as info:
        reg.validate(key, value)
    assert info.value.status_code == 422
    assert info.value.code == code
    assert info.value.details["key"] == key


def test_ngoai_mien_co_min_max_trong_details() -> None:
    with pytest.raises(AppError) as info:
        reg.validate("score_weight_fall", -5)
    assert info.value.details == {"key": "score_weight_fall", "min": 0, "max": 100}


def test_bien_cua_mien_duoc_nhan() -> None:
    assert reg.validate("score_weight_fall", 0) == 0
    assert reg.validate("score_weight_fall", 100) == 100


def test_khoa_la_khi_doc_la_loi_lap_trinh() -> None:
    with pytest.raises(KeyError):
        reg.get_def("abc")
