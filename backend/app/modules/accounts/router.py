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
    ChangePasswordIn,
    EmailIn,
    LoginIn,
    OkOut,
    OtpSentOut,
    PermissionsOut,
    ProfileIn,
    ProfileOut,
    RegisterIn,
    ResetCheckOut,
    ResetPasswordIn,
    ResetSentOut,
    SessionOut,
    TokenIn,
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


@auth.post(
    "/login",
    response_model=SessionOut,
    summary="Đăng nhập (mọi vai trò); trả JWT trong cookie httpOnly và trong body",
)
async def login(body: LoginIn, session: SessionDep, response: Response) -> SessionOut:
    user = await service.login(session, email=body.email, password=body.password)
    return open_session(response, user)


@auth.post("/logout", response_model=OkOut, summary="Đăng xuất: xóa cookie phiên")
async def logout(response: Response) -> OkOut:
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=get_settings().session_cookie_secure,
        samesite="lax",
    )
    return OkOut(ok=True)


@auth.post(
    "/password/forgot",
    response_model=ResetSentOut,
    summary="Gửi link đặt lại mật khẩu tới email đã đăng ký",
)
async def forgot_password(body: EmailIn, session: SessionDep) -> ResetSentOut:
    sent = await service.forgot_password(session, email=body.email)
    return ResetSentOut(email=sent.email, ttl_minutes=sent.ttl_minutes, email_sent=sent.email_sent)


@auth.post(
    "/password/check",
    response_model=ResetCheckOut,
    summary="Kiểm link đặt lại còn dùng được không (trước khi hiện ô mật khẩu)",
)
async def check_reset(body: TokenIn, session: SessionDep) -> ResetCheckOut:
    return ResetCheckOut(email=await service.check_reset_token(session, token=body.token))


@auth.post(
    "/password/reset",
    response_model=ResetCheckOut,
    summary="Đặt mật khẩu mới bằng link trong thư; mọi phiên cũ bị đăng xuất",
)
async def reset_password(body: ResetPasswordIn, session: SessionDep) -> ResetCheckOut:
    user = await service.reset_password(session, token=body.token, password=body.password)
    return ResetCheckOut(email=user.email)


@me.get("/profile", response_model=ProfileOut, summary="Hồ sơ của người gọi (mọi vai trò)")
async def my_profile(
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))], session: SessionDep
) -> ProfileOut:
    async with session.begin():
        row = await service.get_user(session, user.id)
    assert row is not None
    return profile_out(row)


@me.get(
    "/permissions",
    response_model=PermissionsOut,
    summary="Vai trò và tập quyền của người gọi",
)
async def my_permissions(
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))],
) -> PermissionsOut:
    return PermissionsOut(user_id=user.id, role=user.role, permissions=sorted(user.permissions))


@me.patch(
    "/profile",
    response_model=ProfileOut,
    summary="Sửa họ tên, số điện thoại (chỉ Người thuê; nhân viên 403)",
)
async def update_my_profile(
    body: ProfileIn,
    user: Annotated[CurrentUser, Depends(require(Perm.PROFILE_EDIT))],
    session: SessionDep,
) -> ProfileOut:
    row = await service.update_profile(session, user.id, full_name=body.full_name, phone=body.phone)
    return profile_out(row)


@me.post(
    "/password",
    response_model=SessionOut,
    summary="Đổi mật khẩu (mọi vai trò); phiên khác bị đăng xuất, phiên này được cấp lại",
)
async def change_my_password(
    body: ChangePasswordIn,
    user: Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))],
    session: SessionDep,
    response: Response,
) -> SessionOut:
    row = await service.change_password(
        session, user.id, current=body.current_password, new=body.new_password
    )
    return open_session(response, row)
