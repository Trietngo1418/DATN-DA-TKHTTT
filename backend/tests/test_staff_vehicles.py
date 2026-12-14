"""Story 5.8 (FR-23, FR-28, NFR-11; AD-6, AD-17): danh sách, chi tiết Xe bên quản trị và thêm, sửa,
xóa Xe với mã QR, Mã thiết bị tự sinh."""

import hashlib
import re
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import collect_events
from sqlalchemy import select, update

from app.core import clock
from app.core.audit import AuditLog
from app.core.config import get_settings
from app.core.enums import UserRole
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Station, Tariff
from app.modules.fleet.models import Vehicle
from app.modules.fleet.service import device_secret, hash_secret
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

KEY = "0123456789abcdef" * 4
VEHICLES = "/api/v1/staff/vehicles"


@pytest.fixture
def now_clock():
    fc = clock.FakeClock(datetime.now(UTC))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


@pytest.fixture
def sim_key(monkeypatch):
    monkeypatch.setenv("SIM_PROVISION_KEY", KEY)
    get_settings.cache_clear()
    yield KEY
    monkeypatch.delenv("SIM_PROVISION_KEY")
    get_settings.cache_clear()


async def _station_id(sm, name_part: str = "") -> str:
    async with sm() as s:
        stmt = select(Station.id).order_by(Station.name).limit(1)
        if name_part:
            stmt = stmt.where(Station.name.contains(name_part))
        return str((await s.execute(stmt)).scalar_one())


async def _trip(sm, renter, vehicle_id, *, open_: bool) -> None:
    async with sm() as s, s.begin():
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        now = datetime.now(UTC)
        s.add(
            Trip(
                renter_id=renter.id,
                vehicle_id=vehicle_id,
                tariff_id=tariff.id,
                started_at=now - timedelta(minutes=20),
                ended_at=None if open_ else now - timedelta(minutes=5),
                actual_m=0 if open_ else 1200,
                billed_m=None if open_ else 1200,
                billed_minutes=None if open_ else 15,
                fare=None if open_ else 4_000,
            )
        )


async def _audit(sm, entity_id: str) -> list[tuple[str, object, object]]:
    async with sm() as s:
        rows = await s.execute(
            select(AuditLog)
            .where(AuditLog.entity == "vehicle", AuditLog.entity_id == entity_id)
            .order_by(AuditLog.at)
        )
        return [(a.action, a.old_value, a.new_value) for a in rows.scalars()]


@pytest.mark.req("FR-23", "NFR-11")
def test_loc_pin_duoi_20_chi_ra_xe_dien_phan_trang_va_chi_tiet(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            codes = (
                await s.execute(
                    select(Vehicle.code, Vehicle.vehicle_type)
                    .where(Vehicle.status == "available")
                    .order_by(Vehicle.code)
                )
            ).all()
            bike = next(c for c, t in codes if t == "bike")
            scooter = next(c for c, t in codes if t == "e_scooter")
            ebike = next(c for c, t in codes if t == "e_bike")
            # Xe đạp ghi pin thấp vẫn không được ra trong lọc pin.
            for code, pct in ((bike, 5), (scooter, 12), (ebike, 19)):
                await s.execute(update(Vehicle).where(Vehicle.code == code).values(battery_pct=pct))
            await s.execute(
                update(Vehicle)
                .where(Vehicle.vehicle_type != "bike", Vehicle.code.not_in([scooter, ebike]))
                .where(Vehicle.battery_pct < 20)
                .values(battery_pct=60)
            )
        async with client_for(sm) as c:
            low = await c.get(VEHICLES, params={"battery_lt": 20}, headers=bearer(ops))
            mid = await c.get(
                VEHICLES, params={"battery_gte": 20, "battery_lt": 50}, headers=bearer(ops)
            )
            p1 = await c.get(VEHICLES, params={"page_size": 20}, headers=bearer(ops))
            p3 = await c.get(VEHICLES, params={"page": 3, "page_size": 20}, headers=bearer(ops))
            too_big = await c.get(VEHICLES, params={"page_size": 51}, headers=bearer(ops))
            bikes = await c.get(VEHICLES, params={"vehicle_type": "bike"}, headers=bearer(ops))
            by_code = await c.get(VEHICLES, params={"q": scooter.lower()}, headers=bearer(ops))
            first = p1.json()["items"][0]
            st = await c.get(
                VEHICLES, params={"station_id": first["station_id"]}, headers=bearer(ops)
            )
            detail = await c.get(f"{VEHICLES}/{first['id']}/info", headers=bearer(ops))
            qr = await c.get(f"{VEHICLES}/{first['id']}/qr.svg", headers=bearer(ops))
            dl = await c.get(
                f"{VEHICLES}/{first['id']}/qr.svg", params={"download": 1}, headers=bearer(ops)
            )
            as_renter = await c.get(VEHICLES, headers=bearer(renter))
        async with sm() as s:
            token = (
                await s.execute(select(Vehicle.qr_token).where(Vehicle.code == first["code"]))
            ).scalar_one()
        return locals()

    r = run_db(body)
    low = r["low"].json()
    assert sorted(i["code"] for i in low["items"]) == sorted([r["scooter"], r["ebike"]])
    assert all(i["vehicle_type"] != "bike" for i in r["mid"].json()["items"])
    p1, p3 = r["p1"].json(), r["p3"].json()
    assert p1["total"] == 50 and len(p1["items"]) == 20 and p1["page_size"] == 20
    assert len(p3["items"]) == 10 and p3["page"] == 3
    assert [i["code"] for i in p1["items"]] == sorted(i["code"] for i in p1["items"])
    assert r["too_big"].status_code == 422
    assert {i["vehicle_type"] for i in r["bikes"].json()["items"]} == {"bike"}
    assert [i["code"] for i in r["by_code"].json()["items"]] == [r["scooter"]]
    assert all(i["station_id"] == r["first"]["station_id"] for i in r["st"].json()["items"])
    d = r["detail"].json()
    assert re.fullmatch(r"dev-[a-z0-9]{12}", d["device_code"])
    assert d["qr_url"] == f"{get_settings().public_base_url}/app/x/{r['token']}"
    assert d["telemetry"] is None and d["in_trip"] is False and d["station_name"]
    assert "device_secret" not in r["detail"].text and "sha256" not in r["detail"].text
    assert r["qr"].headers["content-type"] == "image/svg+xml"
    assert r["qr"].text.lstrip().startswith("<?xml") and "<svg" in r["qr"].text
    assert "attachment" not in r["qr"].headers.get("content-disposition", "")
    assert r["dl"].headers["content-disposition"] == f'attachment; filename="qr-{d["code"]}.svg"'
    assert r["as_renter"].status_code == 403


@pytest.mark.req("FR-28")
def test_them_xe_that_thay_khoa_mot_lan_va_chi_luu_ban_bam(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        station = await _station_id(sm)
        new = {"code": " n-90 ", "vehicle_type": "e_scooter", "station_id": station}
        async with client_for(sm) as c:
            as_ops = await c.post(VEHICLES, json=new, headers=bearer(ops))
            created = await c.post(VEHICLES, json=new, headers=bearer(admin))
            again = await c.post(VEHICLES, json=new, headers=bearer(admin))
            bad_code = await c.post(VEHICLES, json={**new, "code": "N 91"}, headers=bearer(admin))
            bad_station = await c.post(
                VEHICLES,
                json={**new, "code": "N-92", "station_id": "00000000-0000-0000-0000-000000000000"},
                headers=bearer(admin),
            )
            vid = created.json()["id"]
            detail = await c.get(f"{VEHICLES}/{vid}/info", headers=bearer(admin))
            ops_patch = await c.patch(
                f"{VEHICLES}/{vid}", json={"code": "N-93"}, headers=bearer(ops)
            )
            ops_delete = await c.delete(f"{VEHICLES}/{vid}", headers=bearer(ops))
        async with sm() as s:
            v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-90"))).scalar_one()
            row = (v.device_secret_hash, v.device_code, v.is_simulated, v.qr_token)
        return locals()

    r = run_db(body)
    assert r["as_ops"].status_code == 403
    assert r["ops_patch"].status_code == 403 and r["ops_delete"].status_code == 403
    assert r["created"].status_code == 201
    c = r["created"].json()
    secret = c["device_secret"]
    assert c["code"] == "N-90" and c["status"] == "available" and c["is_simulated"] is False
    assert re.fullmatch(r"[0-9a-f]{64}", secret)
    stored, device_code, simulated, token = r["row"]
    assert stored == "sha256:" + hashlib.sha256(secret.encode()).hexdigest() and not simulated
    assert c["device_code"] == device_code and re.fullmatch(r"dev-[a-z0-9]{12}", device_code)
    assert re.fullmatch(r"[a-z0-9]{20}", token) and c["qr_url"].endswith(f"/app/x/{token}")
    # Khóa chỉ hiện một lần: chi tiết Xe không bao giờ có khóa.
    assert "device_secret" not in r["detail"].text and secret not in r["detail"].text
    assert r["again"].status_code == 409
    assert r["again"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "code"]
    assert r["bad_code"].status_code == 422
    assert r["bad_code"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "code"]
    assert r["bad_station"].status_code == 422
    assert r["bad_station"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "station_id"]
    audit = run_db(lambda sm: _audit(sm, c["id"]))
    assert [a for a, _, _ in audit] == ["vehicle.create"]
    assert secret not in str(audit) and "sha256" not in str(audit)


@pytest.mark.req("FR-28")
def test_them_xe_gia_lap_dung_khoa_hmac_va_bao_trinh_gia_lap(run_db, now_clock, sim_key) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        station = await _station_id(sm)
        new = {
            "code": "N-95",
            "vehicle_type": "e_bike",
            "station_id": station,
            "is_simulated": True,
        }
        with collect_events() as got:
            async with client_for(sm) as c:
                created = await c.post(VEHICLES, json=new, headers=bearer(admin))
        async with sm() as s:
            v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-95"))).scalar_one()
        return created, v, list(got)

    created, v, got = run_db(body)
    assert created.status_code == 201
    assert created.json()["device_secret"] is None and v.is_simulated
    assert v.device_secret_hash == hash_secret(device_secret(KEY, v.device_code))
    assert v.last_location is not None
    assert "fleet.catalog_changed" in [name for name, _ in got]


@pytest.mark.req("FR-28")
def test_sua_xoa_bi_chan_khi_dang_co_chuyen_xoa_xe_moi_ghi_nhat_ky(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        async with sm() as s:
            (busy, _), (used, used_code) = (
                await s.execute(
                    select(Vehicle.id, Vehicle.code)
                    .where(Vehicle.status == "available")
                    .order_by(Vehicle.code)
                    .limit(2)
                )
            ).all()
        await _trip(sm, renter, busy, open_=True)
        await _trip(sm, other, used, open_=False)
        first = await _station_id(sm)
        async with sm() as s:
            second = str(
                (
                    await s.execute(
                        select(Station.id).where(Station.id != first).order_by(Station.name)
                    )
                )
                .scalars()
                .first()
            )
        async with client_for(sm) as c:
            out = {
                "patch_busy": await c.patch(
                    f"{VEHICLES}/{busy}", json={"code": "X-1"}, headers=bearer(admin)
                ),
                "delete_busy": await c.delete(f"{VEHICLES}/{busy}", headers=bearer(admin)),
                "delete_used": await c.delete(f"{VEHICLES}/{used}", headers=bearer(admin)),
                "trips_of_used": await c.get(
                    "/api/v1/staff/trips", params={"vehicle_id": str(used)}, headers=bearer(admin)
                ),
            }
            created = await c.post(
                VEHICLES,
                json={"code": "N-97", "vehicle_type": "e_scooter", "station_id": first},
                headers=bearer(admin),
            )
            vid = created.json()["id"]
            out["patch"] = await c.patch(
                f"{VEHICLES}/{vid}",
                json={"code": "n-98", "vehicle_type": "bike", "station_id": second},
                headers=bearer(admin),
            )
            out["noop"] = await c.patch(
                f"{VEHICLES}/{vid}", json={"code": "N-98"}, headers=bearer(admin)
            )
            out["delete"] = await c.delete(f"{VEHICLES}/{vid}", headers=bearer(admin))
            out["gone"] = await c.get(f"{VEHICLES}/{vid}/info", headers=bearer(admin))
        out["audit"] = await _audit(sm, vid)
        out["used"] = used_code
        return out

    out = run_db(body)
    for key in ("patch_busy", "delete_busy"):
        assert out[key].status_code == 409
        assert out[key].json()["error"]["code"] == "VEHICLE_IN_TRIP"
    assert out["delete_used"].status_code == 409
    assert out["delete_used"].json()["error"]["code"] == "VEHICLE_HAS_HISTORY"
    trips = out["trips_of_used"].json()["items"]
    assert len(trips) == 1 and trips[0]["vehicle_code"] == out["used"]
    p = out["patch"].json()
    assert out["patch"].status_code == 200
    assert p["code"] == "N-98" and p["vehicle_type"] == "bike" and p["battery_pct"] == 100
    assert out["noop"].status_code == 200
    assert out["delete"].status_code == 200 and out["gone"].status_code == 404
    actions = [a for a, _, _ in out["audit"]]
    # Lần sửa không đổi gì không ghi nhật ký.
    assert actions == ["vehicle.create", "vehicle.update", "vehicle.delete"]
    _, old, new = out["audit"][1]
    assert old["code"] == "N-97" and new["code"] == "N-98" and new["vehicle_type"] == "bike"
    assert out["audit"][2][2] is None
