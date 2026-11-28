"""Kiểm hai spike của story 1.2. Test không gian cần container db (PostGIS).

Không có CSDL thì test không gian bị bỏ qua; đặt REQUIRE_DB=1 để biến việc bỏ
qua thành lỗi (dùng khi chạy kiểm thử trong compose).
"""

import asyncio
import os
import socket

import pytest
from sqlalchemy.engine import make_url

from spikes import geo_spike, ml_spike

DB_URL = os.environ.get("SPIKE_DATABASE_URL") or os.environ.get(
    "DATABASE_URL", "postgresql+asyncpg://ueh:doi-mat-khau-nay@localhost:5432/ueh_xe"
)


def _db_reachable() -> bool:
    url = make_url(DB_URL)
    try:
        with socket.create_connection((url.host or "localhost", url.port or 5432), timeout=1):
            return True
    except OSError:
        return False


def test_ml_train_save_load_roundtrip(tmp_path):
    result = ml_spike.run(tmp_path)
    assert ml_spike.check(result) == []


def test_geo_dwithin_via_async_session():
    if not _db_reachable():
        if os.environ.get("REQUIRE_DB") == "1":
            pytest.fail(f"REQUIRE_DB=1 nhưng không nối được {make_url(DB_URL).host}")
        pytest.skip("cần container db: docker compose up -d db")
    result = asyncio.run(geo_spike.run(DB_URL))
    assert geo_spike.check(result) == []
