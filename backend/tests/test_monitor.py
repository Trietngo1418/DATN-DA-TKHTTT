"""Story 5.7 backend (EXPERIENCE.md K1, K2, K3): hàng việc có tuổi và hạn, dải số giám sát."""

import math
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select, update

from app.core.enums import UserRole
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Alert, Vehicle, VehicleStatusHistory
from app.modules.maintenance.models import DamageReport
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

KEY = "k" * 64


def _alert(v: Vehicle, kind: str, opened: datetime, status: str = "new") -> Alert:
    done = status == "resolved"
    return Alert(
        vehicle_id=v.id,
        kind=kind,
        source="threshold",
        severity="high",
        dedupe_key=f"{v.id}:{kind}",
        status=status,
        opened_at=opened,
        last_seen_at=opened,
        resolved_at=opened if done else None,
    )


@pytest.mark.req("FR-27")
def test_hang_viec_xep_khan_roi_qua_han_roi_theo_tuoi_va_dai_so(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        now = datetime.now(UTC)
        async with sm() as s, s.begin():
            vs = list((await s.execute(select(Vehicle).order_by(Vehicle.code))).scalars())
            tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
            s.add_all(
                [
                    _alert(vs[0], "moving_without_trip", now - timedelta(minutes=1)),
                    _alert(vs[1], "low_battery", now - timedelta(hours=3)),
                    _alert(vs[2], "offline", now - timedelta(minutes=30)),
                    _alert(vs[3], "fall", now - timedelta(hours=9), status="resolved"),
                ]
            )
            s.add(
                Trip(
                    renter_id=u.id,
                    vehicle_id=vs[4].id,
                    tariff_id=tariff.id,
                    started_at=now - timedelta(hours=26),
                    ended_at=now - timedelta(hours=25),
                    fare=3_000,
                    violation_status="pending",
                )
            )
            # Bãi tòa N1 hết xe từ 40 phút trước.
            stations = await catalog_repo.list_stations(s)
            n1 = next(st for st in stations if st.name == "Bãi tòa N1")
            ids = list(
                (await s.execute(select(Vehicle.id).where(Vehicle.station_id == n1.id))).scalars()
            )
            await s.execute(update(Vehicle).where(Vehicle.id.in_(ids)).values(status="maintenance"))
            s.add(
                VehicleStatusHistory(
                    vehicle_id=ids[0],
                    status="maintenance",
                    prev_status="available",
                    changed_at=now - timedelta(minutes=40),
                )
            )
            codes = [v.code for v in vs]
        async with sm() as s:
            rows = (
                (
                    await s.execute(
                        select(Vehicle.status).where(
                            Vehicle.station_id.in_(
                                [st.id for st in stations if st.campus_code == "N"]
                            )
                        )
                    )
                )
                .scalars()
                .all()
            )
        n_total = len(rows)
        n_usable = sum(1 for st in rows if st not in ("low_battery", "maintenance", "offline"))
        async with client_for(sm) as c:
            q = await c.get("/api/v1/staff/work-queue", headers=bearer(op))
            strip = await c.get("/api/v1/staff/monitor-strip", headers=bearer(op))
            denied = await c.get("/api/v1/staff/work-queue", headers=bearer(u))
        return q, strip, denied, codes, n_total, n_usable, n1.name

    q, strip, denied, codes, n_total, n_usable, n1 = run_db(body)
    items = q.json()
    assert [(i["kind"], i["vehicle_code"]) for i in items] == [
        ("alert", codes[0]),  # di chuyển khi không có Chuyến: lên đầu
        ("violation", codes[4]),  # quá hạn 24 giờ, cũ hơn
        ("alert", codes[1]),  # pin yếu quá hạn nhận việc 2 giờ
        ("alert", codes[2]),  # mất kết nối 30 phút, chưa quá hạn
    ]
    assert [i["overdue"] for i in items] == [False, True, True, False]
    assert items[0]["urgent"] and items[0]["status"] == "new"

    s = strip.json()
    n = next(k for k in s["k1"] if k["campus"] == "N")
    assert (n["usable"], n["total"]) == (n_usable, n_total)
    assert n["need"] == math.ceil(n_total * 0.9) and n["red"] == (n_usable < n_total * 0.85)
    assert s["k2"]["station_name"] == n1 and 39 <= s["k2"]["minutes"] <= 41
    assert s["k2"]["level"] == ("warn" if s["in_peak"] else "ok")
    # Dải số chỉ đếm việc (Cảnh báo, Báo hỏng): cờ vi phạm quá hạn nằm ở trang Chuyến.
    assert s["overdue"] == 1 and 179 <= s["oldest_overdue_minutes"] <= 181
    assert all(i["campus"] in ("N", "A", "B") for i in items)
    assert denied.status_code == 403


@pytest.mark.req("FR-27")
def test_hang_viec_co_bao_hong_chua_xong_voi_han_theo_muc(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        now = datetime.now(UTC)
        async with sm() as s, s.begin():
            vs = list((await s.execute(select(Vehicle).order_by(Vehicle.code))).scalars())

            def report(v, sev, created, status="new", claimed=None):
                return DamageReport(
                    vehicle_id=v.id,
                    reporter_id=u.id,
                    category="tire",
                    severity=sev,
                    status=status,
                    created_at=created,
                    updated_at=created,
                    claimed_at=claimed,
                    assignee_id=op.id if claimed else None,
                    closed_at=created if status == "resolved" else None,
                )

            s.add_all(
                [
                    report(vs[0], "major", now - timedelta(hours=5)),  # quá hạn nhận việc 4 giờ
                    report(vs[1], None, now - timedelta(hours=2)),  # chưa phân loại: hạn của nhẹ
                    report(vs[2], "major", now - timedelta(hours=1), "resolved"),
                ]
            )
            codes = [v.code for v in vs]
        async with client_for(sm) as c:
            q = await c.get("/api/v1/staff/work-queue", headers=bearer(op))
        return q.json(), codes

    items, codes = run_db(body)
    damage = [i for i in items if i["kind"] == "damage"]
    assert [(i["vehicle_code"], i["subtype"], i["overdue"]) for i in damage] == [
        (codes[0], "major", True),
        (codes[1], "unrated", False),
    ]
    assert all(i["category"] == "tire" for i in damage)


@pytest.mark.req("FR-27")
def test_mot_ham_dem_viec_khop_hang_viec_dai_so_va_tung_co_so(run_db) -> None:
    """Chuông, thanh bên, khối việc, tab cơ sở cùng đếm bằng `count_jobs` trên hàng việc."""
    from app.modules.reports import monitor

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        now = datetime.now(UTC)
        async with sm() as s, s.begin():
            vs = list((await s.execute(select(Vehicle).order_by(Vehicle.code))).scalars())
            by_campus: dict[object, list[Vehicle]] = {}
            for v in vs:
                by_campus.setdefault(v.campus_id, []).append(v)
            a, b = (group[0] for group in list(by_campus.values())[:2])
            tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
            s.add_all(
                [
                    _alert(a, "low_battery", now - timedelta(hours=3)),  # quá hạn
                    _alert(b, "offline", now - timedelta(minutes=10)),
                    DamageReport(
                        vehicle_id=b.id,
                        reporter_id=u.id,
                        category="tire",
                        severity="major",
                        status="new",
                        created_at=now - timedelta(hours=5),  # quá hạn nhận 4 giờ
                        updated_at=now - timedelta(hours=5),
                    ),
                    Trip(
                        renter_id=u.id,
                        vehicle_id=a.id,
                        tariff_id=tariff.id,
                        started_at=now - timedelta(hours=26),
                        ended_at=now - timedelta(hours=25),
                        fare=3_000,
                        violation_status="pending",
                    ),
                ]
            )
        async with sm() as s:
            items = await monitor.work_queue(s)
        async with client_for(sm) as c:
            strip = await c.get("/api/v1/staff/monitor-strip", headers=bearer(op))
            q = await c.get("/api/v1/staff/work-queue", headers=bearer(op))
        return items, strip.json(), q.json()

    items, strip, api_items = run_db(body)
    total = monitor.count_jobs(items)
    assert (total.alerts, total.damage, total.overdue) == (2, 1, 2)
    # Cờ vi phạm không phải việc: không vào số đếm, kể cả khi quá hạn.
    assert any(i.kind == "violation" and i.overdue for i in items)
    assert strip["overdue"] == total.overdue
    campuses = {i.campus for i in items}
    per = [monitor.count_jobs(items, c) for c in campuses]
    assert sum(p.alerts for p in per) == total.alerts
    assert sum(p.damage for p in per) == total.damage
    assert sum(p.overdue for p in per) == total.overdue
    # API trả đúng Cơ sở để web đếm theo tab cơ sở bằng cùng luật.
    assert {(i["id"], i["campus"]) for i in api_items} == {(i.id, i.campus) for i in items}
