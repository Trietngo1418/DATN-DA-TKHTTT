"""Đồng hồ thay được và luật "chỉ core/config.py đọc biến môi trường"."""

import re
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import pytest

from app.core import clock
from app.core.config import Settings

APP_DIR = Path(__file__).resolve().parents[1] / "app"


def test_now_mac_dinh_la_utc_co_mui_gio() -> None:
    value = clock.now()
    assert value.tzinfo is not None
    assert value.utcoffset() == timedelta(0)


def test_dong_ho_gia_dung_yen_va_tien_khi_advance(fake_clock: clock.FakeClock) -> None:
    assert clock.now() == datetime(2026, 1, 1, tzinfo=UTC)
    fake_clock.advance(timedelta(minutes=10))
    assert clock.now() == datetime(2026, 1, 1, 0, 10, tzinfo=UTC)
    assert clock.now().tzinfo == UTC


def test_dong_ho_gia_doi_mui_gio_khac_ve_utc() -> None:
    vn = timezone(timedelta(hours=7))
    clock.set_clock(clock.FakeClock(datetime(2026, 1, 1, 7, 0, tzinfo=vn)))
    try:
        assert clock.now() == datetime(2026, 1, 1, 0, 0, tzinfo=UTC)
        assert clock.now().tzinfo == UTC
    finally:
        clock.reset_clock()


def test_dong_ho_tu_choi_datetime_khong_mui_gio() -> None:
    with pytest.raises(ValueError):
        clock.FakeClock(datetime(2026, 1, 1))
    clock.set_clock(lambda: datetime(2026, 1, 1))
    try:
        with pytest.raises(ValueError):
            clock.now()
    finally:
        clock.reset_clock()


def test_settings_doc_bien_moi_truong(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_PROFILE", "demo")
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://vi-du.ngrok-free.app")
    monkeypatch.setenv("POSTGRES_USER", "khong-lien-quan")  # extra="ignore"
    s = Settings(_env_file=None)
    assert s.app_profile == "demo"
    assert s.public_base_url == "https://vi-du.ngrok-free.app"


def test_thieu_database_url_bao_loi_ro(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(RuntimeError, match="DATABASE_URL"):
        Settings(_env_file=None).require_database_url()


def test_chi_core_config_doc_bien_moi_truong() -> None:
    pattern = re.compile(r"\bos\.(environ|getenv|putenv)\b|\bfrom os import .*\b(environ|getenv)\b")
    offenders = [
        str(path.relative_to(APP_DIR))
        for path in APP_DIR.rglob("*.py")
        if path != APP_DIR / "core" / "config.py"
        and pattern.search(path.read_text(encoding="utf-8"))
    ]
    assert offenders == []


def test_chi_clock_goi_datetime_now() -> None:
    pattern = re.compile(r"\bdatetime\.(now|utcnow|today)\(|\bdate\.today\(|\btime\.time\(")
    offenders = [
        str(path.relative_to(APP_DIR))
        for path in APP_DIR.rglob("*.py")
        if path != APP_DIR / "core" / "clock.py"
        and pattern.search(path.read_text(encoding="utf-8"))
    ]
    assert offenders == []


def test_settings_chap_nhan_chu_thuong_va_bien_trong(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LOG_LEVEL", "info")
    monkeypatch.setenv("APP_PROFILE", "Demo")
    monkeypatch.setenv("MQTT_PORT", "")
    s = Settings(_env_file=None)
    assert (s.log_level, s.app_profile, s.mqtt_port) == ("INFO", "demo", 1883)
