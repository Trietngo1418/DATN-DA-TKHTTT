"""Tài khoản mẫu cho ba vai trò, để demo và để các nhóm khác đăng nhập thử.

Mật khẩu chung `SAMPLE_PASSWORD` ghi trong README backend. Chạy lại không tạo trùng và không
đổi mật khẩu của tài khoản đã có.
"""

from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.enums import UserRole
from app.modules.accounts import repo, service

SAMPLE_PASSWORD = "ueh-demo-2026"


@dataclass(frozen=True)
class SampleAccount:
    email: str
    role: UserRole
    full_name: str
    phone: str | None = None


SAMPLE_ACCOUNTS = (
    SampleAccount("quantri@ueh.edu.vn", UserRole.ADMIN, "Trần Minh Quân"),
    SampleAccount("vanhanh@ueh.edu.vn", UserRole.OPERATOR, "Lê Hoàng Hùng"),
    SampleAccount("lananh.nguyen@st.ueh.edu.vn", UserRole.RENTER, "Nguyễn Lan Anh", "0901234567"),
    SampleAccount("ha.pham@ueh.edu.vn", UserRole.RENTER, "Phạm Thu Hà", "0912345678"),
)


async def seed_accounts(sm: async_sessionmaker[AsyncSession]) -> int:
    """Thêm tài khoản mẫu còn thiếu (đã kích hoạt). Trả số tài khoản thêm mới."""
    added = 0
    async with sm() as session, session.begin():
        for a in SAMPLE_ACCOUNTS:
            if await repo.get_by_email(session, a.email) is not None:
                continue
            user = await service.create_account(
                session, email=a.email, password=SAMPLE_PASSWORD, role=a.role, full_name=a.full_name
            )
            user.phone = a.phone
            added += 1
    return added
