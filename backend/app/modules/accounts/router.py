"""Endpoint của accounts: `/auth/*` (không cần token) và `/me/*` (của chính người gọi)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Response, status

from app.core import security
from app.core.config import get_settings
from app.core.deps import SessionDep
from app.core.permissions import SESSION_COOKIE, CurrentUser, Perm, require
from app.modules.accounts import service
from app.modules.accounts.models import UserAccount
from app.modules.accounts.schemas import (
    EmailIn,
    OtpSentOut,
    PermissionsOut,
    ProfileOut,
    RegisterIn,
    SessionOut,
    VerifyOtpIn,
)

auth = APIRouter(prefix="/auth", tags=["accounts"])
me = APIRouter(prefix="/me", tags=["accounts"])


def profile_out(user: UserAccount) -> ProfileOut:
    return ProfileOut(
        id=user.id,
        email=user.email,
        role=user.role,
        renter_kind=user.renter_kind,
        full_name=user.full_name,
        phone=user.phone,
    )


def open_session(response: Response, user: UserAccount) -> SessionOut:
    """Cấp JWT, đặt cookie httpOnly; Secure; SameSite=Lax và trả cả trong body (AD-15)."""
    issued = security.create_token(user.id, user.role, user.token_version)
    response.set_cookie(
        SESSION_COOKIE,
        issued.token,
        max_age=int(security.TOKEN_TTL.total_seconds()),
        httponly=True,
        secure=get_settings().session_cookie_secure,
        samesite="lax",
        path="/",
    )
    return SessionOut(
        access_token=issued.token, expires_at=issued.expires_at, user=profile_out(user)
    )


def _otp_sent(sent: service.OtpSent) -> OtpSentOut:
    return OtpSentOut(
        email=sent.email,
        renter_kind=sent.renter_kind,
        otp_ttl_minutes=sent.otp_ttl_minutes,
        email_sent=sent.email_sent,
    )


@auth.post(
    "/register",
    response_model=OtpSentOut,
    status_code=status.HTTP_201_CREATED,
    summary="Đăng ký Người thuê bằng email trường; gửi mã OTP kích hoạt",
)
async def register(body: RegisterIn, session: SessionDep) -> OtpSentOut:
    sent = await service.register(
        session,
        email=body.email,
        password=body.password,
        accept_terms=body.accept_terms,
        allow_location=body.allow_location,
    )
    return _otp_sent(sent)


@auth.post(
    "/resend-otp",
    response_model=OtpSentOut,
    summary="Gửi lại mã OTP; mã cũ hết hiệu lực",
)
async def resend_otp(body: EmailIn, session: SessionDep) -> OtpSentOut:
    return _otp_sent(await service.resend_otp(session, email=body.email))


@auth.post(
    "/verify-otp",
    response_model=SessionOut,
    summary="Kích hoạt tài khoản bằng mã OTP; đúng thì đăng nhập luôn",
)
async def verify_otp(body: VerifyOtpIn, session: SessionDep, response: Response) -> SessionOut:
    user = await service.verify_otp(session, email=body.email, code=body.code)
    return open_session(response, user)


@me.get(
    "/permissions",
    response_model=PermissionsOut,
    summary="Vai trò và tập quyền của người gọi",
)
async def my_permissions(
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))],
) -> PermissionsOut:
    return PermissionsOut(role=user.role, permissions=sorted(user.permissions))
