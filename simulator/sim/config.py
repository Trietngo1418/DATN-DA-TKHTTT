"""Cấu hình Trình giả lập, đọc từ biến môi trường (compose nạp `.env` qua `env_file`)."""

import os
from collections.abc import Mapping
from dataclasses import dataclass


class ConfigError(RuntimeError):
    pass


@dataclass(frozen=True)
class Config:
    mqtt_host: str
    mqtt_port: int
    # Khóa suy ra khóa bí mật Xe ảo: HMAC(SIM_PROVISION_KEY, mã thiết bị) (AD-6).
    provision_key: str
    # Tài khoản dịch vụ `sim` trong CSDL tích hợp của EMQX: nghe sim/control/#.
    sim_username: str
    sim_password: str
    profile: str
    # Chu kỳ gửi (FR-39): đang mở khóa hoặc chuyển động; đỗ yên.
    moving_interval_s: float
    parked_interval_s: float
    tick_s: float = 1.0
    # Chỉ giả lập các mã xe này (thử nhanh); None là mọi Xe ảo trong danh sách backend phát.
    only: frozenset[str] | None = None
    # Sau khi mở khóa, Xe tự chạy theo một tuyến lưu sẵn xuất phát từ chỗ nó đứng.
    auto_ride: bool = True
    ride_delay_s: float = 5.0
    # Giãn cách lúc nối 50 client để broker và backend không nhận dồn một lúc.
    connect_stagger_s: float = 0.05
    status_interval_s: float = 10.0
    seed: int | None = None

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> "Config":
        e = os.environ if env is None else env
        key = e.get("SIM_PROVISION_KEY", "")
        if len(key) < 32:
            raise ConfigError("SIM_PROVISION_KEY thiếu hoặc ngắn hơn 32 ký tự (xem .env.example)")
        password = e.get("MQTT_SIM_PASSWORD", "")
        if not password:
            raise ConfigError("Thiếu MQTT_SIM_PASSWORD (tài khoản sim của EMQX, xem .env.example)")
        profile = (e.get("APP_PROFILE") or "dev").strip().lower()
        # Hồ sơ demo: mốc mất kết nối khi đỗ còn 2 phút (FR-55), nên Xe đỗ gửi mỗi 60 giây.
        parked_default = 60.0 if profile == "demo" else 300.0
        only = {c.strip().upper() for c in e.get("SIM_ONLY", "").split(",") if c.strip()}
        seed = e.get("SIM_SEED", "").strip()
        return cls(
            mqtt_host=e.get("MQTT_HOST") or "mqtt",
            mqtt_port=int(e.get("MQTT_PORT") or 1883),
            provision_key=key,
            sim_username=e.get("MQTT_SIM_USERNAME") or "sim",
            sim_password=password,
            profile=profile,
            moving_interval_s=float(e.get("SIM_MOVING_INTERVAL_S") or 10),
            parked_interval_s=float(e.get("SIM_PARKED_INTERVAL_S") or parked_default),
            only=frozenset(only) or None,
            auto_ride=(e.get("SIM_AUTO_RIDE") or "1").strip().lower() not in ("0", "false", "no"),
            ride_delay_s=float(e.get("SIM_RIDE_DELAY_S") or 5),
            seed=int(seed) if seed else None,
        )
