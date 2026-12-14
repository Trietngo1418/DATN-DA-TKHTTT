"""Hợp đồng thiết bị (`docs/api/device-contract.md`) phía Xe: chủ đề, khóa bí mật, payload.

Trình giả lập không import mã backend (AD-1, AD-30): mọi thứ ở đây viết lại theo tài liệu.
"""

import hashlib
import hmac
import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

VERSION = 1
CONTROL_PREFIX = "sim/control/"
FLEET_TOPIC = CONTROL_PREFIX + "fleet"
CONTROL_FILTER = CONTROL_PREFIX + "#"
STATUS_TOPIC = "sim/status"


def telemetry_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/telemetry"


def ack_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/ack"


def cmd_topic(device_code: str) -> str:
    return f"v1/dev/{device_code}/cmd"


def device_secret(provision_key: str, device_code: str) -> str:
    """Khóa bí mật của Xe ảo: HMAC-SHA256(SIM_PROVISION_KEY, mã thiết bị), hex chữ thường."""
    return hmac.new(provision_key.encode(), device_code.encode(), hashlib.sha256).hexdigest()


def iso(at: datetime) -> str:
    return at.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        t = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return t if t.tzinfo else None


def encode(payload: dict[str, Any]) -> bytes:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()


def decode(raw: bytes) -> dict[str, Any] | None:
    try:
        data = json.loads(raw)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


@dataclass(frozen=True)
class Command:
    cmd_id: str
    kind: str
    expires_at: datetime


def parse_cmd(raw: bytes) -> Command | None:
    """`cmd` đúng hợp đồng thì trả Command; sai thì None (thiết bị bỏ qua, không trả lời)."""
    d = decode(raw)
    if d is None or d.get("v") != VERSION:
        return None
    cmd_id, kind, exp = d.get("cmd_id"), d.get("kind"), parse_time(d.get("expires_at"))
    if not isinstance(cmd_id, str) or kind not in ("lock", "unlock", "beep") or exp is None:
        return None
    return Command(cmd_id, kind, exp)


def ack_payload(cmd_id: str, lock: str, at: datetime, ok: bool = True) -> dict[str, Any]:
    return {"v": VERSION, "cmd_id": cmd_id, "ok": ok, "lock": lock, "ts": iso(at)}
