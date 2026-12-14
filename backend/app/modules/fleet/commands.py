"""Lệnh xe có hạn 30 giây do server giữ (AD-8, FR-40).

- `send_command`: ghi dòng `vehicle_command` trong giao dịch của người gọi, publish `cmd` QoS 1
  sau commit. Lệnh khóa/mở thứ hai khi đang có lệnh chờ trả 409 (partial unique index).
- `ingest_ack`: `UPDATE … WHERE status = 'pending' RETURNING`; chỉ bên cập nhật được dòng mới
  chạy callback theo `purpose` (AD-3) và phát sự kiện. Ack trùng bị bỏ; ack tới sau khi đã thất
  bại chỉ ghi `late_ack_at`, nếu là ack mở thì gửi ngay lệnh khóa bù.
- `expire_overdue` (job `commands.expire`, mỗi giây): lệnh chờ quá hạn thành thất bại.
- `reconcile` (lần đầu nối broker sau khi api khởi động, AD-3): đóng lệnh quá hạn, gửi lệnh khóa
  bù cho Xe báo `unlocked` mà không có Chuyến.
"""

import logging
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.enums import CommandKind, CommandPurpose, CommandStatus, LockState
from app.core.errors import AppError
from app.core.sse_events import VehicleCommandResult
from app.integrations import mqtt as mqtt_port
from app.modules.fleet import device, events, repo, status
from app.modules.fleet.models import Vehicle, VehicleCommand

log = logging.getLogger(__name__)

# Hạn của mọi Lệnh xe (FR-40, AD-8). Giao diện không tự đếm, chờ sự kiện hoặc hỏi lại.
COMMAND_TTL = timedelta(seconds=30)
_LOCKING = (CommandKind.LOCK.value, CommandKind.UNLOCK.value)


@dataclass(frozen=True, slots=True)
class CommandResult:
    """Kết quả một Lệnh xe, truyền cho callback theo `purpose` (AD-3)."""

    id: uuid.UUID
    vehicle_id: uuid.UUID
    kind: CommandKind
    purpose: CommandPurpose
    status: CommandStatus
    requested_by: uuid.UUID | None
    at: datetime


CommandCallback = Callable[[AsyncSession, CommandResult], Awaitable[None]]
# TODO(story 4.x): trips đăng ký `trips.on_unlock_confirmed` (TRIP_START) và
# `trips.on_lock_confirmed` (TRIP_END); callback chạy đồng bộ trong giao dịch đổi trạng thái lệnh.
_callbacks: dict[CommandPurpose, list[CommandCallback]] = {}


def register_callback(purpose: CommandPurpose, fn: CommandCallback) -> None:
    fns = _callbacks.setdefault(purpose, [])
    if fn not in fns:
        fns.append(fn)


def unregister_callback(purpose: CommandPurpose, fn: CommandCallback) -> None:
    if fn in _callbacks.get(purpose, []):
        _callbacks[purpose].remove(fn)


class AckIn(BaseModel):
    model_config = ConfigDict(extra="ignore")

    v: Literal[1]
    cmd_id: str
    ok: bool
    lock: LockState
    ts: AwareDatetime


def command_pending(existing: uuid.UUID | None) -> AppError:
    details = {"command_id": str(existing)} if existing else {}
    return AppError(
        "COMMAND_PENDING",
        "vehicle already has a pending lock/unlock command",
        status_code=409,
        details=details,
    )


async def pending_locking(session: AsyncSession, vehicle_id: uuid.UUID) -> uuid.UUID | None:
    """Lệnh khóa/mở đang chờ của Xe, nếu có."""
    q = select(VehicleCommand.id).where(
        VehicleCommand.vehicle_id == vehicle_id,
        VehicleCommand.status == CommandStatus.PENDING.value,
        VehicleCommand.kind.in_(_LOCKING),
    )
    return (await session.execute(q)).scalar_one_or_none()


def cmd_payload(c: VehicleCommand) -> dict[str, Any]:
    return {
        "v": device.CONTRACT_VERSION,
        "cmd_id": str(c.id),
        "kind": c.kind,
        "issued_at": c.sent_at.isoformat(),
        "expires_at": c.deadline_at.isoformat(),
    }


async def send_command(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    kind: CommandKind,
    purpose: CommandPurpose,
    *,
    requested_by: uuid.UUID | None = None,
) -> VehicleCommand:
    """Tạo Lệnh xe trong giao dịch đang mở của người gọi; `cmd` publish sau commit.

    Đã có lệnh khóa/mở đang chờ thì `AppError` 409 `COMMAND_PENDING` (giao dịch vẫn dùng được).
    """
    v = await session.get(Vehicle, vehicle_id)
    if v is None:
        raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
    now = clock.now()
    c = VehicleCommand(
        vehicle_id=vehicle_id,
        kind=kind.value,
        purpose=purpose.value,
        requested_by=requested_by,
        status=CommandStatus.PENDING.value,
        sent_at=now,
        deadline_at=now + COMMAND_TTL,
    )
    if kind.value in _LOCKING:
        existing = await pending_locking(session, vehicle_id)
        if existing is not None:
            raise command_pending(existing)
    try:
        # Savepoint: vi phạm index (hai yêu cầu cùng lúc) không làm hỏng giao dịch ngoài.
        async with session.begin_nested():
            session.add(c)
            await session.flush()
    except IntegrityError as e:
        if "uq_vehicle_command_pending_lock" not in str(e.orig):
            raise
        raise command_pending(await pending_locking(session, vehicle_id)) from None
    topic, payload = device.cmd_topic(v.device_code), mqtt_port.encode(cmd_payload(c))
    events.after_commit(session, lambda: mqtt_port.publisher().publish(topic, payload, qos=1))
    if purpose == CommandPurpose.TRIP_START:
        # Lệnh mở chuyến đang chờ: Xe thành đang chạy ngay (AD-7).
        await status.recompute_status(session, vehicle_id)
    log.info(
        "vehicle command sent",
        extra={"command_id": str(c.id), "code": v.code, "kind": kind.value, "purpose": purpose},
    )
    return c


async def _settled(
    session: AsyncSession,
    *,
    command_id: uuid.UUID,
    vehicle_id: uuid.UUID,
    kind: str,
    purpose: str,
    requested_by: uuid.UUID | None,
    result: CommandStatus,
    at: datetime,
) -> None:
    """Việc của bên đã đổi được trạng thái lệnh: callback (AD-3), Trạng thái xe, sự kiện."""
    r = CommandResult(
        command_id,
        vehicle_id,
        CommandKind(kind),
        CommandPurpose(purpose),
        result,
        requested_by,
        at,
    )
    for fn in list(_callbacks.get(r.purpose, [])):
        await fn(session, r)
    await status.recompute_status(session, vehicle_id)
    code = await session.scalar(select(Vehicle.code).where(Vehicle.id == vehicle_id))
    name = (
        "fleet.command_succeeded" if result == CommandStatus.SUCCEEDED else "fleet.command_failed"
    )
    events.emit(
        session,
        events.Event(
            name,
            VehicleCommandResult(
                id=command_id,
                at=at,
                vehicle_id=vehicle_id,
                code=code or "",
                kind=r.kind,
                purpose=r.purpose,
                status=result,
            ),
            staff=True,
            renter_id=requested_by if purpose in events.RENTER_PURPOSES else None,
        ),
    )


async def ingest_ack(session: AsyncSession, device_code: str, msg: AckIn) -> str:
    """Xử lý `ack` trong giao dịch của người gọi. Trả kết quả để ghi log và kiểm thử:
    `succeeded`, `failed`, `late`, `duplicate`, `unknown`."""
    v = await repo.vehicle_by_device(session, device_code, for_update=True)
    if v is None:
        log.warning("ack from unknown device", extra={"device_code": device_code})
        return "unknown"
    try:
        cid = uuid.UUID(msg.cmd_id)
    except ValueError:
        log.warning("ack with invalid cmd_id", extra={"device_code": device_code})
        return "unknown"
    now = clock.now()
    # Ack cũng cho biết Xe còn sống và đang khóa hay mở.
    if v.last_seen_at is None or v.last_seen_at < now:
        v.last_seen_at = now
    v.lock_state = msg.lock.value
    result = CommandStatus.SUCCEEDED if msg.ok else CommandStatus.FAILED
    row = (
        await session.execute(
            update(VehicleCommand)
            .where(
                VehicleCommand.id == cid,
                VehicleCommand.vehicle_id == v.id,
                VehicleCommand.status == CommandStatus.PENDING.value,
            )
            .values(status=result.value, acked_at=now)
            .returning(VehicleCommand.kind, VehicleCommand.purpose, VehicleCommand.requested_by)
        )
    ).first()
    if row is not None:
        await _settled(
            session,
            command_id=cid,
            vehicle_id=v.id,
            kind=row.kind,
            purpose=row.purpose,
            requested_by=row.requested_by,
            result=result,
            at=now,
        )
        return result.value

    c = (
        await session.execute(
            select(VehicleCommand)
            .where(VehicleCommand.id == cid, VehicleCommand.vehicle_id == v.id)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if c is None:
        log.warning("ack for unknown command", extra={"device_code": device_code})
        await session.flush()
        return "unknown"
    if c.status != CommandStatus.FAILED.value or c.acked_at is not None or c.late_ack_at:
        # Ack trùng (QoS 1 gửi lại) của lệnh đã có kết quả: bỏ qua.
        await session.flush()
        return "duplicate"
    c.late_ack_at = now
    await session.flush()
    log.warning(
        "late ack after command failed",
        extra={"command_id": str(c.id), "code": v.code, "kind": c.kind},
    )
    if c.kind == CommandKind.UNLOCK.value and msg.ok and msg.lock == LockState.UNLOCKED:
        await _compensate(session, v.id, reason="late unlock ack")
    return "late"


async def _compensate(session: AsyncSession, vehicle_id: uuid.UUID, *, reason: str) -> bool:
    """Gửi lệnh khóa bù (`purpose = compensate`). Đã có lệnh khóa/mở chờ thì thôi."""
    try:
        c = await send_command(session, vehicle_id, CommandKind.LOCK, CommandPurpose.COMPENSATE)
    except AppError as e:
        if e.code != "COMMAND_PENDING":
            raise
        log.info("compensating lock skipped, command pending", extra={"reason": reason})
        return False
    log.warning("compensating lock sent", extra={"command_id": str(c.id), "reason": reason})
    return True


async def expire_overdue(session: AsyncSession) -> int:
    """Lệnh chờ quá hạn thành thất bại và phát `fleet.command_failed`. Trả số lệnh."""
    now = clock.now()
    rows = (
        await session.execute(
            update(VehicleCommand)
            .where(
                VehicleCommand.status == CommandStatus.PENDING.value,
                VehicleCommand.deadline_at < now,
            )
            .values(status=CommandStatus.FAILED.value)
            .returning(
                VehicleCommand.id,
                VehicleCommand.vehicle_id,
                VehicleCommand.kind,
                VehicleCommand.purpose,
                VehicleCommand.requested_by,
            )
        )
    ).all()
    for r in rows:
        await _settled(
            session,
            command_id=r.id,
            vehicle_id=r.vehicle_id,
            kind=r.kind,
            purpose=r.purpose,
            requested_by=r.requested_by,
            result=CommandStatus.FAILED,
            at=now,
        )
    if rows:
        log.info("vehicle commands expired", extra={"count": len(rows)})
    return len(rows)


@dataclass(frozen=True, slots=True)
class ReconcileResult:
    expired: int
    compensated: int


async def reconcile(session: AsyncSession) -> ReconcileResult:
    """Khi api khởi động (AD-3, AD-8): đóng lệnh quá hạn; Xe báo `unlocked` mà không có Chuyến
    và không có lệnh khóa/mở đang chờ thì gửi lệnh khóa bù."""
    expired = await expire_overdue(session)
    unlocked = (
        await session.execute(
            select(Vehicle.id).where(Vehicle.lock_state == LockState.UNLOCKED.value)
        )
    ).scalars()
    compensated = 0
    for vid in list(unlocked):
        if await status.has_trip(session, vid) or await pending_locking(session, vid):
            continue
        if await _compensate(session, vid, reason="unlocked without trip at startup"):
            compensated += 1
    log.info("fleet reconciled", extra={"expired": expired, "compensated": compensated})
    return ReconcileResult(expired, compensated)


async def remote_command(
    session: AsyncSession,
    vehicle_id: uuid.UUID,
    kind: CommandKind,
    *,
    requested_by: uuid.UUID | None,
) -> tuple[VehicleCommand, str]:
    """Lệnh từ xa của nhân viên (UC28): ghi lệnh, commit, rồi publish `cmd` (AD-8)."""
    async with session.begin():
        c = await send_command(
            session, vehicle_id, kind, CommandPurpose.REMOTE, requested_by=requested_by
        )
        code = await session.scalar(select(Vehicle.code).where(Vehicle.id == vehicle_id))
    return c, code or ""


async def command_with_code(
    session: AsyncSession, command_id: uuid.UUID
) -> tuple[VehicleCommand, str] | None:
    row = (
        await session.execute(
            select(VehicleCommand, Vehicle.code)
            .join(Vehicle, Vehicle.id == VehicleCommand.vehicle_id)
            .where(VehicleCommand.id == command_id)
        )
    ).first()
    return None if row is None else (row[0], row[1])
