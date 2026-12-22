"""Cảnh báo tự động theo ngưỡng, nhận việc và đóng (story 5.5 gộp 5.6; FR-27, FR-30, AD-10).

Luật kiểm ngay khi nhận bản tin đi qua đúng bộ xử lý của cầu nối MQTT; luật theo chu kỳ gọi
`alerts.scan` như job `alerts.scan`. Đồng hồ giả để vượt mốc mất kết nối.
"""

import uuid
from datetime import timedelta

import pytest
from authutil import bearer, make_user
from fleetutil import KEY, api_client, collect_events, telemetry, vehicle
from geoalchemy2 import WKTElement
from sqlalchemy import func, select, update

from app.core import clock
from app.core import events as bus
from app.core.config import get_settings
from app.core.enums import (
    AlertKind,
    AlertSeverity,
    AlertSource,
    CommandKind,
    CommandPurpose,
    CommandStatus,
    UserRole,
)
from app.jobs.registry import interval_jobs
from app.modules.catalog.models import Tariff
from app.modules.fleet import alerts, device
from app.modules.fleet.models import Alert, MaintenancePeriod, Vehicle, VehicleCommand
from app.modules.fleet.mqtt import telemetry_handler
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

# Trên đường nối Cơ sở B và N: ngoài khuôn viên, trong hành lang tuyến của xe đạp, xe đạp điện.
ROAD = (106.655943, 10.744218)
# Trong khuôn viên Cơ sở N.
CAMPUS_N = (106.6405, 10.7060)


async def _setup(sm) -> None:
    """Seed, pin đầy, mọi Xe vừa gửi bản tin: chưa Xe nào chạm ngưỡng."""
    await seed_all(sm, KEY)
    async with sm() as s, s.begin():
        await s.execute(update(Vehicle).values(battery_pct=90, last_seen_at=clock.now()))


async def _alerts(sm, code: str | None = None) -> list[Alert]:
    async with sm() as s:
        q = select(Alert).order_by(Alert.opened_at)
        if code is not None:
            q = q.join(Vehicle, Vehicle.id == Alert.vehicle_id).where(Vehicle.code == code)
        return list((await s.execute(q)).scalars().all())


async def _scan(sm, *, check_offline: bool = True) -> alerts.ScanResult:
    async with sm() as s, s.begin():
        return await alerts.scan(s, check_offline=check_offline)


async def _send(sm, code: str, *, lon: float, lat: float, speed: float = 0.0) -> None:
    v = await vehicle(sm, code)
    await telemetry_handler(sm)(
        device.telemetry_topic(v.device_code),
        telemetry(clock.now(), lon=lon, lat=lat, speed=speed),
    )


def _names(got) -> list[str]:
    return [n for n, _ in got if n.startswith("fleet.alert_")]


# --- Khóa gộp, mất kết nối -------------------------------------------------------------------


def test_mat_ket_noi_qua_nhieu_chu_ky_chi_mot_canh_bao(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n05 = await vehicle(sm, "N-05")
        fake_clock.advance(timedelta(minutes=15, seconds=1))
        with collect_events() as got:
            for _ in range(3):
                await _scan(sm)
                fake_clock.advance(timedelta(minutes=1))
        rows = await _alerts(sm, "N-05")
        assert len(rows) == 1
        a = rows[0]
        assert (a.kind, a.source, a.status) == ("offline", "threshold", "new")
        assert a.severity == "medium" and a.dedupe_key == f"{n05.id}:offline"
        # Lần sau chỉ cập nhật last_seen_at.
        assert a.last_seen_at - a.opened_at == timedelta(minutes=2)
        opened = [p for n, p in got if n == "fleet.alert_opened" and p["code"] == "N-05"]
        assert len(opened) == 1
        assert opened[0]["kind"] == "offline" and opened[0]["status"] == "new"
        # Mọi Xe đều im lặng quá 15 phút: mỗi Xe không bảo trì một Cảnh báo, không Xe nào hai.
        everyone = await _alerts(sm)
        async with sm() as s:
            busy = select(MaintenancePeriod.vehicle_id).where(MaintenancePeriod.ended_at.is_(None))
            working = (
                await s.execute(select(func.count()).where(Vehicle.id.not_in(busy)))
            ).scalar_one()
        assert len(everyone) == len({a.vehicle_id for a in everyone}) == working == 49

        # Xe gửi lại bản tin: điều kiện hết, Cảnh báo mất kết nối tự đóng và báo nhân viên.
        with collect_events() as got:
            await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1])
            await _scan(sm)
        a = (await _alerts(sm, "N-05"))[0]
        assert a.status == "resolved" and a.cleared_at == a.resolved_at == clock.now()
        assert a.assignee_id is None
        changed = [p for n, p in got if n == "fleet.alert_changed" and p["code"] == "N-05"]
        assert [p["cleared"] for p in changed] == [True]

    run_db(body)


def test_xe_dang_chay_mat_ket_noi_sau_mot_phut_xe_do_sau_muoi_lam_phut(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n07, n08 = await vehicle(sm, "N-07"), await vehicle(sm, "N-08")
        # N-07 đang có Chuyến (lệnh mở chuyến đang chờ cũng tính là đang chạy, AD-7).
        async with sm() as s, s.begin():
            s.add(
                VehicleCommand(
                    vehicle_id=n07.id,
                    kind=CommandKind.UNLOCK.value,
                    purpose=CommandPurpose.TRIP_START.value,
                    status=CommandStatus.PENDING.value,
                    sent_at=clock.now(),
                    deadline_at=clock.now() + timedelta(days=1),
                )
            )
        fake_clock.advance(timedelta(seconds=60))
        assert (await _scan(sm)).opened == 0
        fake_clock.advance(timedelta(seconds=1))
        await _scan(sm)
        rows = await _alerts(sm)
        assert [(a.vehicle_id, a.kind, a.severity) for a in rows] == [(n07.id, "offline", "high")]
        assert rows[0].detail["in_trip"] is True
        # Xe đang đỗ: quá 15 phút mới tính mất kết nối (đang ở 14 phút 1 giây).
        fake_clock.advance(timedelta(minutes=13))
        await _scan(sm)
        assert await _alerts(sm, "N-08") == []
        fake_clock.advance(timedelta(minutes=1))
        await _scan(sm)
        assert [a.kind for a in await _alerts(sm, "N-08")] == ["offline"]
        assert n08.id in {a.vehicle_id for a in await _alerts(sm)}

    run_db(body)


def test_mat_broker_khong_ket_luan_mat_ket_noi(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        fake_clock.advance(timedelta(hours=1))
        assert (await _scan(sm, check_offline=False)).opened == 0
        assert await _alerts(sm) == []

    run_db(body)


# --- Pin yếu ---------------------------------------------------------------------------------


def test_pin_yeu_duoi_hai_muoi_phan_tram_chi_xe_dien(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        async with sm() as s, s.begin():
            await s.execute(
                update(Vehicle)
                .where(Vehicle.code.in_(["N-05", "N-07", "N-08"]))
                .values(battery_pct=get_settings().low_battery_pct - 1)
            )
            await s.execute(update(Vehicle).where(Vehicle.code == "N-06").values(battery_pct=20))
        result = await _scan(sm)
        rows = await _alerts(sm)
        codes = {(await _code(sm, a.vehicle_id)): a for a in rows}
        # N-08 là xe đạp thường: không có pin.
        assert set(codes) == {"N-05", "N-07"} and result.opened == 2
        a = codes["N-05"]
        assert (a.kind, a.severity, a.detail) == ("low_battery", "low", {"battery_pct": 19})

    run_db(body)


async def _code(sm, vehicle_id: uuid.UUID) -> str:
    async with sm() as s:
        return (await s.execute(select(Vehicle.code).where(Vehicle.id == vehicle_id))).scalar_one()


# --- Kiểm khi nhận bản tin -------------------------------------------------------------------


def test_di_chuyen_khi_khong_co_chuyen_sinh_ngay_khi_nhan_ban_tin(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        with collect_events() as got:
            await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=6.0)
        rows = await _alerts(sm, "N-05")
        assert [(a.kind, a.severity, a.status) for a in rows] == [
            ("moving_without_trip", "high", "new")
        ]
        assert rows[0].detail["speed_kmh"] == 6.0 and rows[0].detail["lock"] == "locked"
        assert _names(got) == ["fleet.alert_opened"]

        # Bản tin chuyển động tiếp theo chỉ cập nhật last_seen_at.
        fake_clock.advance(timedelta(seconds=10))
        with collect_events() as got:
            await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=5.0)
        rows = await _alerts(sm, "N-05")
        assert len(rows) == 1 and rows[0].last_seen_at == clock.now()
        assert _names(got) == []

        # Xe đứng lại: điều kiện hết, Cảnh báo vẫn chờ nhân viên.
        fake_clock.advance(timedelta(seconds=10))
        await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1])
        rows = await _alerts(sm, "N-05")
        assert rows[0].status == "new" and rows[0].cleared_at == clock.now()

        # Chạy lại trong khi Cảnh báo còn mở: bỏ cờ hết điều kiện, vẫn một dòng.
        fake_clock.advance(timedelta(seconds=10))
        await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=4.0)
        rows = await _alerts(sm, "N-05")
        assert len(rows) == 1 and rows[0].cleared_at is None

    run_db(body)


def test_xe_co_lenh_mo_chuyen_dang_cho_chay_khong_sinh_canh_bao(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n05 = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            s.add(
                VehicleCommand(
                    vehicle_id=n05.id,
                    kind=CommandKind.UNLOCK.value,
                    purpose=CommandPurpose.TRIP_START.value,
                    status=CommandStatus.PENDING.value,
                    sent_at=clock.now(),
                    deadline_at=clock.now() + timedelta(seconds=30),
                )
            )
        await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=12.0)
        assert await _alerts(sm) == []

    run_db(body)


def test_scooter_ra_ngoai_khuon_vien_co_canh_bao_xe_dap_sang_co_so_khac_thi_khong(
    run_db, fake_clock
) -> None:
    async def body(sm):
        await _setup(sm)
        # N-05 scooter điện, N-07 xe đạp điện, N-08 xe đạp: cùng ra đường nối B–N.
        for code in ("N-05", "N-07", "N-08"):
            await _send(sm, code, lon=ROAD[0], lat=ROAD[1])
        rows = await _alerts(sm)
        assert [(await _code(sm, a.vehicle_id), a.kind) for a in rows] == [("N-05", "out_of_zone")]
        assert rows[0].severity == "medium"
        assert rows[0].detail == {"lon": ROAD[0], "lat": ROAD[1]}
        # Xe đạp tới Cơ sở B: vẫn trong Vùng hoạt động của xe đạp.
        b = (106.667963, 10.760939)
        await _send(sm, "N-08", lon=b[0], lat=b[1])
        assert len(await _alerts(sm)) == 1
        # Scooter về lại khuôn viên: hết điều kiện là hết chuyện, Cảnh báo tự đóng.
        await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1])
        [a] = await _alerts(sm)
        assert a.cleared_at == clock.now() and a.status == "resolved"

    run_db(body)


def test_xe_dap_theo_dung_tuyen_goi_y_thi_khong_ra_khoi_vung(run_db, fake_clock) -> None:
    """Tuyến gợi ý của Chuyến lệch hành lang vẽ sẵn: đi theo thì không báo, bỏ tuyến thì báo."""
    route = [(106.6700, 10.7700), (106.6720, 10.7700)]
    on, off = (106.6710, 10.7702), (106.6710, 10.7730)

    async def body(sm):
        await _setup(sm)
        renter = await make_user(sm, "route@st.ueh.edu.vn")
        line = "LINESTRING(" + ", ".join(f"{x} {y}" for x, y in route) + ")"
        async with sm() as s, s.begin():
            for code in ("N-08", "N-05"):
                v = (await s.execute(select(Vehicle).where(Vehicle.code == code))).scalar_one()
                owner = renter if code == "N-08" else await make_user(sm, "route2@st.ueh.edu.vn")
                tariff = (
                    await s.execute(
                        select(Tariff.id).where(Tariff.vehicle_type == v.vehicle_type).limit(1)
                    )
                ).scalar_one()
                s.add(
                    Trip(
                        renter_id=owner.id,
                        vehicle_id=v.id,
                        tariff_id=tariff,
                        started_at=clock.now(),
                        suggested_route=WKTElement(line, srid=4326),
                    )
                )
        await _send(sm, "N-08", lon=on[0], lat=on[1])
        assert await _alerts(sm) == []
        # Chưa có Chuyến, hay là scooter điện (chỉ chạy trong khuôn viên) thì vẫn báo.
        await _send(sm, "N-07", lon=on[0], lat=on[1])
        await _send(sm, "N-05", lon=on[0], lat=on[1])
        assert {await _code(sm, a.vehicle_id) for a in await _alerts(sm)} == {"N-07", "N-05"}
        await _send(sm, "N-08", lon=off[0], lat=off[1])
        assert [a.kind for a in await _alerts(sm, "N-08")] == ["out_of_zone"]

    run_db(body)


def test_xe_dang_bao_tri_khong_sinh_canh_bao_nguong(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n05 = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            s.add(MaintenancePeriod(vehicle_id=n05.id, started_at=clock.now()))
            await s.execute(update(Vehicle).where(Vehicle.id == n05.id).values(battery_pct=5))
        await _send(sm, "N-05", lon=ROAD[0], lat=ROAD[1], speed=9.0)
        fake_clock.advance(timedelta(hours=1))
        await _scan(sm)
        assert await _alerts(sm, "N-05") == []

    run_db(body)


# --- Mở lại sau khi đóng, nguồn học máy ------------------------------------------------------


def test_dong_roi_cung_su_co_khong_mo_lai_het_roi_tai_dien_thi_mo_moi(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        op = await make_user(sm, "vh1@ueh.edu.vn", role=UserRole.OPERATOR)
        n05 = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            await s.execute(update(Vehicle).where(Vehicle.id == n05.id).values(battery_pct=10))
        await _scan(sm)
        (a,) = await _alerts(sm)
        async with sm() as s, s.begin():
            await alerts.claim(s, a.id, op.id)
            await alerts.resolve(s, a.id, op.id)
        # Pin vẫn yếu: cùng một sự cố, không mở lại mỗi phút.
        fake_clock.advance(timedelta(minutes=1))
        await _scan(sm)
        assert len(await _alerts(sm)) == 1
        # Sạc đầy (điều kiện hết) rồi lại yếu: sự cố mới, Cảnh báo mới.
        async with sm() as s, s.begin():
            await s.execute(update(Vehicle).where(Vehicle.id == n05.id).values(battery_pct=80))
        await _scan(sm)
        async with sm() as s, s.begin():
            await s.execute(update(Vehicle).where(Vehicle.id == n05.id).values(battery_pct=12))
        fake_clock.advance(timedelta(minutes=1))
        await _scan(sm)
        rows = await _alerts(sm)
        assert [r.status for r in rows] == ["resolved", "new"]
        assert rows[1].detail == {"battery_pct": 12}

    run_db(body)


def test_hoc_may_goi_open_alert_gop_khoa_va_nang_muc(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n05 = await vehicle(sm, "N-05")
        op = await make_user(sm, "vh2@ueh.edu.vn", role=UserRole.OPERATOR)
        async with sm() as s, s.begin():
            first = await alerts.open_alert(
                s,
                n05.id,
                AlertKind.ODD_ROUTE,
                source=AlertSource.ML,
                severity=AlertSeverity.LOW,
                detail={"score": -0.12},
            )
        with collect_events() as got:
            async with sm() as s, s.begin():
                again = await alerts.open_alert(
                    s, n05.id, "odd_route", source="ml", severity="high", detail={"score": -0.4}
                )
        assert first is not None and again is not None and again.id == first.id
        (a,) = await _alerts(sm)
        assert (a.source, a.severity, a.detail) == ("ml", "high", {"score": -0.4})
        # Nâng mức là một lần đổi: báo nhân viên.
        assert _names(got) == ["fleet.alert_changed"]
        async with sm() as s, s.begin():
            await alerts.claim(s, a.id, op.id)
            await alerts.resolve(s, a.id, op.id)
        # Học máy không có "điều kiện hết": phát hiện mới sau khi đóng là Cảnh báo mới.
        async with sm() as s, s.begin():
            await alerts.open_alert(s, n05.id, "odd_route", source="ml", severity="medium")
        assert [r.status for r in await _alerts(sm)] == ["resolved", "new"]

    run_db(body)


def test_khoa_gop_duy_nhat_o_csdl(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        n05 = await vehicle(sm, "N-05")

        def row() -> Alert:
            return Alert(
                vehicle_id=n05.id,
                kind="offline",
                source="threshold",
                severity="medium",
                dedupe_key=f"{n05.id}:offline",
                status="new",
                opened_at=clock.now(),
                last_seen_at=clock.now(),
            )

        async with sm() as s, s.begin():
            s.add(row())
        with pytest.raises(Exception, match="uq_alert_open_key"):
            async with sm() as s, s.begin():
                s.add(row())
        # Đang xử lý mà thiếu người nhận việc: CHECK chặn.
        with pytest.raises(Exception, match="ck_alert_status_fields"):
            async with sm() as s, s.begin():
                await s.execute(update(Alert).values(status="in_progress"))

    run_db(body)


# --- Sự kiện SSE và job ----------------------------------------------------------------------


def test_su_kien_canh_bao_di_toi_nhan_vien(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        seen: list[bus.Event] = []
        off = bus.subscribe("fleet.*", seen.append)
        try:
            await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=7.0)
        finally:
            off()
        mine = [(e.name, e.staff, e.renter_id) for e in seen if e.name.startswith("fleet.alert_")]
        assert mine == [("fleet.alert_opened", True, None)]

    run_db(body)


def test_job_alerts_scan_moi_phut_va_buoc_loi_khong_chan_buoc_khac(run_db, fake_clock) -> None:
    spec = {j.id: j for j in interval_jobs(get_settings())}["alerts.scan"]
    assert spec.trigger.interval == timedelta(seconds=60)

    async def body(sm):
        await _setup(sm)
        ran: list[str] = []

        async def broken(s) -> None:
            raise RuntimeError("model missing")

        async def ml_step(s) -> None:
            ran.append("ml")
            n05 = (await s.execute(select(Vehicle.id).where(Vehicle.code == "N-05"))).scalar_one()
            await alerts.open_alert(s, n05, "fall", source="ml", severity="high")

        alerts.register_scan_step(broken)
        alerts.register_scan_step(ml_step)
        try:
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.code == "N-06").values(battery_pct=3))
            await alerts.run_scan(sm, check_offline=True)
        finally:
            alerts._scan_steps.remove(broken)
            alerts._scan_steps.remove(ml_step)
        assert ran == ["ml"]
        assert sorted(a.kind for a in await _alerts(sm)) == ["fall", "low_battery"]

    run_db(body)


# --- API nhân viên ---------------------------------------------------------------------------


def test_nhan_viec_roi_dong_va_nguoi_khac_khong_nhan_lai_duoc(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        op2 = await make_user(sm, "vh-b@ueh.edu.vn", role=UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        await _send(sm, "N-05", lon=CAMPUS_N[0], lat=CAMPUS_N[1], speed=6.0)
        await _send(sm, "N-04", lon=ROAD[0], lat=ROAD[1])
        n05 = await vehicle(sm, "N-05")
        async with api_client(sm) as c:
            r = await c.get("/api/v1/staff/alerts")
            assert r.status_code == 200
            page = r.json()
            assert page["total"] == 2 and page["page"] == 1
            kinds = {i["vehicle_code"]: i["kind"] for i in page["items"]}
            assert kinds == {"N-05": "moving_without_trip", "N-04": "out_of_zone"}

            r = await c.get(
                "/api/v1/staff/alerts", params={"kind": "out_of_zone", "status": ["new"]}
            )
            assert [i["vehicle_code"] for i in r.json()["items"]] == ["N-04"]
            r = await c.get("/api/v1/staff/alerts", params={"vehicle_id": str(n05.id)})
            (item,) = r.json()["items"]
            alert_id = item["id"]
            assert item["status"] == "new" and item["assignee_id"] is None

            # Chưa nhận việc thì chưa đóng được.
            r = await c.post(f"/api/v1/staff/alerts/{alert_id}/resolve")
            assert r.status_code == 409 and r.json()["error"]["code"] == "ALERT_NOT_CLAIMED"

            fake_clock.advance(timedelta(minutes=2))
            r = await c.post(f"/api/v1/staff/alerts/{alert_id}/claim")
            assert r.status_code == 200
            claimed = r.json()
            assert claimed["status"] == "in_progress"
            assert claimed["assignee_name"].startswith("vh-")
            me = claimed["assignee_id"]
            # Bấm lại: không đổi gì.
            r = await c.post(f"/api/v1/staff/alerts/{alert_id}/claim")
            assert r.status_code == 200 and r.json()["claimed_at"] == claimed["claimed_at"]

            # Người khác không nhận lại, không đóng được.
            other = bearer(op2)
            for action in ("claim", "resolve"):
                r = await c.post(f"/api/v1/staff/alerts/{alert_id}/{action}", headers=other)
                assert r.status_code == 409
                assert r.json()["error"]["code"] == "ALERT_TAKEN"
                assert r.json()["error"]["details"]["assignee_id"] == me

            fake_clock.advance(timedelta(minutes=3))
            with collect_events() as got:
                r = await c.post(f"/api/v1/staff/alerts/{alert_id}/resolve")
            assert r.status_code == 200
            done = r.json()
            assert done["status"] == "resolved" and done["assignee_id"] == me
            # Đúng thời điểm từng lần đổi.
            t0 = clock.now() - timedelta(minutes=5)
            assert _ts(done["opened_at"]) == t0
            assert _ts(done["claimed_at"]) == t0 + timedelta(minutes=2)
            assert _ts(done["resolved_at"]) == clock.now()
            assert [(n, p["status"]) for n, p in got] == [("fleet.alert_changed", "resolved")]

            r = await c.post(f"/api/v1/staff/alerts/{alert_id}/claim", headers=other)
            assert r.json()["error"]["code"] == "ALERT_RESOLVED"
            r = await c.get("/api/v1/staff/alerts", params={"status": "resolved"})
            assert [i["id"] for i in r.json()["items"]] == [alert_id]

            r = await c.post(f"/api/v1/staff/alerts/{uuid.uuid4()}/claim")
            assert r.status_code == 404 and r.json()["error"]["code"] == "ALERT_NOT_FOUND"
            # Người thuê không xem, không nhận việc được.
            r = await c.get("/api/v1/staff/alerts", headers=bearer(renter))
            assert r.status_code == 403
            r = await c.post(f"/api/v1/staff/alerts/{alert_id}/claim", headers=bearer(renter))
            assert r.status_code == 403

    run_db(body)


def test_phan_trang_moi_nhat_truoc(run_db, fake_clock) -> None:
    async def body(sm):
        await _setup(sm)
        ids = []
        for code in ("N-01", "N-02", "N-03"):
            v = await vehicle(sm, code)
            async with sm() as s, s.begin():
                a = await alerts.open_alert(s, v.id, "odd_route", source="ml", severity="low")
                ids.append(str(a.id))
            fake_clock.advance(timedelta(seconds=5))
        async with api_client(sm) as c:
            r = await c.get("/api/v1/staff/alerts", params={"page": 2, "page_size": 2})
        page = r.json()
        assert page["total"] == 3 and [i["id"] for i in page["items"]] == [ids[0]]
        async with sm() as s:
            assert (await s.execute(select(func.count()).select_from(Alert))).scalar_one() == 3

    run_db(body)


def _ts(s: str):
    from datetime import datetime

    return datetime.fromisoformat(s.replace("Z", "+00:00"))
