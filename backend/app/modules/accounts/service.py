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
from app.core.config import get_settings
from app.core.enums import AccountStatus, RenterKind, UserRole
from app.core.errors import AppError
from app.integrations import email as mail
from app.integrations.email import templates
from app.modules.accounts import repo
from app.modules.accounts.models import AuthToken, OtpCode, UserAccount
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
LOGIN_MAX_FAILURES = 5
RESET_PURPOSE = "reset_password"
RESET_RESEND_COOLDOWN = timedelta(seconds=30)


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


# --- Đăng nhập (UC03) ---------------------------------------------------------------------------


class _LoginResult(Enum):
    OK = "ok"
    BAD = "bad"
    LOCKED = "locked"
    NOT_ACTIVATED = "not_activated"
    DISABLED = "disabled"


_dummy_hash: str | None = None


def _burn_time(password: str) -> None:
    """Email không có thì vẫn chạy bcrypt một lần, để thời gian trả lời không lộ email."""
    global _dummy_hash
    if _dummy_hash is None:
        _dummy_hash = security.hash_password("khong-co-tai-khoan")
    security.verify_password(password, _dummy_hash)


async def login(session: AsyncSession, *, email: str, password: str) -> UserAccount:
    """Kiểm email, mật khẩu (FR-03, NFR-06).

    Sai mật khẩu thì `INVALID_CREDENTIALS` cho cả email không có, để không lộ email nào đã đăng
    ký. Sai 5 lần liên tiếp thì Khóa đăng nhập tạm thời `login_lock_minutes` phút (cấu hình FR-55):
    lần thử sau đó, kể cả đúng mật khẩu, bị `LOGIN_LOCKED` kèm thời điểm mở. Hết hạn thì đăng
    nhập được; đăng nhập đúng thì bộ đếm về 0. Tài khoản chưa kích hoạt nhập đúng mật khẩu thì
    `ACCOUNT_NOT_ACTIVATED` để app mở màn kích hoạt. Khóa tài khoản (FR-31) không chặn đăng nhập.
    """
    email = normalize_email(email)
    locked_until = None
    async with session.begin():
        user = await repo.get_by_email(session, email, for_update=True)
        now = clock.now()
        if user is None:
            _burn_time(password)
            result = _LoginResult.BAD
        elif user.login_locked_until is not None and user.login_locked_until > now:
            locked_until = user.login_locked_until
            result = _LoginResult.LOCKED
        elif not security.verify_password(password, user.password_hash):
            failures = user.failed_logins + 1
            if failures >= LOGIN_MAX_FAILURES:
                minutes = await catalog_settings.get(session, "login_lock_minutes")
                user.login_locked_until = now + timedelta(minutes=minutes)
                # Hết khóa thì lại có đủ 5 lần thử.
                user.failed_logins = 0
            else:
                user.failed_logins = failures
            result = _LoginResult.BAD
        else:
            user.failed_logins = 0
            user.login_locked_until = None
            if user.status == AccountStatus.PENDING:
                result = _LoginResult.NOT_ACTIVATED
            elif user.status == AccountStatus.DISABLED:
                result = _LoginResult.DISABLED
            else:
                result = _LoginResult.OK
    if result == _LoginResult.BAD:
        raise AppError("INVALID_CREDENTIALS", "wrong email or password", status_code=401)
    if result == _LoginResult.LOCKED:
        assert locked_until is not None
        wait = max(1, int((locked_until - clock.now()).total_seconds() + 0.999))
        raise AppError(
            "LOGIN_LOCKED",
            "too many failed logins",
            status_code=429,
            details={"locked_until": locked_until.isoformat(), "retry_after_s": wait},
            headers={"Retry-After": str(wait)},
        )
    if result == _LoginResult.NOT_ACTIVATED:
        raise AppError(
            "ACCOUNT_NOT_ACTIVATED",
            "account not activated",
            status_code=403,
            details={"email": email},
        )
    if result == _LoginResult.DISABLED:
        raise AppError("ACCOUNT_DISABLED", "account disabled", status_code=403)
    assert user is not None
    return user


# --- Quên và đặt lại mật khẩu (UC04) ------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class ResetSent:
    email: str
    ttl_minutes: int
    email_sent: bool


def reset_link(token: str) -> str:
    base = get_settings().public_base_url.rstrip("/")
    return f"{base}/app/dat-mat-khau?token={token}"


async def issue_password_token(
    session: AsyncSession, user: UserAccount, purpose: str, ttl: timedelta
) -> str:
    """Hủy link cũ, tạo link một lần mới trong giao dịch của người gọi. Trả mã gốc để gửi thư.

    Dùng cho đặt lại mật khẩu (FR-04) và đặt mật khẩu lần đầu của nhân viên mới (FR-32, story 6.4,
    `purpose="set_password"`).
    """
    now = clock.now()
    await repo.retire_tokens(session, user.id, now)
    token = secrets.token_urlsafe(32)
    session.add(
        AuthToken(
            user_id=user.id,
            purpose=purpose,
            token_hash=security.hash_code("link", token),
            expires_at=now + ttl,
            created_at=now,
        )
    )
    await session.flush()
    return token


async def forgot_password(session: AsyncSession, *, email: str) -> ResetSent:
    """Gửi link đặt lại tới email đã đăng ký (mọi vai trò). Email chưa đăng ký thì 404 riêng."""
    email = normalize_email(email)
    ttl_minutes = get_settings().password_reset_ttl_minutes
    async with session.begin():
        user = await repo.get_by_email(session, email, for_update=True)
        if user is None or user.status == AccountStatus.DISABLED:
            raise AppError("EMAIL_NOT_REGISTERED", "email not registered", status_code=404)
        last = await repo.latest_token(session, user.id)
        now = clock.now()
        if last is not None and now - last.created_at < RESET_RESEND_COOLDOWN:
            wait = RESET_RESEND_COOLDOWN - (now - last.created_at)
            raise AppError(
                "RESET_TOO_SOON",
                "wait before requesting another link",
                status_code=429,
                details={"retry_after_s": max(1, int(wait.total_seconds() + 0.999))},
            )
        token = await issue_password_token(
            session, user, RESET_PURPOSE, timedelta(minutes=ttl_minutes)
        )
    sent = await mail.deliver(templates.password_reset(email, reset_link(token), ttl_minutes))
    return ResetSent(email=email, ttl_minutes=ttl_minutes, email_sent=sent)


async def _usable_token(session: AsyncSession, token: str, *, for_update: bool) -> AuthToken:
    row = await repo.get_token(session, security.hash_code("link", token), for_update=for_update)
    if row is None or row.used_at is not None:
        raise AppError("RESET_LINK_INVALID", "link unknown or already used", status_code=422)
    if row.expires_at <= clock.now():
        # Kèm email để màn có lối gửi lại link ngay (người mở link đã có quyền vào hộp thư đó).
        user = await repo.get(session, row.user_id)
        details = {"email": user.email} if user is not None else {}
        raise AppError("RESET_LINK_EXPIRED", "link expired", status_code=422, details=details)
    return row


async def check_reset_token(session: AsyncSession, *, token: str) -> str:
    """Email của link còn dùng được; link lạ, đã dùng hay hết hạn thì `AppError` 422."""
    async with session.begin():
        row = await _usable_token(session, token, for_update=False)
        user = await repo.get(session, row.user_id)
        assert user is not None
        return user.email


async def reset_password(session: AsyncSession, *, token: str, password: str) -> UserAccount:
    """Đặt mật khẩu mới bằng link một lần. `token_version` tăng nên mọi phiên cũ bị đăng xuất;
    Khóa đăng nhập tạm thời được gỡ. Link đặt mật khẩu lần đầu thì kích hoạt luôn tài khoản."""
    async with session.begin():
        row = await _usable_token(session, token, for_update=True)
        user = await repo.get(session, row.user_id, for_update=True)
        assert user is not None
        now = clock.now()
        row.used_at = now
        user.password_hash = security.hash_password(password)
        user.token_version += 1
        user.failed_logins = 0
        user.login_locked_until = None
        # Nhân viên chờ đặt mật khẩu mà dùng "Quên mật khẩu" (thư mời hết hạn) cũng được kích hoạt:
        # link trong thư đã chứng minh họ giữ email đó. Người thuê chờ kích hoạt vẫn đi qua OTP.
        staff = user.role != UserRole.RENTER.value
        if user.status == AccountStatus.PENDING and (row.purpose == "set_password" or staff):
            user.status = AccountStatus.ACTIVE.value
            user.activated_at = now
    return user


# --- Hồ sơ cá nhân và đổi mật khẩu (UC05) ------------------------------------------------------

NAME_MAX = 100
_PHONE_RE = re.compile(r"^0\d{9}$")


def normalize_phone(phone: str | None) -> str | None:
    """Bỏ dấu cách, dấu chấm, gạch; `+84` thành `0`. Rỗng thì `None`.

    Sai dạng (không phải 10 số bắt đầu bằng 0) thì `PHONE_INVALID`.
    """
    if phone is None:
        return None
    digits = re.sub(r"[\s.\-()]", "", phone)
    if digits == "":
        return None
    if digits.startswith("+84"):
        digits = "0" + digits[3:]
    if not _PHONE_RE.fullmatch(digits):
        raise AppError("PHONE_INVALID", "phone must be 10 digits starting with 0", status_code=422)
    return digits


async def update_profile(
    session: AsyncSession, user_id: uuid.UUID, *, full_name: str | None, phone: str | None
) -> UserAccount:
    """Sửa họ tên, số điện thoại của Người thuê. Email và loại Người thuê không sửa được."""
    name = " ".join((full_name or "").split()) or None
    if name is not None and len(name) > NAME_MAX:
        raise AppError("NAME_TOO_LONG", "full name too long", status_code=422)
    phone = normalize_phone(phone)
    async with session.begin():
        user = await repo.get(session, user_id, for_update=True)
        assert user is not None
        user.full_name = name
        user.phone = phone
    return user


async def change_password(
    session: AsyncSession, user_id: uuid.UUID, *, current: str, new: str
) -> UserAccount:
    """Đổi mật khẩu (mọi vai trò). Sai mật khẩu cũ thì `WRONG_PASSWORD`; trùng mật khẩu cũ thì
    `PASSWORD_UNCHANGED`. `token_version` tăng nên mọi phiên khác bị đăng xuất; router cấp lại
    phiên cho chính máy đang đổi."""
    async with session.begin():
        user = await repo.get(session, user_id, for_update=True)
        assert user is not None
        if not user.password_hash or not security.verify_password(current, user.password_hash):
            raise AppError("WRONG_PASSWORD", "current password is wrong", status_code=422)
        if current == new:
            raise AppError("PASSWORD_UNCHANGED", "new password equals current", status_code=422)
        user.password_hash = security.hash_password(new)
        user.token_version += 1
    return user
