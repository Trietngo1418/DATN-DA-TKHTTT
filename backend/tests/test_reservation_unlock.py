"""Story 4.6 (FR-08, FR-10, AD-8, AD-18): Đặt giữ Xe và kiểm điều kiện mở khóa."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select, update

from app.core import clock
from app.core.enums import VehicleStatus, WalletTxnKind
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet.models import Vehicle
from app.modules.trips import service as trips
from app.modules.trips.models import Reservation
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all

KEY = "k" * 64
RES = "/api/v1/me/reservations"
CHECK = "/api/v1/me/unlock-checks"


@pytest.fixture
def now_clock():
    """Đồng hồ giả đứng ở giờ thật: Xe vừa nạp không bị coi là mất kết nối."""
    fc = clock.FakeClock(datetime.now(UTC))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


async def _pick(sm, vehicle_type: str) -> Vehicle:
    async with sm() as s:
        return (
            await s.execute(
                select(Vehicle)
                .where(Vehicle.vehicle_type == vehicle_type, Vehicle.status == "available")
                .order_by(Vehicle.code)
                .limit(1)
            )
        ).scalar_one()


async def _status(sm, code: str) -> str:
    async with sm() as s:
        return (await s.execute(select(Vehicle.status).where(Vehicle.code == code))).scalar_one()


async def _fund(sm, user, amount: int) -> None:
    async with sm() as s, s.begin():
        await wallet.apply_txn(s, user.id, WalletTxnKind.TOPUP, amount, f"vnp:{uuid.uuid4()}")


@pytest.mark.req("FR-08")
def test_giu_xe_an_khoi_ban_do_nguoi_thu_hai_409_huy_thi_hien_lai(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        v = await _pick(sm, "e_scooter")
        other = await _pick(sm, "bike")
        async with client_for(sm) as c:
            made = await c.post(RES, json={"vehicle_code": v.code}, headers=bearer(a))
            status_after = await _status(sm, v.code)
            on_map = await c.get("/api/v1/public/map")
            second = await c.post(RES, json={"vehicle_code": v.code}, headers=bearer(b))
            two = await c.post(RES, json={"vehicle_code": other.code}, headers=bearer(a))
            cur = await c.get(f"{RES}/current", headers=bearer(a))
            # Trang công khai ẩn bãi của Xe đang giữ, nhưng người giữ phải biết để đi tới.
            shown = await c.get(f"/api/v1/public/vehicles/{v.code}")
            assert shown.json()["station_id"] is None
            assert cur.json()["station_id"] == str(v.station_id)
            cancel = await c.delete(f"{RES}/current", headers=bearer(a))
            status_cancel = await _status(sm, v.code)
            none = await c.get(f"{RES}/current", headers=bearer(a))
        return v.code, made, status_after, on_map, second, two, cur, cancel, status_cancel, none

    code, made, st, on_map, second, two, cur, cancel, st2, none = run_db(body)
    assert made.status_code == 201 and made.json()["seconds_left"] == 600

    assert st == VehicleStatus.RESERVED
    assert code not in {x["code"] for x in on_map.json()["vehicles"]}
    assert (second.status_code, second.json()["error"]["code"]) == (409, "VEHICLE_UNAVAILABLE")
    assert (two.status_code, two.json()["error"]["code"]) == (409, "RESERVATION_EXISTS")
    assert cur.json()["vehicle_code"] == code
    assert cancel.status_code == 200 and st2 == VehicleStatus.AVAILABLE
    assert none.status_code == 404


@pytest.mark.req("FR-55")
def test_qua_han_tu_huy_doi_cau_hinh_2_phut_chi_ap_luot_moi(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        v1 = await _pick(sm, "e_scooter")
        async with sm() as s, s.begin():
            old = await trips.reserve(s, a.id, v1.code)
        async with sm() as s, s.begin():
            await catalog_settings.set(s, "reservation_hold_minutes", 2, actor=None)
        v2 = await _pick(sm, "bike")
        async with sm() as s, s.begin():
            new = await trips.reserve(s, b.id, v2.code)
        now_clock.advance(timedelta(minutes=2, seconds=1))
        async with sm() as s, s.begin():
            first_sweep = await trips.expire_due(s)
        mid = (await _status(sm, v1.code), await _status(sm, v2.code))
        now_clock.advance(timedelta(minutes=8))
        async with sm() as s, s.begin():
            second_sweep = await trips.expire_due(s)
        async with sm() as s:
            rows = (
                (await s.execute(select(Reservation.status).order_by(Reservation.created_at)))
                .scalars()
                .all()
            )
        end = (await _status(sm, v1.code), await _status(sm, v2.code))
        return old, new, first_sweep, mid, second_sweep, rows, end

    old, new, first, mid, second, rows, end = run_db(body)
    assert old.expires_at - old.created_at == timedelta(minutes=10)
    assert new.expires_at - new.created_at == timedelta(minutes=2)
    assert first == 1 and mid == (VehicleStatus.RESERVED, VehicleStatus.AVAILABLE)
    assert second == 1 and end == (VehicleStatus.AVAILABLE, VehicleStatus.AVAILABLE)
    assert rows == ["expired", "expired"]


@pytest.mark.req("FR-10")
def test_moi_tinh_huong_tra_dung_mot_ma(run_db, now_clock, monkeypatch) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        scooter = await _pick(sm, "e_scooter")
        ebike = await _pick(sm, "e_bike")
        ok = await make_user(sm, "ok@st.ueh.edu.vn")
        poor = await make_user(sm, "poor@st.ueh.edu.vn")
        debtor = await make_user(sm, "debt@st.ueh.edu.vn")
        locked = await make_user(sm, "locked@st.ueh.edu.vn")
        riding = await make_user(sm, "riding@st.ueh.edu.vn")
        for u in (ok, locked, riding):
            await _fund(sm, u, 50_000)
        await _fund(sm, poor, 9_000)
        async with sm() as s, s.begin():
            await wallet.apply_txn(
                s, debtor.id, WalletTxnKind.TRIP_CHARGE, 1_500, f"trip:{uuid.uuid4()}"
            )
            await s.execute(
                update(UserAccount).where(UserAccount.id == locked.id).values(account_locked=True)
            )

        async def open_trip(session, renter_id):
            return renter_id == riding.id

        monkeypatch.setattr(trips, "has_open_trip", open_trip)
        out = {}
        async with client_for(sm) as c:
            for name, u in (
                ("poor", poor),
                ("debt", debtor),
                ("locked", locked),
                ("riding", riding),
            ):
                r = await c.post(CHECK, json={"vehicle_code": scooter.code}, headers=bearer(u))
                out[name] = (
                    r.status_code,
                    r.json()["error"]["code"],
                    r.json()["error"]["details"]["reasons"],
                )
            async with sm() as s, s.begin():
                await s.execute(
                    update(Vehicle).where(Vehicle.id == scooter.id).values(battery_pct=15)
                )
            r = await c.post(CHECK, json={"vehicle_code": scooter.code}, headers=bearer(ok))
            out["battery"] = (
                r.status_code,
                r.json()["error"]["code"],
                r.json()["error"]["details"]["reasons"],
            )
            out["ebike"] = (
                await c.post(CHECK, json={"vehicle_code": ebike.code}, headers=bearer(ok))
            ).json()
            out["qr"] = (
                await c.post(CHECK, json={"qr_token": ebike.qr_token}, headers=bearer(ok))
            ).json()
            out["both"] = (
                await c.post(
                    CHECK, json={"vehicle_code": ebike.code, "qr_token": "x"}, headers=bearer(ok)
                )
            ).status_code
        return out

    out = run_db(body)
    refused = lambda code: (409, "UNLOCK_REFUSED", [code])  # noqa: E731
    assert out["poor"] == refused("BALANCE_LOW")
    assert out["debt"] == refused("HAS_DEBT")
    assert out["locked"] == refused("ACCOUNT_LOCKED")
    assert out["riding"] == refused("HAS_ACTIVE_TRIP")
    assert out["battery"] == refused("BATTERY_LOW")
    assert out["ebike"]["helmet_required"] is True and out["ebike"]["vehicle_type"] == "e_bike"
    assert out["qr"] == out["ebike"]
    assert out["both"] == 422


def test_xe_nguoi_khac_dang_giu_thi_khong_mo_duoc_xe_minh_giu_thi_duoc(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await _pick(sm, "bike")
        holder = await make_user(sm, "a@st.ueh.edu.vn")
        other = await make_user(sm, "b@st.ueh.edu.vn")
        for u in (holder, other):
            await _fund(sm, u, 50_000)
        async with client_for(sm) as c:
            await c.post(RES, json={"vehicle_code": v.code}, headers=bearer(holder))
            mine = await c.post(CHECK, json={"vehicle_code": v.code}, headers=bearer(holder))
            theirs = await c.post(CHECK, json={"vehicle_code": v.code}, headers=bearer(other))
        return mine, theirs

    mine, theirs = run_db(body)
    assert mine.status_code == 200 and mine.json()["helmet_required"] is False
    assert (theirs.status_code, theirs.json()["error"]["code"]) == (409, "VEHICLE_UNAVAILABLE")
