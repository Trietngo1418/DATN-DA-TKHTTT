"""Story 5.11 (FR-31, FR-10, NFR-10; AD-15, AD-16, AD-17): tra cứu Người thuê, Khóa tài khoản,
lịch sử Chuyến của một Người thuê bên quản trị (`GET /staff/trips?renter_id=`)."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import event, select, update

from app.core import clock
from app.core.audit import AuditLog
from app.core.enums import UserRole, WalletTxnKind
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Station, Tariff
from app.modules.fleet.models import Vehicle
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all

KEY = "k" * 64
RENTERS = "/api/v1/staff/renters"
TRIPS = "/api/v1/staff/trips"


@pytest.fixture
def now_clock():
    """Đồng hồ giả đứng ở giờ thật: Xe vừa nạp không bị coi là mất kết nối."""
    fc = clock.FakeClock(datetime.now(UTC))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


async def _name(sm, user, full_name: str) -> None:
    async with sm() as s, s.begin():
        await s.execute(
            update(UserAccount).where(UserAccount.id == user.id).values(full_name=full_name)
        )


async def _trip(
    sm, renter, *, minutes_ago: int, fare: int, violation: str = "none", station: str | None = None
) -> Trip:
    async with sm() as s, s.begin():
        v = (await s.execute(select(Vehicle).order_by(Vehicle.code).limit(1))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        end = None
        if station is not None:
            end = (await s.execute(select(Station.id).where(Station.name == station))).scalar_one()
        now = clock.now()
        trip = Trip(
            renter_id=renter.id,
            vehicle_id=v.id,
            tariff_id=tariff.id,
            started_at=now - timedelta(minutes=minutes_ago + 10),
            ended_at=now - timedelta(minutes=minutes_ago),
            actual_m=1500,
            billed_m=1500,
            billed_minutes=10,
            fare=fare,
            rating=4,
            violation_status=violation,
            end_station_id=end,
        )
        s.add(trip)
        await s.flush()
        return trip


@pytest.mark.req("FR-31")
def test_tim_theo_ten_hoac_email_phan_trang_khong_thay_thi_rong(run_db) -> None:
    async def body(sm):
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        lan = await make_user(sm, "lananh.nguyen@st.ueh.edu.vn")
        await _name(sm, lan, "Nguyễn Lan Anh")
        ha = await make_user(sm, "ha.pham@ueh.edu.vn")
        await _name(sm, ha, "Phạm Thu Hà")
        await make_user(sm, "khoa@st.ueh.edu.vn")
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            by_name = await c.get(RENTERS, params={"q": "lan anh"}, headers=bearer(ops))
            by_email = await c.get(RENTERS, params={"q": "HA.PHAM"}, headers=bearer(ops))
            wildcard = await c.get(RENTERS, params={"q": "%"}, headers=bearer(ops))
            none = await c.get(RENTERS, params={"q": "khongcoai"}, headers=bearer(ops))
            page2 = await c.get(RENTERS, params={"page": 2, "page_size": 2}, headers=bearer(ops))
            as_renter = await c.get(RENTERS, headers=bearer(renter))
            detail = await c.get(f"{RENTERS}/{lan.id}", headers=bearer(ops))
            staff_id = await c.get(f"{RENTERS}/{ops.id}", headers=bearer(ops))
            missing = await c.get(f"{RENTERS}/{uuid.uuid4()}", headers=bearer(ops))
        return by_name, by_email, wildcard, none, page2, as_renter, detail, staff_id, missing

    by_name, by_email, wildcard, none, page2, as_renter, detail, staff_id, missing = run_db(body)
    assert [r["email"] for r in by_name.json()["items"]] == ["lananh.nguyen@st.ueh.edu.vn"]
    assert [r["full_name"] for r in by_email.json()["items"]] == ["Phạm Thu Hà"]
    # Ký tự đại diện của LIKE được thoát: "%" không khớp mọi dòng.
    assert wildcard.json()["total"] == 0
    assert none.status_code == 200 and none.json() == {
        "items": [],
        "total": 0,
        "page": 1,
        "page_size": 20,
    }
    # Chỉ Người thuê: 4 tài khoản, trang 2 cỡ 2 còn 2 dòng; nhân viên không có trong danh sách.
    assert page2.json()["total"] == 4 and len(page2.json()["items"]) == 2
    assert as_renter.status_code == 403
    d = detail.json()
    assert d["renter_kind"] == "student" and d["account_locked"] is False and "activated_at" in d
    assert d["confirmed_violations"] == 0
    assert "password_hash" not in detail.text
    assert staff_id.status_code == 404 and staff_id.json()["error"]["code"] == "RENTER_NOT_FOUND"
    assert missing.status_code == 404


@pytest.mark.req("FR-31", "FR-10", "NFR-10")
def test_khoa_thi_khong_giu_khong_mo_khoa_van_dang_nhap_mo_lai_thue_duoc(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, 50_000, f"vnp:{uuid.uuid4()}")
            code = (
                await s.execute(
                    select(Vehicle.code)
                    .where(Vehicle.status == "available", Vehicle.vehicle_type == "bike")
                    .order_by(Vehicle.code)
                    .limit(1)
                )
            ).scalar_one()
        out = {}
        async with client_for(sm) as c:
            out["ops_lock"] = await c.post(f"{RENTERS}/{u.id}/lock", headers=bearer(ops))
            out["lock"] = await c.post(f"{RENTERS}/{u.id}/lock", headers=bearer(admin))
            out["again"] = await c.post(f"{RENTERS}/{u.id}/lock", headers=bearer(admin))
            # Khóa không thu hồi token: vẫn xem hồ sơ, Ví.
            out["profile"] = await c.get("/api/v1/me/profile", headers=bearer(u))
            out["wallet"] = await c.get("/api/v1/me/wallet", headers=bearer(u))
            out["reserve"] = await c.post(
                "/api/v1/me/reservations", json={"vehicle_code": code}, headers=bearer(u)
            )
            out["check"] = await c.post(
                "/api/v1/me/unlock-checks", json={"vehicle_code": code}, headers=bearer(u)
            )
            out["unlock"] = await c.post(f"{RENTERS}/{u.id}/unlock", headers=bearer(admin))
            out["reserve2"] = await c.post(
                "/api/v1/me/reservations", json={"vehicle_code": code}, headers=bearer(u)
            )
        async with sm() as s:
            out["audit"] = [
                (a.action, a.old_value, a.new_value)
                for a in (
                    await s.execute(
                        select(AuditLog)
                        .where(AuditLog.entity == "user_account", AuditLog.entity_id == str(u.id))
                        .order_by(AuditLog.at)
                    )
                ).scalars()
            ]
        return out

    out = run_db(body)
    assert out["ops_lock"].status_code == 403
    assert out["lock"].status_code == 200 and out["lock"].json()["account_locked"] is True
    assert out["again"].status_code == 200
    assert out["profile"].status_code == 200 and out["wallet"].status_code == 200
    assert out["reserve"].status_code == 403
    assert out["reserve"].json()["error"]["code"] == "ACCOUNT_LOCKED"
    assert "ACCOUNT_LOCKED" in out["check"].text
    assert out["unlock"].json()["account_locked"] is False
    assert out["reserve2"].status_code == 201
    # Khóa lại khi đã khóa không ghi thêm dòng: đúng một dòng khóa, một dòng mở.
    assert out["audit"] == [
        ("renter.lock", {"account_locked": False}, {"account_locked": True}),
        ("renter.unlock", {"account_locked": True}, {"account_locked": False}),
    ]


@pytest.mark.req("FR-31", "FR-53")
def test_lich_su_chuyen_cua_mot_nguoi_thue_nhan_vien_khong_co_truong_cuoc(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        await _trip(sm, u, minutes_ago=60, fare=8_000)
        await _trip(sm, u, minutes_ago=5, fare=3_500)
        await _trip(sm, other, minutes_ago=30, fare=5_000)
        async with client_for(sm) as c:
            as_ops = await c.get(TRIPS, params={"renter_id": str(u.id)}, headers=bearer(ops))
            as_admin = await c.get(TRIPS, params={"renter_id": str(u.id)}, headers=bearer(admin))
            everyone = await c.get(TRIPS, headers=bearer(ops))
            renter = await c.get(TRIPS, headers=bearer(u))
        return as_ops, as_admin, everyone, renter

    as_ops, as_admin, everyone, renter = run_db(body)
    ops_items = as_ops.json()["items"]
    assert [i["renter_email"] for i in ops_items] == ["sv@st.ueh.edu.vn"] * 2
    # Mới bắt đầu trước; trường Cước bị bỏ hẳn với nhân viên, không phải null.
    assert ops_items[0]["started_at"] > ops_items[1]["started_at"]
    assert all("fare" not in i for i in ops_items) and "fare" not in as_ops.text
    assert [i["fare"] for i in as_admin.json()["items"]] == [3_500, 8_000]
    assert ops_items[0]["rating"] == 4 and ops_items[0]["vehicle_code"]
    assert everyone.json()["total"] == 3
    assert renter.status_code == 403


DAY = 24 * 60


@pytest.mark.req("FR-31")
def test_danh_sach_vi_pham_nhieu_lan_truoc_dem_chuyen_30_ngay(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        names = ("cu", "moi", "khoa", "nhieu", "it", "chua")
        u = {n: await make_user(sm, f"{n}@st.ueh.edu.vn") for n in names}
        u["thay"] = await make_user(sm, "thay@ueh.edu.vn")

        async def trip(who: str, days: float, violation: str = "none", station=None) -> None:
            minutes = round(days * DAY)
            await _trip(
                sm, u[who], minutes_ago=minutes, fare=1, violation=violation, station=station
            )

        async with sm() as s:
            stations = list(await s.scalars(select(Station.name).order_by(Station.name).limit(2)))
        # Hai người cùng 2 vi phạm: ai vi phạm gần hơn đứng trước, dù đi ít hơn.
        for d in (3, 10):
            await trip("moi", d, "confirmed", stations[0] if d == 3 else stations[1])
        for d in (5, 6):
            await trip("cu", d, "confirmed")
        for d in (1, 2, 4):
            await trip("cu", d)
        # Vi phạm cũ hơn 30 ngày và cờ chưa xét, đã bỏ không tính.
        await trip("nhieu", 31, "confirmed", stations[1])
        await trip("nhieu", 1, "confirmed", stations[0])
        await trip("nhieu", 2, "pending")
        await trip("nhieu", 3, "dismissed")
        for d in (1, 2):
            await trip("khoa", d, "confirmed")
        await trip("it", 40)
        await trip("thay", 40)
        await trip("thay", 41)
        async with sm() as s, s.begin():
            await s.execute(
                update(UserAccount)
                .where(UserAccount.id == u["khoa"].id)
                .values(account_locked=True)
            )
        out = {}
        async with client_for(sm) as c:

            async def get(key: str, path: str = RENTERS, **params) -> None:
                out[key] = await c.get(path, params=params, headers=bearer(ops))

            await get("all")
            await get("repeat", group="repeat")
            await get("locked", group="locked")
            await get("other", group="other")
            await get("staff", renter_kind="staff")
            await get("repeat_q", group="repeat", q="moi@")
            await get("page2", page=2, page_size=3)
            await get("bad", group="khac")
            await get("counts", f"{RENTERS}/counts")
            out["renter"] = await c.get(f"{RENTERS}/counts", headers=bearer(u["it"]))
            await get("detail", f"{RENTERS}/{u['nhieu'].id}")
        return out, stations

    out, stations = run_db(body)

    def who(key: str) -> list[str]:
        return [i["email"].split("@")[0] for i in out[key].json()["items"]]

    assert who("all")[:3] == ["moi", "cu", "nhieu"]
    # Không đi trong 30 ngày thì theo tổng số chuyến, chưa đi đứng cuối.
    assert who("all")[-3:] == ["thay", "it", "chua"]
    assert who("repeat") == ["moi", "cu"] and out["repeat"].json()["total"] == 2
    assert who("locked") == ["khoa"]
    assert who("other") == ["nhieu", "thay", "it", "chua"]
    assert who("staff") == ["thay"]
    assert who("repeat_q") == ["moi"]
    assert who("page2") == who("all")[3:6] and out["page2"].json()["total"] == 7
    assert out["bad"].status_code == 422
    assert out["counts"].json() == {"total": 7, "repeat": 2, "locked": 1, "rough": 0}
    assert out["renter"].status_code == 403

    rows = {i["email"].split("@")[0]: i for i in out["all"].json()["items"]}
    assert rows["moi"]["last_violation_station"] == stations[0]
    assert (rows["cu"]["trips_30d"], rows["cu"]["violations_30d"]) == (5, 2)
    assert rows["cu"]["last_violation_station"] is None
    n = rows["nhieu"]
    assert (n["trips_30d"], n["trips_total"], n["violations_30d"]) == (3, 4, 1)
    assert rows["it"]["trips_30d"] == 0 and rows["it"]["last_trip_at"]
    assert rows["chua"]["trips_total"] == 0 and rows["chua"]["last_trip_at"] is None

    # Hồ sơ cùng số liệu với dòng danh sách, kèm mọi vi phạm đã xác nhận.
    d = out["detail"].json()
    assert {k: d[k] for k in n} == n
    assert d["confirmed_violations"] == 2
    assert [v["end_station"] for v in d["violations"]] == stations


@pytest.mark.req("FR-31", "FR-53")
def test_ho_so_chuyen_gan_nhat_nhan_vien_khong_nhan_cuoc(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        for i in range(6):
            await _trip(sm, u, minutes_ago=60 * (i + 1), fare=1_000 * (i + 1))
        async with client_for(sm) as c:
            as_admin = await c.get(f"{RENTERS}/{u.id}", headers=bearer(admin))
            as_ops = await c.get(f"{RENTERS}/{u.id}", headers=bearer(ops))
            txns = await c.get(f"{RENTERS}/{u.id}/transactions", headers=bearer(ops))
            locked = await c.post(f"{RENTERS}/{u.id}/lock", headers=bearer(admin))
        return as_admin, as_ops, txns, locked

    as_admin, as_ops, txns, locked = run_db(body)
    assert [t["fare"] for t in as_admin.json()["recent_trips"]] == [1_000, 2_000, 3_000, 4_000]
    assert as_admin.json()["trips_total"] == 6
    assert len(as_ops.json()["recent_trips"]) == 4
    assert "fare" not in as_ops.text and "balance" not in as_ops.text
    assert txns.status_code == 403
    assert locked.json()["account_locked"] is True and locked.json()["trips_total"] == 6


@pytest.mark.req("FR-31")
def test_danh_sach_khong_truy_van_theo_tung_dong(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        for i in range(5):
            u = await make_user(sm, f"sv{i}@st.ueh.edu.vn")
            await _trip(sm, u, minutes_ago=60, fare=1, violation="confirmed")
        seen: list[str] = []
        engine = sm.kw["bind"].sync_engine

        def count(_conn, _cur, sql, *_rest) -> None:
            if "trip" in sql:
                seen.append(sql)

        event.listen(engine, "before_cursor_execute", count)
        try:
            async with client_for(sm) as c:
                r = await c.get(RENTERS, headers=bearer(ops))
        finally:
            event.remove(engine, "before_cursor_execute", count)
        return r, seen

    r, seen = run_db(body)
    assert len(r.json()["items"]) == 5
    # Đếm, lấy trang, lấy bãi của vi phạm gần nhất: ba truy vấn dù bao nhiêu dòng.
    assert len(seen) == 3
