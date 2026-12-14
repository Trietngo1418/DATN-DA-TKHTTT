"""Story 5.9 (NFR-11, FR-53, FR-15; AD-16, AD-30): Chuyến mẫu qua `compute_fare`, `wallet.apply_txn`
và danh sách, chi tiết Chuyến bên quản trị."""

from datetime import UTC, date, datetime

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select

from app.core.enums import UserRole, WalletTxnKind
from app.modules.catalog.models import Tariff
from app.modules.catalog.pricing import compute_fare
from app.modules.fleet.models import Alert, Telemetry, Vehicle
from app.modules.support.models import Notification
from app.modules.trips.models import Trip
from app.modules.wallet.models import WalletTxn
from app.seed.catalog import seed_all
from app.seed.trips import seed_trips

KEY = "k" * 64
END = date(2026, 12, 1)
TRIPS = "/api/v1/staff/trips"


async def _seed(sm, count: int = 40) -> dict[str, int]:
    async with sm() as s, s.begin():
        return await seed_trips(s, count=count, seed=7, end=END, days=10)


@pytest.mark.req("NFR-11")
def test_chuyen_mau_qua_ham_cuoc_va_so_cai_vi_chay_lai_khong_trung(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        first = await _seed(sm)
        again = await _seed(sm)
        async with sm() as s:
            trips = (await s.execute(select(Trip).order_by(Trip.started_at))).scalars().all()
            tariffs = {t.id: t for t in (await s.execute(select(Tariff))).scalars()}
            types = dict((await s.execute(select(Vehicle.id, Vehicle.vehicle_type))).all())
            charges = {
                t.trip_id: t
                for t in (
                    await s.execute(
                        select(WalletTxn).where(WalletTxn.kind == WalletTxnKind.TRIP_CHARGE.value)
                    )
                ).scalars()
            }
            kinds = set(
                (
                    await s.execute(
                        select(Tariff.renter_kind).join(Trip, Trip.tariff_id == Tariff.id)
                    )
                ).scalars()
            )
            alerts = (await s.execute(select(func.count()).select_from(Alert))).scalar_one()
            notes = (await s.execute(select(func.count()).select_from(Notification))).scalar_one()
            fixes = (await s.execute(select(func.count()).select_from(Telemetry))).scalar_one()
        return first, again, trips, tariffs, types, charges, kinds, alerts, notes, fixes

    first, again, trips, tariffs, types, charges, kinds, alerts, notes, fixes = run_db(body)
    assert first["trips"] == 40 and again == {"trips": 0, "skipped": 40, "telemetry": 0}
    assert len(trips) == 40 and all(t.is_seed for t in trips)
    end = datetime(2026, 11, 30, 17, 0, tzinfo=UTC)  # 0 giờ 1/12 giờ Việt Nam
    assert all(t.ended_at is not None and t.ended_at <= end for t in trips)
    assert len({t.started_at.date() for t in trips}) >= 5
    assert set(types[t.vehicle_id] for t in trips) == {"e_scooter", "e_bike", "bike"}
    assert kinds == {"student", "staff"}
    for t in trips:
        seconds = int((t.ended_at - t.started_at).total_seconds())
        fare = compute_fare(tariffs[t.tariff_id], seconds, t.billed_m)
        assert t.fare == fare.total and t.billed_minutes == fare.minutes
        # Giao dịch trừ cước đúng số tiền, khóa như luồng thật, giờ theo đồng hồ giả lúc trả xe.
        txn = charges[t.id]
        assert txn.amount == t.fare and txn.idempotency_key == f"trip:{t.id}"
        assert txn.created_at == t.ended_at
    assert alerts == 0 and notes == 0
    assert fixes == first["telemetry"] > 40


@pytest.mark.req("FR-53", "FR-15")
def test_chi_tiet_chuyen_nhan_vien_khong_co_cuoc_quan_tri_khop_vi(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        await _seed(sm, 25)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s:
            rated = (
                await s.execute(
                    select(Trip)
                    .where(Trip.rating.is_not(None), Trip.comment.is_not(None))
                    .order_by(Trip.started_at)
                    .limit(1)
                )
            ).scalar_one()
            code = await s.scalar(select(Vehicle.code).where(Vehicle.id == rated.vehicle_id))
        async with client_for(sm) as c:
            out = {
                "admin": await c.get(f"{TRIPS}/{rated.id}", headers=bearer(admin)),
                "ops": await c.get(f"{TRIPS}/{rated.id}", headers=bearer(ops)),
                "missing": await c.get(
                    f"{TRIPS}/00000000-0000-0000-0000-000000000000", headers=bearer(ops)
                ),
                "by_code": await c.get(TRIPS, params={"q": code.lower()}, headers=bearer(ops)),
                "page": await c.get(
                    TRIPS, params={"page_size": 10, "page": 3}, headers=bearer(ops)
                ),
            }
        return out, rated, code

    out, rated, code = run_db(body)
    a = out["admin"].json()
    assert a["rating"] == rated.rating and a["comment"] == rated.comment and a["is_seed"]
    assert a["fare"] == rated.fare == a["charged"] == a["fare_breakdown"]["total"]
    assert a["refunded"] == 0 and len(a["track"]) >= 2 and a["end_station"]
    o = out["ops"].json()
    for k in ("fare", "fare_breakdown", "charged", "refunded"):
        assert k not in o
    assert o["track"] == a["track"] and o["renter_email"] == a["renter_email"]
    assert out["missing"].status_code == 404
    assert out["missing"].json()["error"]["code"] == "TRIP_NOT_FOUND"
    assert {i["vehicle_code"] for i in out["by_code"].json()["items"]} == {code}
    page = out["page"].json()
    assert page["total"] == 25 and len(page["items"]) == 5
