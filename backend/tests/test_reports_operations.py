"""Story 12.1 (phần 12.1) backend (FR-36 phần vận hành, NFR-09; K1, K8, K9): báo cáo vận hành."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select

from app.core.enums import UserRole
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Alert, Vehicle, VehicleStatusHistory
from app.modules.maintenance.models import DamageReport
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

KEY = "k" * 64
VN = ZoneInfo("Asia/Ho_Chi_Minh")
URL = "/api/v1/staff/reports/operations"


def vn(m: int, d: int, hh: int, mm: int = 0) -> datetime:
    return datetime(2026, m, d, hh, mm, tzinfo=VN)


@pytest.mark.req("FR-36")
@pytest.mark.req("NFR-09")
def test_chuyen_theo_gio_cao_diem_k8_k9_k1_va_cong_suat_bai(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s, s.begin():
            tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
            scooters = list(
                (
                    await s.execute(
                        select(Vehicle)
                        .where(Vehicle.vehicle_type == "e_scooter")
                        .order_by(Vehicle.code)
                    )
                ).scalars()
            )
            starts = [vn(11, 5, 7, 5), vn(11, 5, 7, 20), vn(11, 5, 7, 40), vn(11, 5, 12, 10)]
            # Tuần trước cùng thứ: 2 Chuyến lúc 7 giờ.
            starts += [vn(10, 29, 7, 10), vn(10, 29, 7, 30)]
            for i, at in enumerate(starts):
                s.add(
                    Trip(
                        renter_id=u.id,
                        vehicle_id=scooters[i % 3].id,
                        tariff_id=tariff.id,
                        started_at=at,
                        ended_at=at + timedelta(minutes=10),
                        actual_m=800,
                        billed_m=800,
                        billed_minutes=10,
                        fare=5_000,
                    )
                )
            # Xe 1 bảo trì 00:00–06:00 (360 phút); Xe 2 mất kết nối từ 07:00 tới hết ngày.
            a, b = scooters[0].id, scooters[1].id
            s.add_all(
                [
                    VehicleStatusHistory(
                        vehicle_id=a, status="maintenance", changed_at=vn(11, 5, 0)
                    ),
                    VehicleStatusHistory(vehicle_id=a, status="available", changed_at=vn(11, 5, 6)),
                    VehicleStatusHistory(vehicle_id=b, status="offline", changed_at=vn(11, 5, 7)),
                    VehicleStatusHistory(vehicle_id=b, status="available", changed_at=vn(11, 6, 0)),
                ]
            )
            n_scooters = len(scooters)
        q = {"start": "2026-11-05", "end": "2026-11-05"}
        async with client_for(sm) as c:
            all_ = await c.get(URL, params=q, headers=bearer(op))
            sc = await c.get(URL, params={**q, "vehicle_type": "e_scooter"}, headers=bearer(op))
            bike = await c.get(URL, params={**q, "vehicle_type": "bike"}, headers=bearer(op))
            renter = await c.get(URL, params=q, headers=bearer(u))
        return all_, sc, bike, renter, n_scooters

    all_, sc, bike, renter, n = run_db(body)
    r = all_.json()
    assert all_.status_code == 200 and r["trips"] == 4
    assert r["by_hour"][7] == 3 and r["by_hour"][12] == 1 and sum(r["by_hour"]) == 4
    assert r["by_hour_last_week"][7] == 2
    assert r["peak_hours"] == [7]
    # K1 lúc 07:30: chỉ Xe 2 (mất kết nối) không dùng được.
    assert r["vehicles_at_peak"] - r["usable_at_peak"] == 1

    s = sc.json()
    [line] = s["by_type"]
    assert line["vehicle_type"] == "e_scooter" and line["trips"] == 4 and line["vehicles"] == n
    assert line["trip_minutes"] == 40
    # 360 phút bảo trì + 17 giờ mất kết nối (07:00 → 24:00).
    assert line["available_minutes"] == n * 1440 - 360 - 17 * 60
    assert line["utilization"] == round(40 / line["available_minutes"], 4)
    usable = line["usable_vehicles"]
    assert line["trips_per_vehicle_day"] == round(4 / usable, 2)

    assert bike.json()["trips"] == 0 and bike.json()["peak_hours"] == []
    loads = r["stations"]
    assert loads and all(st["load"] == round(st["parked"] / st["capacity"], 3) for st in loads)
    assert renter.status_code == 403


@pytest.mark.req("FR-36")
def test_k10_trung_vi_toi_luc_nhan_va_xong_theo_loai_viec(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s, s.begin():
            v = (await s.execute(select(Vehicle).order_by(Vehicle.code).limit(1))).scalar_one()
            t0 = vn(11, 5, 8)

            def alert(i: int, kind: str, claim: int | None, done: int | None) -> Alert:
                status = "resolved" if done is not None else "in_progress" if claim else "new"
                return Alert(
                    vehicle_id=v.id,
                    kind=kind,
                    source="threshold",
                    severity="high",
                    dedupe_key=f"k10-{i}",
                    status=status,
                    assignee_id=op.id if claim is not None else None,
                    opened_at=t0,
                    claimed_at=t0 + timedelta(minutes=claim) if claim is not None else None,
                    resolved_at=t0 + timedelta(minutes=done) if done is not None else None,
                    last_seen_at=t0,
                )

            # Chạy khi không có Chuyến: nhận sau 2, 4, 9 phút → trung vị 4; xong sau 30, 50 → 40.
            s.add_all(
                [
                    alert(1, "moving_without_trip", 2, 30),
                    alert(2, "moving_without_trip", 4, 50),
                    alert(3, "moving_without_trip", 9, None),
                    alert(4, "low_battery", None, None),
                    # Mở ngoài kỳ: không tính.
                    Alert(
                        vehicle_id=v.id,
                        kind="offline",
                        source="threshold",
                        severity="high",
                        dedupe_key="k10-old",
                        status="new",
                        opened_at=vn(11, 4, 8),
                        last_seen_at=vn(11, 4, 8),
                    ),
                ]
            )

            def damage(sev: str | None, claim_h: int | None, done_h: int | None) -> DamageReport:
                return DamageReport(
                    vehicle_id=v.id,
                    reporter_id=u.id,
                    category="brake",
                    severity=sev,
                    status="resolved" if done_h else "in_progress" if claim_h else "new",
                    assignee_id=op.id if claim_h is not None else None,
                    created_at=t0,
                    updated_at=t0,
                    claimed_at=t0 + timedelta(hours=claim_h) if claim_h is not None else None,
                    closed_at=t0 + timedelta(hours=done_h) if done_h is not None else None,
                )

            # Nặng: xong sau 20 giờ. Chưa đặt mức tính như nhẹ.
            s.add_all([damage("major", 1, 20), damage(None, 3, None), damage("minor", None, None)])
        q = {"start": "2026-11-05", "end": "2026-11-05"}
        async with client_for(sm) as c:
            res = await c.get(URL, params=q, headers=bearer(op))
            bike = await c.get(URL, params={**q, "vehicle_type": "bike"}, headers=bearer(op))
        return res, bike, v.vehicle_type

    res, bike, vtype = run_db(body)
    assert res.status_code == 200
    rows = {(h["kind"], h["subtype"]): h for h in res.json()["handling"]}
    assert list(rows) == [
        ("alert", "moving_without_trip"),
        ("alert", "out_of_zone"),
        ("alert", "other"),
        ("damage", "major"),
        ("damage", "minor"),
        ("violation", "pending"),
    ]
    mv = rows[("alert", "moving_without_trip")]
    assert (mv["opened"], mv["claimed"], mv["closed"]) == (3, 3, 2)
    assert mv["median_claim_minutes"] == 4 and mv["median_close_minutes"] == 40
    assert mv["claim_deadline_minutes"] == 5 and mv["close_deadline_minutes"] is None
    other = rows[("alert", "other")]
    assert other["opened"] == 1 and other["median_claim_minutes"] is None
    major = rows[("damage", "major")]
    assert major["median_close_minutes"] == 20 * 60 and major["close_deadline_minutes"] == 48 * 60
    minor = rows[("damage", "minor")]
    assert minor["opened"] == 2 and minor["median_claim_minutes"] == 180
    assert rows[("violation", "pending")]["close_deadline_minutes"] == 24 * 60
    if vtype != "bike":
        assert all(h["opened"] == 0 for h in bike.json()["handling"])


@pytest.mark.req("FR-36")
def test_ky_truoc_du_du_lieu_luc_dong_nhat_xe_ngung_nam_khong_va_mo_khoa_hong(run_db) -> None:
    from app.modules.fleet.models import VehicleCommand

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv2@st.ueh.edu.vn")
        op = await make_user(sm, "vh2@ueh.edu.vn", UserRole.OPERATOR)
        now = datetime.now(VN)
        async with sm() as s, s.begin():
            tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
            vs = list((await s.execute(select(Vehicle).order_by(Vehicle.code))).scalars())
            for v in vs:
                v.status = "available"
                v.added_at = now - timedelta(hours=1)

            def trip(v: Vehicle, at: datetime, minutes: int = 30) -> Trip:
                return Trip(
                    renter_id=u.id,
                    vehicle_id=v.id,
                    tariff_id=tariff.id,
                    started_at=at,
                    ended_at=at + timedelta(minutes=minutes),
                    actual_m=800,
                    billed_m=800,
                    billed_minutes=minutes,
                    fare=5_000,
                )

            # Kỳ 10–11/11: ngày 10 có 3 Chuyến chồng nhau lúc 8 giờ, ngày 11 có 1.
            s.add_all([trip(vs[i], vn(11, 10, 8, 5 * i)) for i in range(3)])
            s.add(trip(vs[3], vn(11, 11, 9)))
            # Kỳ trước 8–9/11: chỉ ngày 8 có Chuyến → không đủ dữ liệu để so.
            s.add(trip(vs[4], vn(11, 8, 9)))
            # Xe nằm không: vs[5] thêm 5 ngày trước, chưa chạy lần nào.
            vs[5].added_at = now - timedelta(days=5)
            # Xe ngừng: vs[6] bảo trì từ 5 giờ trước.
            vs[6].status = "maintenance"
            s.add(
                VehicleStatusHistory(
                    vehicle_id=vs[6].id, status="maintenance", changed_at=now - timedelta(hours=5)
                )
            )
            # Mở khóa hỏng 24 giờ qua: vs[7] hỏng 2/3 lần, vs[8] hỏng 1/1 lần (chưa tới ngưỡng).
            for v, results in ((vs[7], ["failed", "failed", "succeeded"]), (vs[8], ["failed"])):
                for k, status in enumerate(results):
                    sent = now - timedelta(hours=2, minutes=k)
                    s.add(
                        VehicleCommand(
                            vehicle_id=v.id,
                            kind="unlock",
                            purpose="trip_start",
                            status=status,
                            sent_at=sent,
                            deadline_at=sent + timedelta(seconds=30),
                        )
                    )
            codes = {k: vs[i].code for k, i in (("idle", 5), ("down", 6), ("unlock", 7))}
        async with client_for(sm) as c:
            r = await c.get(
                URL, params={"start": "2026-11-10", "end": "2026-11-11"}, headers=bearer(op)
            )
        return r, codes

    r, codes = run_db(body)
    assert r.status_code == 200, r.text
    o = r.json()
    assert o["prev_days_with_trips"] == 1 and o["prev_trips"] == 1
    assert o["prev_comparable"] is False
    b = o["busiest"]
    assert b["max_vehicles"] == 3 and b["median_vehicles"] == 2 and b["fleet"] > 0
    nr = o["not_rentable"]
    assert nr["count"] == 1 and nr["longest"]["code"] == codes["down"]
    assert 4.9 <= nr["longest"]["hours"] <= 5.1
    idle_codes = [v["code"] for v in o["idle"]]
    assert codes["idle"] in idle_codes and o["idle_count"] >= 1
    assert all(v["hours"] >= 48 for v in o["idle"])
    [fail] = o["unlock_failures"]
    assert fail["code"] == codes["unlock"] and fail["failed"] == 2 and fail["tries"] == 3
    assert set(o["peak_utilization"]) == {"e_scooter", "e_bike", "bike"}
