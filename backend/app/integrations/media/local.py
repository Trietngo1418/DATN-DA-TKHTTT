"""Adapter thư mục cục bộ của `MediaStore`: `<gốc>/<2 ký tự đầu khóa>/<khóa>.jpg`."""

import asyncio
import os
import tempfile
from pathlib import Path

from app.integrations.media.images import InvalidImage


class LocalMediaStore:
    def __init__(self, root: Path | str) -> None:
        self.root = Path(root)

    def _path(self, key: str) -> Path:
        from app.integrations.media import is_key

        if not is_key(key):
            raise InvalidImage(f"bad media key {key!r}")
        return self.root / key[:2] / f"{key}.jpg"

    def _write(self, path: Path, data: bytes) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # Ghi tệp tạm rồi đổi tên: người đọc không bao giờ thấy ảnh ghi dở.
        fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".part")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            os.replace(tmp, path)
        except BaseException:
            Path(tmp).unlink(missing_ok=True)
            raise

    async def put(self, key: str, data: bytes) -> None:
        await asyncio.to_thread(self._write, self._path(key), data)

    async def get(self, key: str) -> bytes | None:
        path = self._path(key)
        try:
            return await asyncio.to_thread(path.read_bytes)
        except FileNotFoundError:
            return None

    async def delete(self, key: str) -> bool:
        path = self._path(key)
        try:
            await asyncio.to_thread(path.unlink)
        except FileNotFoundError:
            return False
        return True
