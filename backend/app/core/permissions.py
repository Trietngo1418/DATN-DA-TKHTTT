"""Ma trận quyền của PRD §2.4 ở một chỗ (AD-16) và dependency xác thực (AD-15).

Vùng đường dẫn:
- `/api/v1/public/*`, `/api/v1/auth/*`, `/api/v1/payments/*`: không cần token.
- `/api/v1/me/*`: tài nguyên của chính người gọi. Luôn lọc theo `user.id`, không bao giờ nhận
  id người dùng trong đường dẫn hay tham số.
- `/api/v1/staff/*`: Nhân viên vận hành và Quản trị viên.

**Mọi** endpoint ngoài ba vùng không cần token phải khai báo `Depends(require(Perm.…))`;
`tests/test_permissions.py` quét router và trượt nếu thiếu.

Cách dùng trong router:

    from typing import Annotated
    from fastapi import APIRouter, Depends
    from app.core.permissions import CurrentUser, Perm, require

    staff = APIRouter(prefix="/staff", tags=["fleet"])

    # Cần người gọi: nhận `CurrentUser` làm tham số.
    @staff.get("/vehicles")
    async def list_vehicles(user: Annotated[CurrentUser, Depends(require(Perm.VEHICLES_VIEW))]):
        ...

    # Không cần người gọi: khai báo trong `dependencies`.
    @staff.put("/tariffs", dependencies=[Depends(require(Perm.TARIFF_MANAGE))])
    async def put_tariffs(...): ...

    # Cả router chung một quyền: APIRouter(prefix=..., dependencies=[Depends(require(...))]).

`require(A, B)` đòi đủ cả A và B. Không có token hoặc token hỏng, hết hạn, đã bị thu hồi
(đổi mật khẩu) thì 401 `UNAUTHENTICATED`; thiếu quyền thì 403 `FORBIDDEN`. Trường chỉ Quản trị
viên được thấy (Cước, tiền hoàn) thì router chọn schema theo `user.has(Perm.TRIPS_FARE)`,
không gán `null`.

Token nhận từ header `Authorization: Bearer <jwt>` (Swagger, Postman) hoặc cookie httpOnly
`SESSION_COOKIE` (trình duyệt). Khóa tài khoản Người thuê (FR-31) không thu hồi token.
"""

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from enum import StrEnum
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core import security
from app.core.deps import SessionDep
from app.core.enums import AccountStatus, UserRole
from app.core.errors import AppError

SESSION_COOKIE = "ueh_session"


class Perm(StrEnum):
    """Quyền theo từng dòng của ma trận PRD §2.4."""

    # Mọi vai trò có tài khoản: xem hồ sơ của mình, đổi mật khẩu, xem tập quyền.
    ACCOUNT_SELF = "account.self"
    # Người thuê
    PROFILE_EDIT = "profile.edit"
    RENT = "rent"  # thuê xe, Đặt giữ, kết thúc Chuyến
    WALLET_OWN = "wallet.own"  # nạp tiền, xem Giao dịch của mình
    TRIPS_OWN = "trips.own"  # lịch sử Chuyến, Điểm lái của mình
    DAMAGE_REPORT = "damage.report"  # gửi Báo hỏng, kèm ảnh
    COMPLAINT_SUBMIT = "complaint.submit"
    SUPPORT_TRACK = "support.track"  # theo dõi khiếu nại, Báo hỏng, thông báo của mình
    CHATBOT = "chatbot"
    # Nhân viên vận hành (Quản trị viên có tất cả)
    FLEET_VIEW = "fleet.view"  # bản đồ đội xe, Cảnh báo, cảnh 3D
    FLEET_COMMAND = "fleet.command"  # Lệnh xe, chuyển bảo trì
    ALERT_HANDLE = "alert.handle"
    DAMAGE_HANDLE = "damage.handle"  # xử lý Báo hỏng, xác nhận phân loại ảnh
    TRIPS_VIEW = "trips.view"  # danh sách, chi tiết Chuyến của mọi Người thuê, không có Cước
    VIOLATION_REVIEW = "violation.review"  # xem Ảnh trả xe, Ảnh đội mũ, xét Cờ vi phạm
    VEHICLES_VIEW = "vehicles.view"
    RENTERS_VIEW = "renters.view"
    DRIVING_SCORE_VIEW = "driving_score.view"
    REPORTS_OPS = "reports.ops"  # thống kê vận hành, không có doanh thu
    FORECAST_VIEW = "forecast.view"  # dự báo nhu cầu, Nguy cơ hỏng
    SIMULATOR_CONTROL = "simulator.control"
    # Chỉ Quản trị viên
    TRIPS_FARE = "trips.fare"  # thấy Cước, tiền hoàn
    WALLET_MANAGE = "wallet.manage"  # Giao dịch từng Người thuê, nạp, hoàn thủ công
    COMPLAINT_DECIDE = "complaint.decide"
    CATALOG_MANAGE = "catalog.manage"  # thêm, sửa, xóa Xe, Bãi xe, vùng
    RENTERS_LOCK = "renters.lock"  # Khóa tài khoản
    STAFF_MANAGE = "staff.manage"
    TARIFF_MANAGE = "tariff.manage"
    REPORTS_REVENUE = "reports.revenue"  # doanh thu, xuất Excel
    BEHAVIOR_VIEW = "behavior.view"  # Nhóm hành vi
    AUDIT_VIEW = "audit.view"
    SETTINGS_MANAGE = "settings.manage"


_RENTER = frozenset(
    {
        Perm.ACCOUNT_SELF,
        Perm.PROFILE_EDIT,
        Perm.RENT,
        Perm.WALLET_OWN,
        Perm.TRIPS_OWN,
        Perm.DAMAGE_REPORT,
        Perm.COMPLAINT_SUBMIT,
        Perm.SUPPORT_TRACK,
        Perm.CHATBOT,
    }
)
_OPERATOR = frozenset(
    {
        Perm.ACCOUNT_SELF,
        Perm.FLEET_VIEW,
        Perm.FLEET_COMMAND,
        Perm.ALERT_HANDLE,
        Perm.DAMAGE_HANDLE,
        Perm.TRIPS_VIEW,
        Perm.VIOLATION_REVIEW,
        Perm.VEHICLES_VIEW,
        Perm.RENTERS_VIEW,
        Perm.DRIVING_SCORE_VIEW,
        Perm.REPORTS_OPS,
        Perm.FORECAST_VIEW,
    }
)
_ADMIN_ONLY = frozenset(
    {
        # Bảng kịch bản Trình giả lập chỉ cho Quản trị viên khi demo (addendum PRD §4.12).
        Perm.SIMULATOR_CONTROL,
        Perm.TRIPS_FARE,
        Perm.WALLET_MANAGE,
        Perm.COMPLAINT_DECIDE,
        Perm.CATALOG_MANAGE,
        Perm.RENTERS_LOCK,
        Perm.STAFF_MANAGE,
        Perm.TARIFF_MANAGE,
        Perm.REPORTS_REVENUE,
        Perm.BEHAVIOR_VIEW,
        Perm.AUDIT_VIEW,
        Perm.SETTINGS_MANAGE,
    }
)

ROLE_PERMS: dict[UserRole, frozenset[Perm]] = {
    UserRole.RENTER: _RENTER,
    UserRole.OPERATOR: _OPERATOR,
    # Quản trị viên gồm mọi quyền của Nhân viên vận hành (PRD §2.4).
    UserRole.ADMIN: _OPERATOR | _ADMIN_ONLY,
}


@dataclass(frozen=True, slots=True)
class CurrentUser:
    """Người gọi đã xác thực. Không phải ORM object: dùng được sau khi phiên CSDL đóng."""

    id: uuid.UUID
    email: str
    role: UserRole
    renter_kind: str | None
    account_locked: bool
    token_version: int

    @property
    def permissions(self) -> frozenset[Perm]:
        return ROLE_PERMS[self.role]

    def has(self, *perms: Perm) -> bool:
        return set(perms) <= self.permissions


_bearer = HTTPBearer(
    auto_error=False,
    scheme_name="Bearer",
    description="JWT trong trường `access_token` của POST /api/v1/auth/login",
)


async def current_user(
    request: Request,
    session: SessionDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
) -> CurrentUser:
    """Người gọi theo JWT trong header Bearer, không có thì trong cookie phiên."""
    # Import muộn: core không phụ thuộc mô-đun lúc nạp (mô-đun lại import core).
    from app.modules.accounts.models import UserAccount

    token = credentials.credentials if credentials else request.cookies.get(SESSION_COOKIE)
    if not token:
        raise AppError("UNAUTHENTICATED", "missing token", status_code=401)
    claims = security.decode_token(token)
    # Đọc trong giao dịch riêng rồi đóng, để service của endpoint còn mở được `session.begin()`.
    async with session.begin():
        row = await session.get(UserAccount, claims.user_id)
        valid = (
            row is not None
            and row.status == AccountStatus.ACTIVE
            and row.token_version == claims.token_version
            and row.role == claims.role
        )
        if not valid or row is None:
            raise AppError("UNAUTHENTICATED", "token revoked", status_code=401)
        user = CurrentUser(
            id=row.id,
            email=row.email,
            role=UserRole(row.role),
            renter_kind=row.renter_kind,
            account_locked=row.account_locked,
            token_version=row.token_version,
        )
    return user


CurrentUserDep = Annotated[CurrentUser, Depends(current_user)]


def require(*perms: Perm) -> Callable[..., Awaitable[CurrentUser]]:
    """Dependency kiểm người gọi có đủ các quyền `perms`; trả `CurrentUser`."""
    if not perms:
        raise ValueError("require() cần ít nhất một quyền")
    needed = frozenset(perms)

    async def check(user: CurrentUserDep) -> CurrentUser:
        missing = needed - user.permissions
        if missing:
            raise AppError(
                "FORBIDDEN",
                "missing permission",
                status_code=403,
                details={"missing": sorted(missing)},
            )
        return user

    # Dấu để kiểm thử quét router nhận ra endpoint đã khai báo quyền.
    check.required_perms = needed  # type: ignore[attr-defined]
    check.__name__ = "require_" + "_".join(sorted(p.name.lower() for p in needed))
    return check


def declared_perms(call: object) -> frozenset[Perm] | None:
    """Tập quyền của một dependency tạo bởi `require`, hoặc None nếu không phải."""
    return getattr(call, "required_perms", None)
