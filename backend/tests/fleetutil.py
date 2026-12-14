"""Tiện ích chung cho kiểm thử fleet (bản tin, Lệnh xe, Trình giả lập)."""

import json
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime
from typing import Any

import httpx
from sqlalchemy import select

from app.core.deps import get_session
from app.main import create_app
from app.modules.fleet import events
from app.modules.fleet.models import Vehicle
from app.modules.fleet.service import device_secret

KEY = "k" * 64


@contextmanager
def collect_events() -> Iterator[list[tuple[str, dict[str, Any]]]]:
    """Sự kiện `fleet.*` phát sau commit: (tên, `data` dạng JSON)."""
    got: list[tuple[str, dict[str, Any]]] = []
    off = events.subscribe(
        "fleet.*", lambda e: got.append((e.name, e.data.model_dump(mode="json")))
    )
    try:
        yield got
    finally:
        off()


async def vehicle(sm, code: str) -> Vehicle:
    async with sm() as s:
        return (await s.execute(select(Vehicle).where(Vehicle.code == code))).scalar_one()


def secret_of(device_code: str) -> str:
    return device_secret(KEY, device_code)


def telemetry(
    at: datetime,
    *,
    lat: float = 10.7060,
    lon: float = 106.6405,
    speed: float = 0.0,
    lock: str = "locked",
    battery: int | None = 80,
    events_: list[dict[str, Any]] | None = None,
    v: int = 1,
) -> bytes:
    body: dict[str, Any] = {
        "v": v,
        "ts": at.isoformat().replace("+00:00", "Z"),
        "lat": lat,
        "lon": lon,
        "speed_kmh": speed,
        "lock": lock,
        "accel": {"x": 0.1, "y": -0.2, "z": 9.8},
        "tilt_deg": 4.0,
        "events": events_ or [],
    }
    if battery is not None:
        body["battery_pct"] = battery
    return json.dumps(body).encode()


def ack(cmd_id: str, at: datetime, *, ok: bool = True, lock: str = "unlocked") -> bytes:
    body = {"v": 1, "cmd_id": cmd_id, "ok": ok, "lock": lock}
    body["ts"] = at.isoformat().replace("+00:00", "Z")
    return json.dumps(body).encode()


@asynccontextmanager
async def api_client(
    sm, *, as_staff: bool = True, as_admin: bool = False
) -> AsyncIterator[httpx.AsyncClient]:
    """Client gọi app (không chạy lifespan: không MQTT, không job) trên CSDL kiểm thử.

    Mặc định đăng nhập bằng một Nhân viên vận hành (API `/staff/*` cần quyền).
    """
    app = create_app()
    headers: dict[str, str] = {}
    if as_staff:
        from authutil import bearer, make_user

        from app.core.enums import UserRole

        role = UserRole.ADMIN if as_admin else UserRole.OPERATOR
        op = await make_user(sm, f"vh-{uuid.uuid4().hex[:8]}@ueh.edu.vn", role=role)
        headers = bearer(op)

    async def session_override():
        async with sm() as s:
            yield s

    app.dependency_overrides[get_session] = session_override
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport, base_url="http://test", headers=headers
    ) as client:
        yield client
