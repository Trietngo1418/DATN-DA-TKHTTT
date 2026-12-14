"""Story 5.11 (FR-31, FR-10, NFR-10; AD-15, AD-16, AD-17): tra cứu Người thuê, Khóa tài khoản,
lịch sử Chuyến của một Người thuê bên quản trị (`GET /staff/trips?renter_id=`)."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select, update

from app.core import clock
from app.core.audit import AuditLog
from app.core.enums import UserRole, WalletTxnKind
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Tariff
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


async def _trip(sm, renter, *, minutes_ago: int, fare: int) -> Trip:
    async with sm() as s, s.begin():
        v = (await s.execute(select(Vehicle).order_by(Vehicle.code).limit(1))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        now = datetime.now(UTC)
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
