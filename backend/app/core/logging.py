"""Log JSON một dòng có `request_id`; che mật khẩu, OTP, token, khóa API trước khi ghi.

Middleware viết ASGI thuần (không dùng `BaseHTTPMiddleware`) để không đệm luồng SSE.
"""

import json
import logging
import re
import sys
import time
import uuid
from contextvars import ContextVar
from datetime import UTC, datetime
from typing import Any

from starlette.types import ASGIApp, Message, Receive, Scope, Send

REQUEST_ID_HEADER = "X-Request-ID"
HEALTH_PATH = "/api/v1/health"
_REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9-]{1,64}$")
_request_id: ContextVar[str | None] = ContextVar("request_id", default=None)

MASK = "***"
_SENSITIVE_KEYS = {
    "password",
    "otp",
    "token",
    "authorization",
    "api_key",
    "apikey",
    "secret",
    "cookie",
    "set_cookie",
}
_SENSITIVE_SUFFIXES = ("_password", "_otp", "_token", "_secret", "_api_key", "_authorization")

# Thuộc tính sẵn có của LogRecord; phần còn lại là `extra` do người gọi truyền.
_RECORD_ATTRS = set(logging.makeLogRecord({}).__dict__) | {
    "message",
    "asctime",
    "taskName",
    "color_message",  # uvicorn gắn thêm bản có mã màu ANSI, trùng với msg
}


def current_request_id() -> str | None:
    return _request_id.get()


def _is_sensitive(key: str) -> bool:
    # Tên header dùng gạch ngang (x-api-key, proxy-authorization): quy về gạch dưới.
    k = key.lower().replace("-", "_")
    return k in _SENSITIVE_KEYS or k.endswith(_SENSITIVE_SUFFIXES)


def redact(value: Any) -> Any:
    """Thay giá trị của khóa nhạy cảm bằng `***`, đi sâu vào dict và list lồng."""
    if isinstance(value, dict):
        return {
            k: MASK if isinstance(k, str) and _is_sensitive(k) else redact(v)
            for k, v in value.items()
        }
    if isinstance(value, list | tuple):
        return [redact(v) for v in value]
    return value


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        extra = {k: v for k, v in record.__dict__.items() if k not in _RECORD_ATTRS}
        extra.pop("request_id", None)
        extra.pop("exc", None)
        # extra đi trước để không ghi đè được các trường lõi bên dưới.
        entry: dict[str, Any] = redact(extra)
        entry.update(
            at=datetime.fromtimestamp(record.created, UTC).isoformat(),
            level=record.levelname.lower(),
            logger=record.name,
            msg=record.getMessage(),
        )
        request_id = getattr(record, "request_id", None) or current_request_id()
        if request_id:
            entry["request_id"] = request_id
        if record.exc_info:
            entry["exc"] = self.formatException(record.exc_info)
        # default=str: giá trị lạ (UUID, datetime) không làm hỏng dòng log.
        return json.dumps(entry, ensure_ascii=False, default=str)


def _drop_uvicorn_asgi_exception(record: logging.LogRecord) -> bool:
    # Lỗi 500 đã được handler của app ghi kèm request_id; uvicorn ghi lại lần nữa thì bỏ.
    return not (
        record.name == "uvicorn.error"
        and str(record.msg).startswith("Exception in ASGI application")
    )


def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(JsonFormatter())
    handler.addFilter(_drop_uvicorn_asgi_exception)
    root = logging.getLogger()
    root.handlers[:] = [handler]
    root.setLevel(level)
    # uvicorn tự gắn handler chữ thường; cho log của nó đi qua root để cũng là JSON.
    for name in ("uvicorn", "uvicorn.error"):
        uv_logger = logging.getLogger(name)
        uv_logger.handlers.clear()
        uv_logger.propagate = True
    # Access log của uvicorn in cả query string (có thể mang token): tắt hẳn,
    # RequestContextMiddleware đã ghi một dòng mỗi request.
    access = logging.getLogger("uvicorn.access")
    access.handlers.clear()
    access.propagate = False
    access.disabled = True


class RequestContextMiddleware:
    """Gắn `request_id` cho mỗi request, trả lại trong header, ghi một dòng log khi xong."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app
        self.log = logging.getLogger("app.request")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        incoming = ""
        for name, value in scope.get("headers", []):
            if name == b"x-request-id":
                incoming = value.decode("latin-1")
                break
        request_id = incoming if _REQUEST_ID_RE.fullmatch(incoming) else uuid.uuid4().hex
        # Không reset: handler lỗi 500 chạy ở lớp ngoài, sau khi middleware này thoát,
        # vẫn cần đọc được. Mỗi request chạy trong context riêng nên không rò sang request khác.
        _request_id.set(request_id)

        # None khi response chưa bắt đầu (client ngắt, task bị hủy); 500 khi app ném lỗi.
        status: int | None = None
        started = time.perf_counter()

        async def send_with_id(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
                headers = list(message.get("headers", []))
                headers.append((b"x-request-id", request_id.encode("latin-1")))
                message = {**message, "headers": headers}
            await send(message)

        try:
            await self.app(scope, receive, send_with_id)
        except Exception:
            if status is None:
                status = 500
            raise
        finally:
            path = scope.get("path")
            # Healthcheck của compose gọi 5 giây một lần: chỉ ghi ở mức DEBUG khi đạt.
            quiet = path == HEALTH_PATH and status == 200
            # Chỉ ghi path, không ghi query: EventSource mang token trên query.
            self.log.log(
                logging.DEBUG if quiet else logging.INFO,
                "request",
                extra={
                    "request_id": request_id,
                    "method": scope.get("method"),
                    "path": path,
                    "status": status,
                    "duration_ms": round((time.perf_counter() - started) * 1000, 1),
                },
            )
