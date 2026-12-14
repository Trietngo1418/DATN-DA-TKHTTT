"""Story 12.3 (phần 12.3, 12.4) backend (FR-36, FR-37, NFR-09; AD-13): doanh thu và tệp Excel."""

from datetime import date, datetime, timedelta
from io import BytesIO
from zoneinfo import ZoneInfo

import pytest
from authutil import bearer, client_for, make_user
from openpyxl import load_workbook
from sqlalchemy import select

from app.core import clock
from app.core.enums import UserRole, WalletTxnKind
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all

KEY = "k" * 64
VN = ZoneInfo("Asia/Ho_Chi_Minh")
URL = "/api/v1/staff/reports/revenue"


def vn(y: int, m: int, d: int, hh: int, mm: int = 0) -> datetime:
    return datetime(y, m, d, hh, mm, tzinfo=VN)


async def _vehicle(sm, vehicle_type: str) -> Vehicle:
    async with sm() as s:
        return (
            (
                await s.execute(
                    select(Vehicle)
                    .where(Vehicle.vehicle_type == vehicle_type)
                    .order_by(Vehicle.code)
                )
            )
            .scalars()
            .first()
        )


async def _trip(sm, renter, v: Vehicle, ended: datetime, fare: int) -> Trip:
    async with sm() as s, s.begin():
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        t = Trip(
            renter_id=renter.id,
            vehicle_id=v.id,
            tariff_id=tariff.id,
            started_at=ended - timedelta(minutes=10),
            ended_at=ended,
            actual_m=1200,
            billed_m=1200,
            billed_minutes=10,
            fare=fare,
        )
        s.add(t)
        await s.flush()
        clock.set_clock(clock.FakeClock(ended))
        await wallet.apply_txn(
            s, renter.id, WalletTxnKind.TRIP_CHARGE, fare, f"trip:{t.id}", trip_id=t.id
        )
        return t


async def _refund(sm, renter, at: datetime, amount: int, kind, key: str, trip=None) -> None:
    clock.set_clock(clock.FakeClock(at))
    async with sm() as s, s.begin():
        await wallet.apply_txn(
            s, renter.id, kind, amount, key, reason="hoàn", trip_id=trip.id if trip else None
        )


@pytest.mark.req("FR-36")
@pytest.mark.req("FR-37")
@pytest.mark.req("NFR-09")
def test_doanh_thu_theo_ngay_gio_viet_nam_tru_tien_hoan_va_xuat_excel(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        sc, bk = await _vehicle(sm, "e_scooter"), await _vehicle(sm, "bike")
        try:
            # Kỳ 01–02/11/2026. 00:30 ngày 02/11 giờ VN vẫn là 01/11 theo UTC.
            t1 = await _trip(sm, u, sc, vn(2026, 11, 1, 10), 10_000)
            await _trip(sm, u, bk, vn(2026, 11, 1, 23, 30), 5_000)
            await _trip(sm, u, sc, vn(2026, 11, 2, 0, 30), 7_000)
            # Kỳ trước 30–31/10 và một Chuyến ngoài cả hai kỳ.
            await _trip(sm, u, sc, vn(2026, 10, 31, 9), 4_000)
            await _trip(sm, u, sc, vn(2026, 11, 3, 9), 9_999)
            await _refund(sm, u, vn(2026, 11, 2, 8), 1_600, WalletTxnKind.REFUND, "complaint:x", t1)
            await _refund(sm, u, vn(2026, 11, 1, 12), 500, WalletTxnKind.MANUAL_REFUND, "manual:y")
        finally:
            clock.reset_clock()
        q = {"start": "2026-11-01", "end": "2026-11-02"}
        async with client_for(sm) as c:
            all_ = await c.get(URL, params=q, headers=bearer(admin))
            scooter = await c.get(
                URL, params={**q, "vehicle_type": "e_scooter"}, headers=bearer(admin)
            )
            denied = await c.get(URL, params=q, headers=bearer(op))
            denied_x = await c.get(f"{URL}.xlsx", params=q, headers=bearer(op))
            bad = await c.get(
                URL, params={"start": "2026-11-02", "end": "2026-11-01"}, headers=bearer(admin)
            )
            x = await c.get(f"{URL}.xlsx", params=q, headers=bearer(admin))
        return all_, scooter, denied, denied_x, bad, x

    all_, scooter, denied, denied_x, bad, x = run_db(body)
    r = all_.json()
    # Cước 10.000 + 5.000 + 7.000; hoàn 1.600 + 500; Nợ cước vẫn tính doanh thu.
    assert (r["fares"], r["refunds"], r["total"]) == (22_000, 2_100, 19_900)
    assert r["previous_total"] == 4_000
    assert r["refund_rate"] == round(2_100 / 22_000, 4)
    d1, d2 = r["days"]
    assert (d1["day"], d1["total"], d1["previous_total"]) == ("2026-11-01", 14_500, 0)
    assert d1["by_type"] == {"e_scooter": 10_000, "bike": 5_000}
    assert (d2["total"], d2["previous_total"]) == (5_400, 4_000)
    lines = {t["vehicle_type"]: t for t in r["by_type"]}
    assert (lines["e_scooter"]["trips"], lines["e_scooter"]["revenue"]) == (2, 15_400)
    assert lines["bike"]["revenue"] == 5_000
    n = lines["e_scooter"]["usable_vehicles"]
    assert n > 0 and lines["e_scooter"]["per_vehicle_day"] == round(15_400 / n / 2)

    s = scooter.json()
    # Lọc Loại xe: tiền hoàn không gắn Chuyến (500) không vào.
    assert (s["fares"], s["refunds"], s["total"]) == (17_000, 1_600, 15_400)
    assert [t["vehicle_type"] for t in s["by_type"]] == ["e_scooter"]

    assert denied.status_code == 403 and denied_x.status_code == 403
    assert bad.status_code == 422

    assert x.status_code == 200 and "spreadsheetml" in x.headers["content-type"]
    wb = load_workbook(BytesIO(x.content))
    trips = wb["Chuyến"]
    assert trips.max_row - 1 == 3  # mỗi Chuyến trong kỳ một dòng
    assert sorted(row[9].value for row in trips.iter_rows(min_row=2)) == [5_000, 7_000, 10_000]
    refunded = {row[9].value: row[10].value for row in trips.iter_rows(min_row=2)}
    assert refunded[10_000] == 1_600
    totals = {row[0].value: row[1].value for row in wb["Doanh thu"].iter_rows() if row[0].value}
    assert totals["Doanh thu sau hoàn"] == 19_900
    assert date(2026, 11, 1) in {
        row[0].value.date() if isinstance(row[0].value, datetime) else row[0].value
        for row in wb["Doanh thu"].iter_rows(min_row=2)
    }


@pytest.mark.req("FR-36")
def test_ky_truoc_theo_loai_xe_do_phu_du_lieu_va_ly_do_hoan_tien(run_db) -> None:
    from app.modules.wallet.models import Complaint

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv3@st.ueh.edu.vn")
        admin = await make_user(sm, "qt3@ueh.edu.vn", UserRole.ADMIN)
        sc = await _vehicle(sm, "e_scooter")
        eb = await _vehicle(sm, "e_bike")
        # Kỳ 3–4/12: 2 chuyến scooter; kỳ trước 1–2/12: 1 chuyến xe đạp điện mỗi ngày.
        t1 = await _trip(sm, u, sc, vn(2026, 12, 3, 9), 6_000)
        await _trip(sm, u, sc, vn(2026, 12, 4, 9), 4_000)
        await _trip(sm, u, eb, vn(2026, 12, 1, 9), 3_000)
        await _trip(sm, u, eb, vn(2026, 12, 2, 9), 3_000)
        clock.reset_clock()
        async with sm() as s, s.begin():
            base = {"renter_id": u.id, "trip_id": t1.id, "content": "x", "requested_amount": 1_000}
            refunded = Complaint(
                **base,
                category="gps_route",
                status="accepted",
                refund_amount=1_000,
                decided_at=vn(2026, 12, 3, 12),
                created_at=vn(2026, 12, 3, 10),
            )
            waiting = Complaint(**base, status="pending", created_at=vn(2026, 12, 4, 8))
            s.add_all([refunded, waiting])
        async with client_for(sm) as c:
            r = await c.get(
                URL, params={"start": "2026-12-03", "end": "2026-12-04"}, headers=bearer(admin)
            )
        return r

    r = run_db(body)
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["prev_days_with_trips"] == 2 and o["prev_comparable"] is True
    lines = {t["vehicle_type"]: t for t in o["by_type"]}
    assert lines["e_scooter"]["trips"] == 2 and lines["e_scooter"]["prev_trips"] == 0
    assert lines["e_bike"]["prev_trips"] == 2 and lines["e_bike"]["prev_fares"] == 6_000
    assert o["pending_complaints"] == 1
    assert o["oldest_pending_at"].startswith("2026-12-04T01:00")
    assert o["top_refund_category"] == "gps_route" and o["top_refund_count"] == 1
    assert o["refunded_complaints"] == 1
