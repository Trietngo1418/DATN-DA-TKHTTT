"""Dạng lỗi thống nhất: `{"error": {"code", "message", "details"}}` cho mọi phản hồi lỗi.

`code` là mã máy SCREAMING_SNAKE, frontend ánh xạ sang chữ tiếng Việt (AD-26).
`message` chỉ để gỡ lỗi, không hiện cho người dùng.
"""

import logging
import re
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import REQUEST_ID_HEADER, current_request_id

log = logging.getLogger("app.errors")

_CODE_RE = re.compile(r"^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$")

# Mã còn lại thành HTTP_<status>. 422 và 500 trùng mã của handler riêng để client chỉ gặp một mã.
_HTTP_CODES = {
    401: "UNAUTHENTICATED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    422: "VALIDATION_FAILED",
    500: "INTERNAL_ERROR",
}


class ErrorBody(BaseModel):
    code: str = Field(examples=["VALIDATION_FAILED"])
    message: str
    details: dict[str, Any] = Field(default_factory=dict)


class ErrorOut(BaseModel):
    """Phản hồi lỗi chuẩn của mọi endpoint."""

    error: ErrorBody


class AppError(Exception):
    """Lỗi nghiệp vụ có mã ổn định. Mô-đun chỉ cần `raise AppError(...)`."""

    def __init__(
        self,
        code: str,
        message: str = "",
        *,
        status_code: int = 400,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        if not _CODE_RE.fullmatch(code):
            raise ValueError(f"Mã lỗi phải viết SCREAMING_SNAKE: {code!r}")
        super().__init__(message or code)
        self.code = code
        self.message = message or code
        self.status_code = status_code
        self.details = details or {}
        self.headers = headers


def error_response(
    status_code: int,
    code: str,
    message: str,
    details: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body = ErrorOut(error=ErrorBody(code=code, message=message, details=details or {}))
    return JSONResponse(body.model_dump(mode="json"), status_code=status_code, headers=headers)


async def _app_error(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, AppError)
    return error_response(exc.status_code, exc.code, exc.message, exc.details, exc.headers)


async def _validation_error(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, RequestValidationError)
    # Không trả lại `input`: giá trị gốc có thể là mật khẩu hay OTP.
    fields = [
        {"loc": [str(part) for part in err.get("loc", ())], "type": err.get("type", "")}
        for err in exc.errors()
    ]
    return error_response(422, "VALIDATION_FAILED", "request validation failed", {"fields": fields})


async def _http_error(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, StarletteHTTPException)
    code = _HTTP_CODES.get(exc.status_code, f"HTTP_{exc.status_code}")
    message = exc.detail if isinstance(exc.detail, str) else code
    details = exc.detail if isinstance(exc.detail, dict) else {}
    return error_response(exc.status_code, code, message, details, headers=exc.headers)


async def _unhandled_error(_: Request, exc: Exception) -> JSONResponse:
    request_id = current_request_id()
    log.error("unhandled exception", exc_info=exc, extra={"request_id": request_id})
    headers = {REQUEST_ID_HEADER: request_id} if request_id else None
    return error_response(500, "INTERNAL_ERROR", "internal server error", headers=headers)


def install_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, _app_error)
    app.add_exception_handler(RequestValidationError, _validation_error)
    app.add_exception_handler(StarletteHTTPException, _http_error)
    app.add_exception_handler(Exception, _unhandled_error)
