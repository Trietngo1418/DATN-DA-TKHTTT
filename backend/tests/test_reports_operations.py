"""Story 12.1 (phần 12.1) backend (FR-36 phần vận hành, NFR-09; K1, K8, K9): báo cáo vận hành."""

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select

from app.core.enums import UserRole
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle, VehicleStatusHistory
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
