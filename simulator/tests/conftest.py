import random
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest

from sim import contract
from sim.config import Config
from sim.routes import RouteBook
from sim.vehicle import VirtualVehicle

T0 = datetime(2026, 1, 1, tzinfo=UTC)
# Bãi ký túc xá (Cơ sở N): điểm đầu các tuyến n-ktx-*.
KTX = (106.6412447, 10.7040017)
KEY = "k" * 64


@pytest.fixture(scope="session")
def routes() -> RouteBook:
    return RouteBook.load()


def make_vehicle(
    vehicle_type: str = "e_scooter",
    *,
    routes: RouteBook | None = None,
    battery: float | None = 80,
    parked_s: float = 300,
    auto_ride: bool = True,
) -> VirtualVehicle:
    return VirtualVehicle(
        code="N-01",
        device_code="dev-000000000001",
        vehicle_type=vehicle_type,
        position=KTX,
        battery_pct=battery,
        moving_interval_s=10,
        parked_interval_s=parked_s,
        rng=random.Random(7),
        routes=routes,
        auto_ride=auto_ride,
        ride_delay_s=5,
    )


def cmd(kind: str, at: datetime, *, cmd_id: str = "c-1", ttl_s: float = 30) -> bytes:
    return contract.encode(
        {
            "v": 1,
            "cmd_id": cmd_id,
            "kind": kind,
            "expires_at": contract.iso(at + timedelta(seconds=ttl_s)),
        }
    )


def config(**over: Any) -> Config:
    base: dict[str, Any] = {
        "mqtt_host": "localhost",
        "mqtt_port": 1883,
        "provision_key": KEY,
        "sim_username": "sim",
        "sim_password": "pw",
        "profile": "dev",
        "moving_interval_s": 10,
        "parked_interval_s": 300,
        "connect_stagger_s": 0,
        "seed": 1,
    }
    base.update(over)
    return Config(**base)
