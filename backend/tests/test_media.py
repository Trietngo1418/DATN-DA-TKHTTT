"""Kho ảnh riêng tư (AD-24, NFR-24): chuẩn hóa ảnh, lưu theo khóa UUID, phát có kiểm quyền."""

import asyncio
import io
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
from authutil import bearer, client_for, make_user
from PIL import Image
from starlette.datastructures import Headers, UploadFile

from app.core import media_api
from app.core.config import get_settings
from app.core.enums import UserRole
from app.core.errors import AppError
from app.integrations import media
from app.integrations.media.images import InvalidImage, normalize_image
from app.integrations.media.local import LocalMediaStore


def _image(w: int, h: int, *, fmt: str = "PNG", mode: str = "RGBA", exif=None) -> bytes:
    img = Image.new(mode, (w, h), (200, 30, 30, 128) if mode == "RGBA" else (200, 30, 30))
    out = io.BytesIO()
    kw = {"exif": exif} if exif is not None else {}
    img.save(out, format=fmt, **kw)
    return out.getvalue()


@pytest.fixture
def store(tmp_path: Path) -> Iterator[LocalMediaStore]:
    s = LocalMediaStore(tmp_path)
    media.set_media_store(s)
    yield s
    media.set_media_store(None)


# --- Chuẩn hóa ảnh ---------------------------------------------------------------------------


def test_anh_lon_thu_nho_toi_da_1600_px_thanh_jpeg_rgb() -> None:
    out = Image.open(io.BytesIO(normalize_image(_image(3200, 2000))))
    assert out.format == "JPEG" and out.mode == "RGB"
    assert out.size == (1600, 1000)
    # Ảnh nhỏ giữ nguyên cỡ.
    small = Image.open(io.BytesIO(normalize_image(_image(640, 480, fmt="JPEG", mode="RGB"))))
    assert small.size == (640, 480)


def test_xoay_theo_exif_va_bo_exif() -> None:
    exif = Image.Exif()
    exif[0x0112] = 6  # Orientation: xoay 90° theo chiều kim đồng hồ.
    exif[0x8825] = {2: (10.0, 42.0, 0.0)}  # GPSInfo
    raw = _image(400, 200, fmt="JPEG", mode="RGB", exif=exif.tobytes())
    out = Image.open(io.BytesIO(normalize_image(raw)))
    assert out.size == (200, 400)
    assert not out.getexif()


@pytest.mark.parametrize(
    "raw",
    [b"", b"not an image", b"GIF89a" + b"\x00" * 20, _image(10, 10, fmt="GIF", mode="RGB")],
    ids=["rong", "chu", "gif-hong", "gif"],
)
def test_khong_phai_anh_jpeg_png_webp_bi_tu_choi(raw: bytes) -> None:
    with pytest.raises(InvalidImage):
        normalize_image(raw)


# --- Kho cục bộ ------------------------------------------------------------------------------


def test_kho_cuc_bo_luu_doc_xoa_theo_khoa(store: LocalMediaStore, tmp_path: Path) -> None:
    async def body() -> None:
        key = await media.save_image(_image(50, 40))
        assert media.is_key(key)
        assert (tmp_path / key[:2] / f"{key}.jpg").is_file()
        data = await media.read_media(key)
        assert data is not None and Image.open(io.BytesIO(data)).format == "JPEG"
        assert await media.delete_media(key) is True
        assert await media.delete_media(key) is False
        assert await media.read_media(key) is None
        # Khóa không phải UUID chuẩn không bao giờ thành đường dẫn.
        for bad in ("../etc/passwd", key.upper(), "x"):
            assert await media.read_media(bad) is None
            assert await media.delete_media(bad) is False

    asyncio.run(body())


def test_save_upload_kiem_loai_anh_va_kich_thuoc(store, monkeypatch) -> None:
    def upload(data: bytes) -> UploadFile:
        return UploadFile(
            io.BytesIO(data), filename="a.png", headers=Headers({"content-type": "image/png"})
        )

    async def body() -> None:
        key = await media.save_upload(upload(_image(100, 100)))
        assert await media.read_media(key) is not None
        with pytest.raises(AppError) as e:
            await media.save_upload(upload(b"<html>"))
        assert (e.value.code, e.value.status_code) == ("MEDIA_INVALID", 422)
        monkeypatch.setenv("MEDIA_MAX_UPLOAD_BYTES", "1000")
        get_settings.cache_clear()
        with pytest.raises(AppError) as e:
            await media.save_upload(upload(b"x" * 1001))
        assert (e.value.code, e.value.status_code) == ("MEDIA_TOO_LARGE", 413)

    try:
        asyncio.run(body())
    finally:
        monkeypatch.delenv("MEDIA_MAX_UPLOAD_BYTES")
        get_settings.cache_clear()


# --- GET /api/v1/media/<khóa> ----------------------------------------------------------------


def test_chi_chu_anh_va_nhan_vien_xem_duoc(run_db, store) -> None:
    owned: dict[str, uuid.UUID] = {}

    async def owner(session, key: str) -> uuid.UUID | None:
        return owned.get(key)

    async def body(sm) -> None:
        alice = await make_user(sm, "alice@st.ueh.edu.vn")
        bob = await make_user(sm, "bob@st.ueh.edu.vn")
        op = await make_user(sm, "vh-media@ueh.edu.vn", role=UserRole.OPERATOR)
        admin = await make_user(sm, "ad-media@ueh.edu.vn", role=UserRole.ADMIN)
        key = await media.save_image(_image(30, 30))
        owned[key] = alice.id
        async with client_for(sm) as c:
            url = f"/api/v1/media/{key}"
            r = await c.get(url, headers=bearer(alice))
            assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
            assert "private" in r.headers["cache-control"]
            assert Image.open(io.BytesIO(r.content)).format == "JPEG"
            for who in (op, admin):
                assert (await c.get(url, headers=bearer(who))).status_code == 200
            # Người thuê khác: 403, kể cả khóa không tồn tại hay không phải UUID.
            assert (await c.get(url, headers=bearer(bob))).status_code == 403
            other = f"/api/v1/media/{uuid.uuid4()}"
            assert (await c.get(other, headers=bearer(bob))).status_code == 403
            assert (await c.get("/api/v1/media/..%2Fx", headers=bearer(bob))).status_code in (
                403,
                404,
            )
            # Nhân viên hỏi khóa không có: 404.
            r = await c.get(other, headers=bearer(op))
            assert r.status_code == 404 and r.json()["error"]["code"] == "MEDIA_NOT_FOUND"
            # Chưa đăng nhập: 401.
            assert (await c.get(url)).status_code == 401

    media_api.register_media_access(owner)
    try:
        run_db(body)
    finally:
        media_api._owner_fns.remove(owner)
