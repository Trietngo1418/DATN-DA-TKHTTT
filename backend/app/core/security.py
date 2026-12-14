"""Mật khẩu và JWT (AD-15, NFR-12).

- Mật khẩu: tối thiểu 8 ký tự, tối đa 72 byte UTF-8 (giới hạn của bcrypt). Schema dùng kiểu
  `Password` nên mật khẩu sai miền bị trả 422 trước khi tới service.
- Băm bằng bcrypt; CSDL chỉ có bản băm.
- JWT HS256 hạn 8 giờ, mang `sub` (id tài khoản), `role`, `tv` (token_version). Đổi hay đặt lại
  mật khẩu thì `token_version` tăng nên mọi token cũ bị từ chối ở `core.permissions.current_user`.
- Mã một lần (OTP, link đặt lại mật khẩu) lưu bằng `hash_code` (SHA-256), không lưu bản gốc.
"""

import hashlib
import logging
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Annotated

import bcrypt
import jwt
from pydantic import AfterValidator
from pydantic_core import PydanticCustomError

from app.core import clock
from app.core.config import get_settings
from app.core.errors import AppError

log = logging.getLogger("app.security")

PASSWORD_MIN_CHARS = 8
PASSWORD_MAX_BYTES = 72
TOKEN_TTL = timedelta(hours=8)
JWT_ALGORITHM = "HS256"
# Kiểm thử hạ xuống 4 cho nhanh (conftest); 12 là mặc định của bcrypt.
BCRYPT_ROUNDS = 12

_process_secret: str | None = None


def check_password(value: str) -> str:
    """Luật mật khẩu dùng chung cho schema và CLI. Sai thì ném lỗi có `type` riêng để
    frontend nói đúng lý do (ngắn quá, dài quá)."""
    if len(value) < PASSWORD_MIN_CHARS:
        raise PydanticCustomError(
            "password_too_short", "password must have at least {min} characters", {"min": 8}
        )
    if len(value.encode("utf-8")) > PASSWORD_MAX_BYTES:
        raise PydanticCustomError(
            "password_too_long", "password must be at most {max} bytes in UTF-8", {"max": 72}
        )
    return value


Password = Annotated[str, AfterValidator(check_password)]


def hash_password(password: str) -> str:
    check_password(password)
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(BCRYPT_ROUNDS)).decode("ascii")


def verify_password(password: str, password_hash: str | None) -> bool:
    if not password_hash:
        return False
    raw = password.encode("utf-8")
    if len(raw) > PASSWORD_MAX_BYTES:
        return False
    try:
        return bcrypt.checkpw(raw, password_hash.encode("ascii"))
    except ValueError:
        return False


def hash_code(purpose: str, value: str) -> str:
    """Bản băm của mã một lần. `purpose` tách miền để mã OTP không trùng nghĩa với link."""
    return hashlib.sha256(f"{purpose}:{value}".encode()).hexdigest()


def _secret() -> str:
    global _process_secret
    settings = get_settings()
    if settings.jwt_secret:
        if len(settings.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET phải dài ít nhất 32 ký tự.")
        return settings.jwt_secret
    if settings.app_profile == "demo":
        raise RuntimeError(
            'Thiếu JWT_SECRET: python -c "import secrets; print(secrets.token_hex(32))"'
        )
    if _process_secret is None:
        log.warning("JWT_SECRET trống: dùng khóa ngẫu nhiên, khởi động lại là mất phiên")
        _process_secret = secrets.token_hex(32)
    return _process_secret


@dataclass(frozen=True, slots=True)
class IssuedToken:
    token: str
    expires_at: datetime


@dataclass(frozen=True, slots=True)
class TokenClaims:
    user_id: uuid.UUID
    role: str
    token_version: int


def create_token(user_id: uuid.UUID, role: str, token_version: int) -> IssuedToken:
    now = clock.now()
    expires_at = now + TOKEN_TTL
    payload = {
        "sub": str(user_id),
        "role": role,
        "tv": token_version,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    return IssuedToken(jwt.encode(payload, _secret(), algorithm=JWT_ALGORITHM), expires_at)


def _unauthenticated(reason: str) -> AppError:
    return AppError("UNAUTHENTICATED", reason, status_code=401)


def decode_token(token: str) -> TokenClaims:
    """Giải và kiểm chữ ký, hạn của JWT theo đồng hồ của app. Sai thì ném `AppError` 401."""
    try:
        payload = jwt.decode(
            token,
            _secret(),
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "exp", "tv", "role"], "verify_exp": False},
        )
    except jwt.PyJWTError as e:
        raise _unauthenticated("invalid token") from e
    # Hạn kiểm bằng core.clock để đồng hồ giả của kiểm thử áp dụng được.
    exp = payload.get("exp")
    if not isinstance(exp, int) or clock.now().timestamp() >= exp:
        raise _unauthenticated("token expired")
    try:
        return TokenClaims(uuid.UUID(payload["sub"]), str(payload["role"]), int(payload["tv"]))
    except (ValueError, TypeError) as e:
        raise _unauthenticated("invalid token") from e
