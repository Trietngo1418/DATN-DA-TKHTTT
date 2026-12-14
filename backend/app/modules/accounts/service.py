"""Nghiệp vụ accounts (UC01–UC05). Hàm nhận phiên của người gọi; hàm có tên `*_tx` tự mở
giao dịch, hàm còn lại chạy trong giao dịch người gọi đã mở và không commit.
"""

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock, security
from app.core.enums import AccountStatus, RenterKind, UserRole
from app.core.errors import AppError
from app.modules.accounts import repo
from app.modules.accounts.models import UserAccount

# Đuôi email trường quyết định loại Người thuê (FR-01).
UEH_DOMAINS: dict[str, RenterKind] = {
    "st.ueh.edu.vn": RenterKind.STUDENT,
    "ueh.edu.vn": RenterKind.STAFF,
}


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
    await session.flush()
    return user


async def get_user(session: AsyncSession, user_id: uuid.UUID) -> UserAccount | None:
    return await repo.get(session, user_id)
