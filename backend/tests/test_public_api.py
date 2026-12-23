"""API công khai cho Khách (không token): bản đồ, Bảng giá, Xe theo mã."""

import httpx
import pytest
from sqlalchemy import select, update

from app.core.deps import get_session
from app.main import create_app
from app.modules.fleet.models import Vehicle
from app.seed.catalog import seed_all

KEY = "k" * 64
SECRET_FIELDS = ("device_code", "qr_token", "device_secret_hash")


def _call(run_db, *paths: str, in_trip: str | None = None) -> list[httpx.Response]:
    async def body(sm):
        await seed_all(sm, KEY)
        if in_trip:
            async with sm() as s, s.begin():
                await s.execute(
                    update(Vehicle).where(Vehicle.code == in_trip).values(status="in_trip")
                )
        app = create_app()

        async def session_override():
            async with sm() as s:
                yield s

        app.dependency_overrides[get_session] = session_override
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return [await client.get(p) for p in paths]

    return run_db(body)


@pytest.mark.req("FR-06")
def test_ban_do_chi_co_xe_san_sang_va_bai_kem_so_xe(run_db) -> None:
    (r,) = _call(run_db, "/api/v1/public/map")
    assert r.status_code == 200
    body = r.json()
    assert {v["status"] for v in body["vehicles"]} == {"available"}
    # 50 Xe trừ 2 pin yếu và 1 bảo trì.
    assert len(body["vehicles"]) == 47
    assert len(body["stations"]) == 6
    assert sum(s["available"] for s in body["stations"]) == 47
    for field in SECRET_FIELDS:
        assert field not in r.text
    scooter = next(v for v in body["vehicles"] if v["vehicle_type"] == "e_scooter")
    assert scooter["range_m"] == 25_000 * scooter["battery_pct"] // 100
    bike = next(v for v in body["vehicles"] if v["vehicle_type"] == "bike")
    assert bike["range_m"] is None


@pytest.mark.req("FR-06")
def test_bang_gia_cong_khai_du_sau_dong(run_db) -> None:
    (r,) = _call(run_db, "/api/v1/public/tariffs")
    assert r.status_code == 200
    items = r.json()["items"]
    assert len(items) == 6
    sv = next(
        i for i in items if i["renter_kind"] == "student" and i["vehicle_type"] == "e_scooter"
    )
    assert (sv["unlock_fee"], sv["per_minute"], sv["per_km"]) == (2000, 500, 1000)


def test_luat_thue_cong_khai(run_db) -> None:
    (r,) = _call(run_db, "/api/v1/public/rules")
    assert r.status_code == 200
    assert r.json() == {
        "min_unlock_balance": 10_000,
        "low_battery_pct": 20,
        "fare_warn_pct": 80,
        "reservation_hold_minutes": 10,
    }


def test_xe_theo_ma(run_db) -> None:
    ok, lower, missing = _call(
        run_db,
        "/api/v1/public/vehicles/N-01",
        "/api/v1/public/vehicles/n-01",
        "/api/v1/public/vehicles/N-99",
    )
    assert ok.status_code == 200 and ok.json()["code"] == "N-01"
    assert ok.json()["station_name"] == "Bãi ký túc xá"
    assert lower.status_code == 200
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "VEHICLE_NOT_FOUND"
    for field in SECRET_FIELDS:
        assert field not in ok.text


def test_xe_dang_chay_khong_lo_vi_tri_va_khong_len_ban_do(run_db) -> None:
    map_r, one = _call(run_db, "/api/v1/public/map", "/api/v1/public/vehicles/N-01", in_trip="N-01")
    assert "N-01" not in {v["code"] for v in map_r.json()["vehicles"]}
    body = one.json()
    assert body["status"] == "in_trip"
    assert body["lon"] is None and body["lat"] is None
    assert body["station_id"] is None and body["station_name"] is None


def test_so_xe_san_sang_dung_tung_bai(run_db) -> None:
    (r,) = _call(run_db, "/api/v1/public/map")
    body = r.json()
    per_station: dict[str, int] = {}
    for v in body["vehicles"]:
        per_station[v["station_id"]] = per_station.get(v["station_id"], 0) + 1
    for st in body["stations"]:
        assert st["available"] == per_station.get(st["id"], 0), st["name"]
    by_name = {st["name"]: st["available"] for st in body["stations"]}
    # Story 3.7: Bãi ký túc xá 8 xe trừ N-03 pin yếu; Bãi tòa N1 10 xe trừ N-29 pin yếu và N-36
    # bảo trì.
    assert by_name["Bãi ký túc xá"] == 7
    assert by_name["Bãi quảng trường"] == 9
    assert by_name["Bãi giảng đường"] == 10
    assert by_name["Bãi tòa N1"] == 8


def test_xe_theo_ma_qr_tren_nhan(run_db) -> None:
    """Link `/app/x/<qr_token>` in trên xe (story 4.5): tra Xe theo mã QR, không lộ mã QR."""

    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            token = (
                await s.execute(select(Vehicle.qr_token).where(Vehicle.code == "N-05"))
            ).scalar_one()
        app = create_app()

        async def session_override():
            async with sm() as s:
                yield s

        app.dependency_overrides[get_session] = session_override
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return (
                token,
                await client.get(f"/api/v1/public/qr/{token}"),
                await client.get("/api/v1/public/qr/khong-co-ma-nay"),
            )

    token, ok, missing = run_db(body)
    assert ok.status_code == 200
    assert ok.json()["code"] == "N-05"
    assert token not in ok.text
    for field in SECRET_FIELDS:
        assert field not in ok.text
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "VEHICLE_NOT_FOUND"


@pytest.mark.req("FR-11")
def test_duong_giua_cac_bai_cho_man_chon_noi_den(run_db) -> None:
    """Màn "Bạn muốn đi đâu?" cần quãng đường tới từng Bãi khác; Bãi lạ thì 404."""

    async def body(sm):
        await seed_all(sm, KEY)
        app = create_app()

        async def session_override():
            async with sm() as s:
                yield s

        app.dependency_overrides[get_session] = session_override
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            stations = (await client.get("/api/v1/public/map")).json()["stations"]
            here = next(s for s in stations if s["campus"] == "N")
            ways = await client.get(f"/api/v1/public/stations/{here['id']}/ways")
            missing = await client.get(
                f"/api/v1/public/stations/{'0' * 8}-0000-4000-8000-{'0' * 12}/ways"
            )
        return stations, here, ways, missing

    stations, here, ways, missing = run_db(body)
    assert ways.status_code == 200
    items = ways.json()["items"]
    assert {i["station_id"] for i in items} == {s["id"] for s in stations} - {here["id"]}
    assert all(i["length_m"] > 0 and i["duration_s"] > 0 and len(i["line"]) > 1 for i in items)
    assert missing.status_code == 404
