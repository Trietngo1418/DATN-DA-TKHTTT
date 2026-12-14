"""Nghiệp vụ accounts (UC01–UC05).

Hàm router gọi (`register`, `verify_otp`, `resend_otp`, …) tự mở một giao dịch
`async with session.begin()`, gửi thư sau khi commit (AD-3). `create_account` chạy trong giao
dịch người gọi đã mở (CLI, seed, kiểm thử) và không commit.

Lỗi nghiệp vụ là `AppError` có mã ổn định; frontend ánh xạ mã sang chữ (AD-26). Chỗ phải ghi
CSDL rồi mới báo lỗi (đếm sai OTP) thì kết thúc giao dịch trước, ném lỗi sau.
"""

import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import timedelta
from enum import Enum

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, security
from app.core.enums import AccountStatus, RenterKind, UserRole
from app.core.errors import AppError
from app.integrations import email as mail
from app.integrations.email import templates
from app.modules.accounts import repo
from app.modules.accounts.models import OtpCode, UserAccount
from app.modules.catalog import settings as catalog_settings

# Đuôi email trường quyết định loại Người thuê (FR-01).
UEH_DOMAINS: dict[str, RenterKind] = {
    "st.ueh.edu.vn": RenterKind.STUDENT,
    "ueh.edu.vn": RenterKind.STAFF,
}
_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

OTP_PURPOSE = "otp_activation"
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN = timedelta(seconds=30)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def renter_kind_for(email: str) -> RenterKind | None:
    """Loại Người thuê theo đuôi email; email ngoài trường thì None."""
    domain = normalize_email(email).rpartition("@")[2]
    return UEH_DOMAINS.get(domain)


async def create_account(
    session: AsyncSession,
    *,
    email: str,
    password: str | None,
    role: UserRole,
    full_name: str | None = None,
    status: AccountStatus = AccountStatus.ACTIVE,
) -> UserAccount:
    """Tạo tài khoản trong giao dịch của người gọi. Email đã có thì `AppError` 409 `EMAIL_TAKEN`.

    Người thuê phải có email trường (loại suy ra từ đuôi); nhân viên thì email nào cũng được.
    """
    email = normalize_email(email)
    renter_kind = None
    if role == UserRole.RENTER:
        renter_kind = renter_kind_for(email)
        if renter_kind is None:
            raise AppError("EMAIL_NOT_UEH", "renter email must be a UEH address", status_code=422)
    if await repo.get_by_email(session, email) is not None:
        raise AppError("EMAIL_TAKEN", "email already registered", status_code=409)
    now = clock.now()
    user = UserAccount(
        email=email,
        password_hash=security.hash_password(password) if password else None,
        role=role.value,
        renter_kind=renter_kind.value if renter_kind else None,
        status=status.value,
        full_name=full_name,
        activated_at=now if status == AccountStatus.ACTIVE else None,
        created_at=now,
    )
    session.add(user)
    try:
        await session.flush()
    except IntegrityError as e:
        # Hai lượt đăng ký cùng email chạy song song: lượt sau vấp ràng buộc UNIQUE.
        raise AppError("EMAIL_TAKEN", "email already registered", status_code=409) from e
    return user


async def get_user(session: AsyncSession, user_id: uuid.UUID) -> UserAccount | None:
    return await repo.get(session, user_id)


# --- Đăng ký và OTP (UC01, UC02) -------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class OtpSent:
    email: str
    renter_kind: RenterKind
    otp_ttl_minutes: int
    email_sent: bool


async def _issue_otp(session: AsyncSession, user: UserAccount) -> tuple[str, int]:
    """Hủy mã cũ còn dùng được, tạo mã mới 6 số. Trả mã gốc (chỉ để gửi thư) và hạn (phút)."""
    now = clock.now()
    await repo.retire_otps(session, user.id, now)
    ttl = await catalog_settings.get(session, "otp_ttl_minutes")
    code = f"{secrets.randbelow(10**6):06d}"
    session.add(
        OtpCode(
            user_id=user.id,
            code_hash=security.hash_code(OTP_PURPOSE, f"{user.id}:{code}"),
            expires_at=now + timedelta(minutes=ttl),
            created_at=now,
        )
    )
    await session.flush()
    return code, ttl


async def register(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    accept_terms: bool,
    allow_location: bool,
) -> OtpSent:
    """Tạo Người thuê chờ kích hoạt và gửi mã OTP (FR-01, FR-02, NFR-05)."""
    email = normalize_email(email)
    if not _EMAIL_RE.fullmatch(email):
        raise AppError("EMAIL_INVALID", "malformed email", status_code=422)
    kind = renter_kind_for(email)
    if kind is None:
        raise AppError("EMAIL_NOT_UEH", "renter email must be a UEH address", status_code=422)
    if not accept_terms:
        raise AppError("TERMS_NOT_ACCEPTED", "terms must be accepted", status_code=422)
    if not allow_location:
        raise AppError("LOCATION_NOT_ALLOWED", "location permission required", status_code=422)
    async with session.begin():
        existing = await repo.get_by_email(session, email)
        if existing is not None:
            raise AppError(
                "EMAIL_TAKEN",
                "email already registered",
                status_code=409,
                details={"activated": existing.status != AccountStatus.PENDING},
            )
        user = await create_account(
            session,
            email=email,
            password=password,
            role=UserRole.RENTER,
            status=AccountStatus.PENDING,
        )
        user.consented_at = clock.now()
        code, ttl = await _issue_otp(session, user)
    sent = await mail.deliver(templates.activation_otp(email, code, ttl))
    return OtpSent(email=email, renter_kind=kind, otp_ttl_minutes=ttl, email_sent=sent)


async def resend_otp(session: AsyncSession, *, email: str) -> OtpSent:
    """Hủy mã cũ, gửi mã mới. Cách lần gửi trước dưới 30 giây thì 429 `OTP_RESEND_TOO_SOON`."""
    email = normalize_email(email)
    async with session.begin():
        user = await repo.get_by_email(session, email, for_update=True)
        if user is None or user.status == AccountStatus.DISABLED or user.role != UserRole.RENTER:
            raise AppError("EMAIL_NOT_REGISTERED", "email not registered", status_code=404)
        if user.status == AccountStatus.ACTIVE:
            raise AppError("ALREADY_ACTIVATED", "account already activated", status_code=409)
        last = await repo.latest_otp(session, user.id, unused_only=False)
        now = clock.now()
        if last is not None and now - last.created_at < OTP_RESEND_COOLDOWN:
            wait = OTP_RESEND_COOLDOWN - (now - last.created_at)
            raise AppError(
                "OTP_RESEND_TOO_SOON",
                "wait before requesting another code",
                status_code=429,
                details={"retry_after_s": max(1, int(wait.total_seconds() + 0.999))},
            )
        code, ttl = await _issue_otp(session, user)
        kind = RenterKind(user.renter_kind)
    sent = await mail.deliver(templates.activation_otp(email, code, ttl))
    return OtpSent(email=email, renter_kind=kind, otp_ttl_minutes=ttl, email_sent=sent)


class _OtpResult(Enum):
    OK = "ok"
    INVALID = "invalid"
    EXPIRED = "expired"
    LOCKED = "locked"


async def verify_otp(session: AsyncSession, *, email: str, code: str) -> UserAccount:
    """Kích hoạt tài khoản bằng mã OTP. Sai thì `OTP_INVALID` (kèm số lần còn lại), hết hạn
    hoặc mã đã bị thay thì `OTP_EXPIRED`, sai quá 5 lần thì `OTP_TOO_MANY_ATTEMPTS`."""
    email = normalize_email(email)
    code = code.strip()
    attempts_left = 0
    async with session.begin():
        user = await repo.get_by_email(session, email, for_update=True)
        if user is not None and user.status == AccountStatus.ACTIVE:
            raise AppError("ALREADY_ACTIVATED", "account already activated", status_code=409)
        otp = None
        if user is not None and user.status == AccountStatus.PENDING:
            otp = await repo.latest_otp(session, user.id, unused_only=True, for_update=True)
        now = clock.now()
        if user is None or user.status != AccountStatus.PENDING:
            result = _OtpResult.INVALID
        elif otp is None or otp.expires_at <= now:
            result = _OtpResult.EXPIRED
        elif not (len(code) == 6 and code.isdigit()) or not secrets.compare_digest(
            otp.code_hash, security.hash_code(OTP_PURPOSE, f"{user.id}:{code}")
        ):
            otp.attempts += 1
            attempts_left = OTP_MAX_ATTEMPTS - otp.attempts
            if attempts_left <= 0:
                otp.used_at = now
                result = _OtpResult.LOCKED
            else:
                result = _OtpResult.INVALID
        else:
            otp.used_at = now
            user.status = AccountStatus.ACTIVE.value
            user.activated_at = now
            result = _OtpResult.OK
    if result == _OtpResult.EXPIRED:
        raise AppError("OTP_EXPIRED", "code expired or replaced", status_code=422)
    if result == _OtpResult.LOCKED:
        raise AppError("OTP_TOO_MANY_ATTEMPTS", "too many wrong codes", status_code=422)
    if result == _OtpResult.INVALID:
        raise AppError(
            "OTP_INVALID",
            "wrong code",
            status_code=422,
            details={"attempts_left": attempts_left} if attempts_left else {},
        )
    assert user is not None
    return user
