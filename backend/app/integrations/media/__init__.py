"""Kho ảnh riêng tư (AD-24): port `MediaStore`, adapter thư mục cục bộ trên volume `media`.

Ảnh tải lên được đọc bằng Pillow (chỉ JPEG, PNG, WebP), xoay theo EXIF, thu nhỏ tối đa 1600 px,
lưu lại dạng JPEG (bỏ EXIF, kể cả tọa độ GPS) dưới khóa UUID ngẫu nhiên. Ảnh chỉ phát qua
`GET /api/v1/media/<khóa>` có kiểm quyền (`core/media_api.py`); Caddy không phục vụ thư mục này.

Hàm công khai:
- `save_upload(file)`: ảnh từ form multipart → khóa; sai loại 422 `MEDIA_INVALID`, quá cỡ 413
  `MEDIA_TOO_LARGE` (`MEDIA_MAX_UPLOAD_BYTES`).
- `save_image(data)`: như trên với bytes có sẵn.
- `delete_media(key)`: xóa theo khóa (job `media.retention`); trả False nếu không còn.
- `read_media(key)`: bytes JPEG hoặc None (gửi AI, phát qua API).
"""

import asyncio
import uuid
from typing import Protocol

from fastapi import UploadFile

from app.core.errors import AppError
from app.integrations.media.images import MAX_PX, InvalidImage, normalize_image

__all__ = [
    "CONTENT_TYPE",
    "MAX_PX",
    "InvalidImage",
    "MediaStore",
    "delete_media",
    "get_media_store",
    "is_key",
    "read_media",
    "save_image",
    "save_upload",
    "set_media_store",
]

CONTENT_TYPE = "image/jpeg"
_CHUNK = 64 * 1024


class MediaStore(Protocol):
    async def put(self, key: str, data: bytes) -> None: ...

    async def get(self, key: str) -> bytes | None: ...

    async def delete(self, key: str) -> bool: ...


_store: MediaStore | None = None


def get_media_store() -> MediaStore:
    """Adapter thư mục cục bộ ở `MEDIA_DIR` (compose: volume `media`)."""
    global _store
    if _store is None:
        from app.core.config import get_settings
        from app.integrations.media.local import LocalMediaStore

        _store = LocalMediaStore(get_settings().media_dir)
    return _store


def set_media_store(store: MediaStore | None) -> None:
    """Đổi adapter (kiểm thử); None để lần sau đọc lại cấu hình."""
    global _store
    _store = store


def is_key(key: str) -> bool:
    """Khóa ảnh là UUID dạng chuẩn (chữ thường, có gạch), để khóa không bao giờ là đường dẫn."""
    try:
        return str(uuid.UUID(key)) == key
    except ValueError:
        return False


def _invalid(reason: str) -> AppError:
    return AppError("MEDIA_INVALID", reason, status_code=422)


async def save_image(data: bytes) -> str:
    """Chuẩn hóa rồi lưu một ảnh; trả khóa mới. Không đọc được thì 422 `MEDIA_INVALID`."""
    try:
        jpeg = await asyncio.to_thread(normalize_image, data)
    except InvalidImage as e:
        raise _invalid(str(e)) from None
    key = str(uuid.uuid4())
    await get_media_store().put(key, jpeg)
    return key


async def save_upload(file: UploadFile) -> str:
    """Ảnh từ form multipart → khóa. Đọc từng khúc, quá `MEDIA_MAX_UPLOAD_BYTES` thì dừng ngay."""
    from app.core.config import get_settings

    limit = get_settings().media_max_upload_bytes
    buf = bytearray()
    while chunk := await file.read(_CHUNK):
        buf += chunk
        if len(buf) > limit:
            raise AppError(
                "MEDIA_TOO_LARGE",
                "image too large",
                status_code=413,
                details={"max_bytes": limit},
            )
    if not buf:
        raise _invalid("empty file")
    return await save_image(bytes(buf))


async def read_media(key: str) -> bytes | None:
    return await get_media_store().get(key) if is_key(key) else None


async def delete_media(key: str) -> bool:
    return await get_media_store().delete(key) if is_key(key) else False
