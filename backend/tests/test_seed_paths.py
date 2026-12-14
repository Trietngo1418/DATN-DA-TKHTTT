"""Các đường đi còn thiếu kiểm: tọa độ trả về, Bảng giá theo ngày, CLI nạp, nạp hỏng giữa chừng."""

import asyncio
import math
from datetime import UTC, datetime

import httpx
import pytest
from sqlalchemy import func, select

from app import cli
from app.core import db
from app.core.config import get_settings
from app.core.deps import get_session
from app.core.enums import CampusCode
from app.main import create_app
from app.modules.catalog import pricing
from app.modules.catalog.models import Campus, Tariff
from app.modules.fleet import service as fleet
from app.modules.fleet.models import Vehicle
from app.seed import catalog_data as data
from app.seed.catalog import seed_all

KEY = "k" * 64


def _meters(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat = math.radians((a[1] + b[1]) / 2)
    return math.hypot(
        math.radians(b[0] - a[0]) * math.cos(lat) * 6_378_137, math.radians(b[1] - a[1]) * 6_356_752
    )


def test_toa_do_bai_va_xe_tra_ve_khop_vi_tri_nap(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        app = create_app()

        async def session_override():
            async with sm() as s:
                yield s

        app.dependency_overrides[get_session] = session_override
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return (await client.get("/api/v1/public/map")).json()

    body = run_db(body)
    gd = next(x for x in data.STATIONS if x.name == "Bãi giảng đường")
    expected = data.offset(data.CAMPUS_CENTERS[CampusCode.N], gd.x, gd.z)
    st = next(s for s in body["stations"] if s["name"] == "Bãi giảng đường")
    assert _meters((st["lon"], st["lat"]), expected) < 0.5
    # Xe của bãi nằm trong bán kính bãi (đúng thứ tự kinh độ, vĩ độ).
    for v in body["vehicles"]:
        if v["station_id"] == st["id"]:
            assert _meters((v["lon"], v["lat"]), (st["lon"], st["lat"])) <= st["radius_m"]
    # Bãi dạng dải: xe đỗ đúng trên trục bãi (lệch ngang dưới 1 m), không rải ra cỏ hay vào nhà.
    specs = {s.name: s for s in data.STATIONS if s.row_axis}
    checked = 0
    for station in body["stations"]:
        spec = specs.get(station["name"])
        if spec is None or spec.row_axis is None:
            continue
        ax, az = spec.row_axis
        lat0 = math.radians(station["lat"])
        for v in body["vehicles"]:
            if v["station_id"] != station["id"]:
                continue
            east = math.radians(v["lon"] - station["lon"]) * math.cos(lat0) * 6_378_137
            south = -math.radians(v["lat"] - station["lat"]) * 6_356_752
            assert abs(east * -az + south * ax) < 1.0, (station["name"], v["code"])
            checked += 1
    assert checked > 0


def test_bang_gia_cong_khai_doi_theo_ngay_hieu_luc(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            s.add(
                Tariff(
                    renter_kind="student",
                    vehicle_type="e_scooter",
                    unlock_fee=3000,
                    per_minute=600,
                    per_km=1100,
                    effective_from=datetime(2026, 12, 1, tzinfo=UTC),
                )
            )
        async with sm() as s:
            nov = await pricing.current_tariffs(s, datetime(2026, 11, 15, tzinfo=UTC))
            dec = await pricing.current_tariffs(s, datetime(2026, 12, 2, tzinfo=UTC))

        def pick(rows):
            r = next(x for x in rows if (x.renter_kind, x.vehicle_type) == ("student", "e_scooter"))
            return (r.unlock_fee, r.per_minute, r.per_km)

        return pick(nov), pick(dec), len(dec)

    nov, dec, n = run_db(body)
    assert nov == (2000, 500, 1000)
    assert dec == (3000, 600, 1100)
    assert n == 6


def test_nap_hong_giua_chung_khong_de_lai_du_lieu(run_db, monkeypatch) -> None:
    async def boom(*_a, **_k):
        raise RuntimeError("hỏng khi thêm Xe")

    async def body(sm):
        monkeypatch.setattr(fleet, "seed_vehicles", boom)
        with pytest.raises(RuntimeError):
            await seed_all(sm, KEY)
        monkeypatch.undo()
        async with sm() as s:
            campuses = (await s.execute(select(func.count()).select_from(Campus))).scalar_one()
        again = await seed_all(sm, KEY, if_empty=True)
        return campuses, again

    campuses, again = run_db(body)
    assert campuses == 0
    assert again is not None and again["vehicle"] == 50


def test_lenh_cli_seed_catalog_va_if_empty(migrated_db, monkeypatch, capsys) -> None:
    monkeypatch.setenv("DATABASE_URL", migrated_db.render_as_string(hide_password=False))
    monkeypatch.setenv("SIM_PROVISION_KEY", "0123456789abcdef" * 4)
    get_settings.cache_clear()
    db.get_engine.cache_clear()
    db.get_sessionmaker.cache_clear()
    try:
        assert cli.main(["seed-catalog", "--if-empty"]) == 0
        assert "vehicle 50" in capsys.readouterr().out
        assert cli.main(["seed-catalog", "--if-empty"]) == 0
        assert "bỏ qua" in capsys.readouterr().out

        async def count() -> int:
            try:
                async with db.get_sessionmaker()() as s:
                    return (await s.execute(select(func.count()).select_from(Vehicle))).scalar_one()
            finally:
                await db.dispose_engine()

        assert asyncio.run(count()) == 50
        # --sync trên CSDL đã khớp: in cả dòng "đã thêm" lẫn dòng "đã đổi", mọi số bằng 0.
        assert cli.main(["seed-catalog", "--sync"]) == 0
        out = capsys.readouterr().out
        assert "seed-catalog: đã thêm campus 0" in out
        assert "seed-catalog: đã đổi campus 0, station 0, charging_dock 0, zone 0, vehicle 0" in out
    finally:
        monkeypatch.delenv("DATABASE_URL")
        monkeypatch.delenv("SIM_PROVISION_KEY")
        get_settings.cache_clear()
        db.get_engine.cache_clear()
        db.get_sessionmaker.cache_clear()
