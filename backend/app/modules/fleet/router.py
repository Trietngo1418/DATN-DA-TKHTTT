"""Endpoint của fleet: thông tin một Xe công khai (mở từ QR, UC08); Lệnh xe từ xa của nhân viên
(`staff`, UC28, AD-8); xác thực và ACL thiết bị cho EMQX trên cổng nội bộ (`internal`, AD-6)."""

import logging
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.deps import SessionDep
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.modules.catalog import service as catalog
from app.modules.fleet import commands, device, service
from app.modules.fleet.models import VehicleCommand
from app.modules.fleet.schemas import CommandIn, CommandOut, PublicVehicleOut, public_vehicle_out

log = logging.getLogger(__name__)

public = APIRouter(prefix="/public", tags=["fleet"])


@public.get(
    "/vehicles/{code}",
    response_model=PublicVehicleOut,
    summary="Thông tin một Xe theo mã in trên thân",
)
async def public_vehicle(code: str, session: SessionDep) -> PublicVehicleOut:
    row = await service.public_vehicle(session, code.strip().upper())
    if row is None:
        raise AppError(
            "VEHICLE_NOT_FOUND", "vehicle not found", status_code=404, details={"code": code}
        )
    notes = await service.damage_notes(session, [row.code])
    blocked = await service.damage_blocked(session, [row.code])
    return public_vehicle_out(row, await catalog.station_names(session), notes, blocked)


@public.get(
    "/qr/{qr_token}",
    response_model=PublicVehicleOut,
    summary="Thông tin một Xe theo mã QR dán trên xe (link /app/x/<qr_token>)",
)
async def public_vehicle_by_qr(qr_token: str, session: SessionDep) -> PublicVehicleOut:
    row = await service.public_vehicle_by_qr(session, qr_token.strip()[:200])
    if row is None:
        raise AppError("VEHICLE_NOT_FOUND", "vehicle not found", status_code=404)
    notes = await service.damage_notes(session, [row.code])
    blocked = await service.damage_blocked(session, [row.code])
    return public_vehicle_out(row, await catalog.station_names(session), notes, blocked)


# --- Nhân viên: Lệnh xe từ xa (UC28) ------------------------------------------------------------

staff = APIRouter(prefix="/staff", tags=["fleet"])
Commander = Annotated[CurrentUser, Depends(require(Perm.FLEET_COMMAND))]
Viewer = Annotated[CurrentUser, Depends(require(Perm.FLEET_VIEW))]


def command_out(c: VehicleCommand, code: str) -> CommandOut:
    return CommandOut(
        id=c.id,
        vehicle_id=c.vehicle_id,
        vehicle_code=code,
        kind=c.kind,
        purpose=c.purpose,
        status=c.status,
        sent_at=c.sent_at,
        deadline_at=c.deadline_at,
        acked_at=c.acked_at,
        late_ack_at=c.late_ack_at,
    )


@staff.post(
    "/vehicles/{vehicle_id}/commands",
    response_model=CommandOut,
    status_code=202,
    summary="Gửi Lệnh xe từ xa (khóa, mở, còi); kết quả tới trong tối đa 30 giây",
)
async def send_vehicle_command(
    vehicle_id: uuid.UUID, body: CommandIn, session: SessionDep, user: Commander
) -> CommandOut:
    c, code = await commands.remote_command(session, vehicle_id, body.kind, requested_by=user.id)
    return command_out(c, code)


@staff.get(
    "/commands/{command_id}",
    response_model=CommandOut,
    summary="Trạng thái một Lệnh xe (hỏi lại mỗi giây khi mất SSE)",
)
async def get_vehicle_command(command_id: uuid.UUID, session: SessionDep, _: Viewer) -> CommandOut:
    found = await commands.command_with_code(session, command_id)
    if found is None:
        raise AppError("COMMAND_NOT_FOUND", "command not found", status_code=404)
    return command_out(*found)


# --- Cổng nội bộ: chỉ EMQX gọi (HTTP authn/authz), không qua Caddy, không ra tunnel ---------


def require_internal_token(
    x_internal_token: Annotated[str | None, Header()] = None,
) -> None:
    if not get_settings().internal_token_ok(x_internal_token):
        raise AppError("UNAUTHENTICATED", "internal token rejected", status_code=401)


internal = APIRouter(prefix="/internal/mqtt", dependencies=[Depends(require_internal_token)])


class MqttAuthIn(BaseModel):
    clientid: str = ""
    username: str = ""
    password: str = ""


class MqttAclIn(BaseModel):
    clientid: str = ""
    username: str = ""
    topic: str = ""
    action: str = ""


class MqttResultOut(BaseModel):
    """Dạng EMQX đọc: `result` là allow hoặc deny."""

    result: Literal["allow", "deny"]
    is_superuser: bool = False


@internal.post("/auth", response_model=MqttResultOut)
async def mqtt_auth(body: MqttAuthIn, session: SessionDep) -> MqttResultOut:
    ok = await device.authenticate_device(
        session, clientid=body.clientid, username=body.username, password=body.password
    )
    if not ok:
        log.info("mqtt auth denied", extra={"username": body.username[:40]})
    return MqttResultOut(result="allow" if ok else "deny")


@internal.post("/acl", response_model=MqttResultOut)
async def mqtt_acl(body: MqttAclIn) -> MqttResultOut:
    ok = device.acl_allows(username=body.username, topic=body.topic, action=body.action)
    if not ok:
        log.info(
            "mqtt acl denied",
            extra={
                "username": body.username[:40],
                "topic": body.topic[:120],
                "action": body.action,
            },
        )
    return MqttResultOut(result="allow" if ok else "deny")
