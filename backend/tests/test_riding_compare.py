"""So cách lái với mức thường (FR-52): API của Người thuê, hồ sơ và bộ lọc "Lái mạnh tay" bên
quản trị. Hệ số mô hình đặt thẳng vào `model_run`; phần học kiểm ở `test_ml_models.py`."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select, update

from app.core import clock
from app.core.enums import UserRole
from app.ml import riding
from app.ml.runs import RunRecord, upsert_run
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Tariff
from app.modules.fleet.driving import _point
from app.modules.fleet.models import DrivingEvent, Vehicle
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

KEY = "k" * 64
RENTERS = "/api/v1/staff/renters"
MINE = "/api/v1/me/driving-score"
# Mức thường không phụ thuộc Chuyến: đúng 0,5 lần mỗi Chuyến cho cả ba loại.
FLAT = {k: {"intercept": -0.693147, **dict.fromkeys(riding.TERMS, 0.0)} for k in riding.KINDS}


@pytest.fixture
def now_clock():
    fc = clock.FakeClock(datetime.now(UTC).replace(microsecond=0))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


async def _learned(sm) -> None:
    async with sm() as s, s.begin():
        await upsert_run(
            s,
            RunRecord(
                run_id="t:riding",
                model="riding",
                kind="train",
                trigger="cli",
                status="succeeded",
                params={"coef": FLAT},
                started_at=clock.now(),
                finished_at=clock.now(),
            ),
        )


async def _rides(sm, renter, trips: int, *, days_ago: float = 1, **events: int) -> None:
    """`trips` Chuyến đã trả, mọi Sự kiện lái dồn vào Chuyến đầu."""
    async with sm() as s, s.begin():
        v = (await s.execute(select(Vehicle).order_by(Vehicle.code).limit(1))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        start = clock.now() - timedelta(days=days_ago)
        ids = [uuid.uuid4() for _ in range(trips)]
        for i, tid in enumerate(ids):
            at = start - timedelta(hours=i)
            s.add(
                Trip(
                    id=tid,
                    renter_id=renter.id,
                    vehicle_id=v.id,
                    tariff_id=tariff.id,
                    started_at=at,
                    ended_at=at + timedelta(minutes=10),
                    actual_m=1500,
                    driving_score=90,
                )
            )
        await s.flush()
        for kind, n in events.items():
            for i in range(n):
                over = kind == "overspeed"
                s.add(
                    DrivingEvent(
                        vehicle_id=v.id,
                        trip_id=ids[0],
                        kind=kind,
                        source="server" if over else "device",
                        # Mỗi người một giây riêng: (xe, loại, ts) là khóa duy nhất.
                        ts=start + timedelta(seconds=i, microseconds=renter.id.int % 10**6),
                        received_at=start,
                        location=_point(106.64, 10.706),
                        speed_kmh=30.0 if over else None,
                        limit_kmh=20 if over else None,
                    )
                )


@pytest.mark.req("FR-52")
def test_nguoi_thue_xem_muc_thuong_cua_minh(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        await _rides(sm, a, 10, hard_brake=14, hard_accel=5, overspeed=4)
        await _rides(sm, a, 5, days_ago=40, hard_brake=9)  # quá 30 ngày: không tính
        few = await make_user(sm, "few@st.ueh.edu.vn")
        await _rides(sm, few, 4, days_ago=3, hard_brake=12)
        async with client_for(sm) as c:
            assert (await c.get(MINE, headers=bearer(a))).json()["compare"] is None  # chưa học
            await _learned(sm)
            async with sm() as s, s.begin():  # dòng đánh giá mới hơn không che lần học
                await upsert_run(
                    s,
                    RunRecord(
                        run_id="eval:riding",
                        model="riding",
                        kind="eval",
                        trigger="cli",
                        status="succeeded",
                        started_at=clock.now() + timedelta(minutes=1),
                    ),
                )
            mine = (await c.get(MINE, headers=bearer(a))).json()
            other = (await c.get(MINE, headers=bearer(few))).json()
            return mine, other

    mine, other = run_db(body)
    assert mine["compare"] == {
        "trips": 10,
        "rough": False,  # chỉ một loại vượt, tính cả ba loại chưa tới 1,5 lần
        "kinds": [
            {"kind": "hard_brake", "count": 14, "usual": 5.0, "high": True},
            {"kind": "hard_accel", "count": 5, "usual": 5.0, "high": False},
            {"kind": "overspeed", "count": 4, "usual": 5.0, "high": False},
        ],
    }
    assert mine["average"] == 90.0  # Điểm lái giữ nguyên công thức
    assert other["average"] == 90.0 and other["compare"] is None  # dưới 5 Chuyến


@pytest.mark.req("FR-52", "FR-31")
def test_loc_nguoi_lai_manh_tay(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        users = {}
        for name, hard in (("vua", 12), ("nang", 24), ("khoa", 30), ("em", 4)):
            u = users[name] = await make_user(sm, f"{name}@st.ueh.edu.vn")
            await _rides(sm, u, 10, hard_brake=hard, hard_accel=hard, overspeed=hard)
        async with sm() as s, s.begin():
            await s.execute(
                update(UserAccount)
                .where(UserAccount.id == users["khoa"].id)
                .values(account_locked=True)
            )
        head = bearer(ops)
        async with client_for(sm) as c:
            before = (await c.get(RENTERS, params={"group": "rough"}, headers=head)).json()
            await _learned(sm)
            rough = (await c.get(RENTERS, params={"group": "rough"}, headers=head)).json()
            every = (await c.get(RENTERS, headers=head)).json()
            counts = (await c.get(f"{RENTERS}/counts", headers=head)).json()
            one = await c.get(f"{RENTERS}/{users['nang'].id}/driving-score", headers=head)
            return before, rough, every, counts, one.json()

    before, rough, every, counts, one = run_db(body)
    assert before["items"] == [] and before["total"] == 0
    assert [r["email"].split("@")[0] for r in rough["items"]] == ["nang", "vua"]
    assert rough["items"][0]["riding"] == {"kind": "hard_brake", "count": 24, "usual": 5.0}
    assert all(r["riding"] is None for r in every["items"])
    assert (counts["rough"], counts["locked"], counts["total"]) == (2, 1, 4)
    assert one["compare"]["rough"] is True
