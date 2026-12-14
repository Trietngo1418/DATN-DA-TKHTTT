"""Cổng MQTT (AD-6). Mô-đun nghiệp vụ chỉ gọi `publisher().publish(...)`.

`lifespan` của api gắn cầu nối thật (`bridge.MqttBridge`); kiểm thử gắn `RecordingPublisher`.
Chưa gắn gì (lệnh CLI, api tắt MQTT) thì bản tin bị bỏ và ghi log cảnh báo.
"""

import json
import logging
from dataclasses import dataclass, field
from typing import Any, Protocol

log = logging.getLogger(__name__)


class Publisher(Protocol):
    def publish(self, topic: str, payload: bytes, *, qos: int = 0, retain: bool = False) -> None:
        """Gửi không chặn; an toàn khi gọi từ bất kỳ luồng nào."""
        ...


class NullPublisher:
    def publish(self, topic: str, payload: bytes, *, qos: int = 0, retain: bool = False) -> None:
        log.warning("mqtt not connected, message dropped", extra={"topic": topic})


@dataclass
class Published:
    topic: str
    payload: bytes
    qos: int
    retain: bool

    def json(self) -> Any:
        return json.loads(self.payload)


@dataclass
class RecordingPublisher:
    """Bản giả cho kiểm thử: chỉ ghi lại."""

    messages: list[Published] = field(default_factory=list)
    connected: bool = True

    def publish(self, topic: str, payload: bytes, *, qos: int = 0, retain: bool = False) -> None:
        self.messages.append(Published(topic, payload, qos, retain))

    def on(self, topic: str) -> list[Published]:
        return [m for m in self.messages if m.topic == topic]


_publisher: Publisher = NullPublisher()


def publisher() -> Publisher:
    return _publisher


def connected() -> bool:
    """Cổng publish đang nối broker (NullPublisher: không)."""
    return bool(getattr(_publisher, "connected", False))


def set_publisher(p: Publisher | None) -> None:
    global _publisher
    _publisher = p if p is not None else NullPublisher()


def encode(payload: dict[str, Any]) -> bytes:
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode()
