"""Phát ảnh riêng tư (AD-24, NFR-24): `GET /api/v1/media/<khóa>`.

Nhân viên vận hành và Quản trị viên xem mọi ảnh. Người thuê chỉ xem ảnh của mình: mỗi mô-đun
chủ dữ liệu đăng ký một hàm tìm chủ của khóa bằng `register_media_access` (`maintenance` cho ảnh
Báo hỏng; `trips` cho Ảnh trả xe, Ảnh đội mũ). Khóa không thuộc người gọi trả 403 dù ảnh có
tồn tại hay không, để không dò được khóa.
"""

import uuid
from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import SessionDep
from app.core.enums import UserRole
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.integrations.media import CONTENT_TYPE, is_key, read_media

OwnerFn = Callable[[AsyncSession, str], Awaitable[uuid.UUID | None]]
_owner_fns: list[OwnerFn] = []

router = APIRouter(tags=["media"])
Viewer = Annotated[CurrentUser, Depends(require(Perm.ACCOUNT_SELF))]
STAFF_ROLES = frozenset({UserRole.OPERATOR, UserRole.ADMIN})


def register_media_access(owner_fn: OwnerFn) -> None:
    """`owner_fn(session, key)` trả Người thuê sở hữu ảnh, None nếu khóa không thuộc mô-đun đó.

    Chạy trong giao dịch chỉ đọc do endpoint mở. Nhân viên vận hành, Quản trị viên luôn xem được.
    """
    if owner_fn not in _owner_fns:
        _owner_fns.append(owner_fn)


async def owner_of(session: AsyncSession, key: str) -> uuid.UUID | None:
    async with session.begin():
        for fn in _owner_fns:
            owner = await fn(session, key)
            if owner is not None:
                return owner
    return None


async def can_view(session: AsyncSession, user: CurrentUser, key: str) -> bool:
    if user.role in STAFF_ROLES:
        return True
    return is_key(key) and await owner_of(session, key) == user.id


@router.get(
    "/media/{key}",
    response_class=Response,
    responses={
        200: {
            "content": {CONTENT_TYPE: {"schema": {"type": "string", "format": "binary"}}},
            "description": "Ảnh JPEG",
        }
    },
    summary="Một ảnh riêng tư: chủ ảnh, Nhân viên vận hành, Quản trị viên",
)
async def get_media(key: str, session: SessionDep, user: Viewer) -> Response:
    if not await can_view(session, user, key):
        raise AppError("FORBIDDEN", "not your media", status_code=403)
    data = await read_media(key)
    if data is None:
        raise AppError("MEDIA_NOT_FOUND", "media not found", status_code=404)
    return Response(
        content=data,
        media_type=CONTENT_TYPE,
        # Ảnh theo khóa không bao giờ đổi; chỉ trình duyệt của người xem được giữ.
        headers={"Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff"},
    )


def media_url(key: str) -> str:
    """Đường dẫn tương đối để giao diện đặt vào `<img src>` (cookie phiên đi kèm)."""
    return f"/api/v1/media/{key}"
