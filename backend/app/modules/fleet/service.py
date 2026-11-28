"""Nghiệp vụ fleet. Đợt C: nạp Xe giả lập (chạy lại được) và đọc Xe cho bản đồ công khai.

Khóa bí mật Xe giả lập = HMAC-SHA256(SIM_PROVISION_KEY, mã thiết bị), để Trình giả lập tự tính
được; CSDL chỉ lưu bản băm SHA-256 của khóa (AD-6). Danh sách Xe cần nạp do `app/seed` dựng và
truyền vào. Người gọi mở giao dịch; hàm ở đây không commit.
"""

import hashlib
import hmac
import uuid
from dataclasses import dataclass

from geoalchemy2 import WKTElement
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.enums import VehicleStatus, VehicleType
from app.modules.fleet import repo
from app.modules.fleet.models import Vehicle


def device_secret(provision_key: str, device_code: str) -> str:
    return hmac.new(provision_key.encode(), device_code.encode(), hashlib.sha256).hexdigest()


def hash_secret(secret: str) -> str:
    return "sha256:" + hashlib.sha256(secret.encode()).hexdigest()


@dataclass(frozen=True)
class VehicleSeed:
    code: str
    vehicle_type: VehicleType
    campus_id: uuid.UUID
    station_id: uuid.UUID
    device_code: str
    qr_token: str
    status: VehicleStatus
    battery_pct: int
    position: tuple[float, float]


async def seed_vehicles(session: AsyncSession, provision_key: str, plan: list[VehicleSeed]) -> int:
    """Thêm Xe giả lập theo danh sách; Xe đã có (theo mã) thì bỏ qua. Trả số Xe thêm mới."""
    added = 0
    for v in plan:
        if await repo.exists(session, v.code):
            continue
        session.add(
            Vehicle(
                code=v.code,
                vehicle_type=v.vehicle_type.value,
                campus_id=v.campus_id,
                station_id=v.station_id,
                qr_token=v.qr_token,
                device_code=v.device_code,
                device_secret_hash=hash_secret(device_secret(provision_key, v.device_code)),
                is_simulated=True,
                status=v.status.value,
                battery_pct=v.battery_pct,
                last_location=WKTElement(f"POINT({v.position[0]} {v.position[1]})", srid=4326),
            )
        )
        added += 1
    await session.flush()
    return added


async def public_vehicles(session: AsyncSession) -> list[repo.VehicleRow]:
    return await repo.list_vehicles(session, status=VehicleStatus.AVAILABLE, located=True)


async def available_by_station(session: AsyncSession) -> dict[str, int]:
    return await repo.count_available_by_station(session)


async def public_vehicle(session: AsyncSession, code: str) -> repo.VehicleRow | None:
    return await repo.get_vehicle(session, code)
