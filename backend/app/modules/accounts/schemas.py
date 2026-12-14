"""Schema API của accounts. Không bao giờ có `password_hash`, mã OTP hay mã link."""

from pydantic import BaseModel, Field

from app.core.enums import UserRole
from app.core.permissions import Perm


class PermissionsOut(BaseModel):
    """Tập quyền của người gọi để frontend ẩn menu (AD-16)."""

    role: UserRole
    permissions: list[Perm] = Field(examples=[["account.self", "fleet.view"]])
