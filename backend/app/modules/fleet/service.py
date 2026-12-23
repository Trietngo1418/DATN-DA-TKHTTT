"""Nghiệp vụ fleet. Đợt C: nạp Xe giả lập (chạy lại được) và đọc Xe cho bản đồ công khai.

Khóa bí mật Xe giả lập = HMAC-SHA256(SIM_PROVISION_KEY, mã thiết bị), để Trình giả lập tự tính
được; CSDL chỉ lưu bản băm SHA-256 của khóa (AD-6). Danh sách Xe cần nạp do `app/seed` dựng và
truyền vào. Người gọi mở giao dịch; hàm ở đây không commit.
"""

import hashlib
import hmac
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

from geoalchemy2 import WKTElement
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import VehicleStatus, VehicleType
from app.modules.fleet import events, repo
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


# Đồng bộ một Xe đã có với dữ liệu nạp (story 3.7): chỉ ghi khi có trường khác, nên chạy lần hai
# không đổi gì.
# Mã thiết bị, mã QR và bản băm khóa giữ nguyên: Trình giả lập và nhãn QR đã in vẫn dùng được.
_SYNC_VEHICLE = text(
    "UPDATE vehicle SET vehicle_type = :t, campus_id = :c, station_id = :s, status = :st, "
    "battery_pct = :b, last_location = ST_GeogFromText(:w) "
    "WHERE code = :code AND (vehicle_type <> :t OR campus_id <> :c "
    "OR station_id IS DISTINCT FROM :s OR status <> :st OR battery_pct <> :b "
    "OR last_location IS NULL "
    "OR NOT ST_Equals(last_location::geometry, ST_GeomFromText(:w, 4326)))"
)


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
    await _open_seed_maintenance(session)
    return added


# Xe nạp ở trạng thái bảo trì cần sự kiện gốc tương ứng, để `recompute_status` giữ bảo trì (AD-7).
_OPEN_SEED_MAINTENANCE = text(
    "INSERT INTO maintenance_period (vehicle_id, started_at, note) "
    "SELECT v.id, now(), 'nạp sẵn' FROM vehicle v WHERE v.status = 'maintenance' "
    "AND NOT EXISTS (SELECT 1 FROM maintenance_period m "
    "WHERE m.vehicle_id = v.id AND m.ended_at IS NULL)"
)


async def _open_seed_maintenance(session: AsyncSession) -> None:
    await session.execute(_OPEN_SEED_MAINTENANCE)


async def sync_vehicles(session: AsyncSession, plan: list[VehicleSeed]) -> int:
    """Ghi đè Loại xe, Cơ sở, Bãi, trạng thái, pin, vị trí của các Xe đã có theo danh sách nạp
    (theo mã), khi dữ liệu nạp đổi cách chia xe (story 3.7). Trả số Xe thật sự đổi; không thêm,
    không xóa."""
    changed = 0
    for v in plan:
        res = await session.execute(
            _SYNC_VEHICLE,
            {
                "code": v.code,
                "t": v.vehicle_type.value,
                "c": v.campus_id,
                "s": v.station_id,
                "st": v.status.value,
                "b": v.battery_pct,
                "w": f"POINT({v.position[0]} {v.position[1]})",
            },
        )
        changed += int(res.rowcount or 0)
    await _open_seed_maintenance(session)
    return changed


async def simulated_fleet(session: AsyncSession) -> list[repo.SimVehicleRow]:
    """Xe ảo cho danh sách gửi Trình giả lập (simcontrol)."""
    return await repo.simulated_fleet(session)


def catalog_changed(session: AsyncSession) -> None:
    """Báo danh mục Xe đã đổi (thêm, sửa, xóa Xe): sau commit, Trình giả lập nhận lại danh sách.

    Story 5.8 gọi hàm này trong giao dịch thêm, sửa, xóa Xe.
    """
    events.emit(
        session, events.Event("fleet.catalog_changed", events.CatalogChanged(at=clock.now()))
    )


# Ghi chú lỗi nhẹ trên thẻ xe (FR-26): `maintenance` đăng ký nguồn, fleet không import nó (AD-3).
NoteSource = Callable[[AsyncSession, list[str]], Awaitable[dict[str, list[str]]]]
_note_sources: list[NoteSource] = []


def register_damage_notes(fn: NoteSource) -> None:
    """`fn(session, mã xe)` trả {mã xe: [loại lỗi của Báo hỏng nhẹ chưa xong]}."""
    if fn not in _note_sources:
        _note_sources.append(fn)


async def damage_notes(session: AsyncSession, codes: list[str]) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    if not codes:
        return out
    for fn in _note_sources:
        for code, kinds in (await fn(session, codes)).items():
            out.setdefault(code, []).extend(k for k in kinds if k not in out.get(code, []))
    return out


# Xe còn Báo hỏng nặng chưa xong (FR-26): thẻ xe mở từ QR hay mã xe nêu đúng lý do chưa cho thuê.
BlockSource = Callable[[AsyncSession, list[str]], Awaitable[set[str]]]
_block_sources: list[BlockSource] = []


def register_damage_block(fn: BlockSource) -> None:
    """`fn(session, mã xe)` trả tập mã xe còn Báo hỏng nặng chưa xong."""
    if fn not in _block_sources:
        _block_sources.append(fn)


async def damage_blocked(session: AsyncSession, codes: list[str]) -> set[str]:
    out: set[str] = set()
    if not codes:
        return out
    for fn in _block_sources:
        out |= await fn(session, codes)
    return out


async def public_vehicles(session: AsyncSession) -> list[repo.VehicleRow]:
    return await repo.list_vehicles(session, status=VehicleStatus.AVAILABLE, located=True)


async def available_by_station(session: AsyncSession) -> dict[str, int]:
    """Xe sẵn sàng đỗ trong bán kính mỗi Bãi (theo vị trí thật, không theo bãi đăng ký)."""
    from app.modules.fleet import parking

    counts = await parking.parked_counts(session, available_only=True)
    return {str(sid): n for sid, n in counts.items()}


async def public_vehicle(session: AsyncSession, code: str) -> repo.VehicleRow | None:
    return await repo.get_vehicle(session, code)


async def public_vehicle_by_qr(session: AsyncSession, qr_token: str) -> repo.VehicleRow | None:
    """Xe theo `qr_token` in trên nhãn QR (link `/app/x/<qr_token>`, story 4.5)."""
    return await repo.get_vehicle_by_qr(session, qr_token)


async def rent_vehicle(
    session: AsyncSession, *, code: str | None = None, qr_token: str | None = None
) -> repo.RentVehicle | None:
    """Xe theo mã xe hoặc `qr_token` cho luồng thuê (Đặt giữ, kiểm điều kiện mở khóa)."""
    return await repo.rent_vehicle(session, code=code, qr_token=qr_token)


async def vehicle_code_station(
    session: AsyncSession, vehicle_id: uuid.UUID
) -> tuple[str, uuid.UUID | None]:
    v = await session.get(Vehicle, vehicle_id)
    if v is None:
        raise KeyError(vehicle_id)
    return v.code, v.station_id


async def vehicle_code(session: AsyncSession, vehicle_id: uuid.UUID) -> str:
    v = await session.get(Vehicle, vehicle_id)
    if v is None:
        raise KeyError(vehicle_id)
    return v.code
