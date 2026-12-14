"""Mẫu kiểm thử acceptance của khung AD-32: gắn mã yêu cầu, gọi API thật qua httpx.AsyncClient
trên CSDL tạm, đồng hồ giả. Kiểm thử của story sau viết theo đúng dạng này, theo câu ở cột
"Cách kiểm chứng" của `docs/yeu-cau-he-thong.md`.
"""

from datetime import UTC, datetime, timedelta

import pytest

from app.core import clock


@pytest.mark.req("NFR-17")
def test_mo_trang_docs_thay_tai_lieu_openapi(api) -> None:
    """NFR-17, kiểm chứng: mở trang /docs."""

    async def body(client, _sm):
        docs = await client.get("/docs")
        spec = await client.get("/openapi.json")
        return docs, spec.json()

    docs, spec = api(body)
    assert docs.status_code == 200
    assert "swagger-ui" in docs.text
    assert spec["openapi"].startswith("3.")
    assert "/api/v1/public/map" in spec["paths"]


def test_khung_dung_dong_ho_gia_va_csdl_that(api, fake_clock) -> None:
    async def body(client, sm):
        from sqlalchemy import text

        start = clock.now()
        fake_clock.advance(timedelta(minutes=10))
        async with sm() as s:
            postgis = (await s.execute(text("SELECT postgis_version()"))).scalar_one()
        health = await client.get("/api/v1/health")
        return start, clock.now(), postgis, health.status_code

    start, later, postgis, status = api(body)
    assert start == datetime(2026, 1, 1, tzinfo=UTC)
    assert later - start == timedelta(minutes=10)
    assert postgis
    assert status == 200
