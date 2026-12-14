"""Chuẩn hóa ảnh tải lên trước khi lưu và trước khi gửi AI (AD-24): tối đa 1600 px, JPEG."""

import io
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_PX = 1600
# Ảnh điện thoại 50 MP vẫn qua; lớn hơn nhiều là ảnh dựng để làm treo máy (decompression bomb).
MAX_PIXELS = 64_000_000
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}
JPEG_QUALITY = 85


class InvalidImage(ValueError):
    """Không phải ảnh JPEG, PNG hay WebP đọc được."""


def normalize_image(data: bytes, *, max_px: int = MAX_PX) -> bytes:
    """Xoay theo EXIF, thu nhỏ để cạnh dài nhất ≤ `max_px`, trả JPEG không còn EXIF."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            img = Image.open(io.BytesIO(data))
            if img.format not in ALLOWED_FORMATS:
                raise InvalidImage(f"unsupported format {img.format}")
            if img.width * img.height > MAX_PIXELS:
                raise InvalidImage("image too large")
            img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as e:
        raise InvalidImage(str(e)) from e
    except Image.DecompressionBombWarning as e:
        raise InvalidImage(str(e)) from e
    img = ImageOps.exif_transpose(img)
    img.thumbnail((max_px, max_px), Image.Resampling.LANCZOS)
    if img.mode != "RGB":
        rgba = img.convert("RGBA")
        img = Image.new("RGB", rgba.size, (255, 255, 255))
        img.paste(rgba, mask=rgba.getchannel("A"))
    out = io.BytesIO()
    img.save(out, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    return out.getvalue()
