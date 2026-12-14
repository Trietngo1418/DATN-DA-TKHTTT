"""Bảng do accounts sở hữu (D1, AD-2): `user_account`, `otp_code`, `auth_token`.

Email lưu chữ thường (service chuẩn hóa trước khi ghi). Mật khẩu chỉ lưu bản băm bcrypt
(NFR-12); nhân viên mới tạo chưa đặt mật khẩu thì `password_hash` rỗng.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import AccountStatus, RenterKind, UserRole, check_sql

# Mục đích của link một lần: đặt lại mật khẩu (FR-04), đặt mật khẩu lần đầu của nhân viên (FR-32).
TOKEN_PURPOSES = ("reset_password", "set_password")


class UserAccount(Base):
    __tablename__ = "user_account"
    __table_args__ = (
        CheckConstraint(check_sql("role", UserRole), name="ck_user_account_role"),
        CheckConstraint(check_sql("status", AccountStatus), name="ck_user_account_status"),
        CheckConstraint(
            check_sql("renter_kind", RenterKind, nullable=True), name="ck_user_account_renter_kind"
        ),
        # Người thuê luôn có loại (Sinh viên, Giảng viên/Nhân viên); nhân viên thì không.
        CheckConstraint(
            "(role = 'renter') = (renter_kind IS NOT NULL)", name="ck_user_account_renter_has_kind"
        ),
        CheckConstraint("email = lower(email)", name="ck_user_account_email_lower"),
        CheckConstraint("failed_logins >= 0", name="ck_user_account_failed_logins"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    email: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    password_hash: Mapped[str | None] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    renter_kind: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    full_name: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(Text)
    # Khóa tài khoản do Quản trị viên đặt (FR-31): chặn Đặt giữ và mở khóa, không chặn đăng nhập.
    account_locked: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    # Đếm sai mật khẩu liên tiếp và Khóa đăng nhập tạm thời (NFR-06).
    failed_logins: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    login_locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Tăng khi đổi, đặt lại mật khẩu hay vô hiệu hóa: mọi JWT cũ hết hiệu lực (AD-15).
    token_version: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    # Lúc đồng ý điều khoản và cho phép vị trí khi đăng ký (NFR-05); tài khoản tạo bằng CLI để rỗng.
    consented_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    activated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class OtpCode(Base):
    """Mã OTP kích hoạt tài khoản (FR-02): lưu bản băm, dùng một lần, có hạn (AD-15).

    `used_at` có giá trị thì mã hết dùng được: đã kích hoạt, đã bị mã mới thay, hoặc nhập sai
    quá số lần cho phép.
    """

    __tablename__ = "otp_code"
    __table_args__ = (CheckConstraint("attempts >= 0", name="ck_otp_code_attempts"),)

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user_account.id", ondelete="CASCADE"), nullable=False, index=True
    )
    code_hash: Mapped[str] = mapped_column(Text, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class AuthToken(Base):
    """Link một lần trong thư (đặt lại, đặt mật khẩu lần đầu): lưu bản băm, có hạn (AD-15)."""

    __tablename__ = "auth_token"
    __table_args__ = (
        CheckConstraint(
            "purpose IN (" + ", ".join(f"'{p}'" for p in TOKEN_PURPOSES) + ")",
            name="ck_auth_token_purpose",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user_account.id", ondelete="CASCADE"), nullable=False, index=True
    )
    purpose: Mapped[str] = mapped_column(Text, nullable=False)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )
