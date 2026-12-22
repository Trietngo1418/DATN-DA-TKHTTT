"""Việc cần làm (FR-25, FR-26, FR-27): mỗi việc một lần bấm ghi trọn các sổ, hoàn tác được."""

import io
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY
from PIL import Image
from sqlalchemy import func, select, update

from app.core import clock
from app.core.enums import AlertKind, UserRole
from app.integrations import media
from app.integrations.media.local import LocalMediaStore
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Tariff
from app.modules.fleet import alerts
from app.modules.fleet.models import Alert, MaintenancePeriod, Vehicle
from app.modules.maintenance import damage
from app.modules.maintenance.models import DamageReport
from app.modules.support.models import Notification
from app.modules.trips import long_trips
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all

JOBS = "/api/v1/staff/jobs"


@pytest.fixture
def now_clock() -> Iterator[clock.FakeClock]:
    fc = clock.FakeClock(datetime.now(UTC).replace(microsecond=123456))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


@pytest.fixture
def store(tmp_path: Path) -> Iterator[Path]:
    media.set_media_store(LocalMediaStore(tmp_path))
    yield tmp_path
    media.set_media_store(None)


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (32, 32), (200, 40, 40)).save(out, format="PNG")
    return out.getvalue()


async def _setup(sm) -> tuple[dict, dict, dict]:
    """Seed sạch việc: mọi Xe khóa, đầy pin. Trả phiên Người thuê và hai nhân viên."""
    await seed_all(sm, KEY)
    async with sm() as s, s.begin():
        await s.execute(
            update(MaintenancePeriod)
            .where(MaintenancePeriod.ended_at.is_(None))
            .values(ended_at=clock.now())
        )
        await s.execute(
            update(Vehicle).values(
                status="available",
                battery_pct=90,
                last_seen_at=clock.now(),
                lock_state="locked",
                speed_kmh=0,
            )
        )
    renter = await make_user(sm, "sv@st.ueh.edu.vn")
    a = await make_user(sm, "vh-a@ueh.edu.vn", role=UserRole.OPERATOR)
    b = await make_user(sm, "vh-b@ueh.edu.vn", role=UserRole.OPERATOR)
    return bearer(renter), bearer(a), bearer(b)


async def _report(c, renter: dict, category: str) -> str:
    r = await c.post(
        "/api/v1/me/damage-reports",
        data={"vehicle_code": "N-05", "category": category, "description": "Kêu"},
        files=[("photos", ("a.png", _png(), "image/png"))],
        headers=renter,
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def _vid(sm, code: str = "N-05") -> uuid.UUID:
    async with sm() as s:
        return (await s.execute(select(Vehicle.id).where(Vehicle.code == code))).scalar_one()


async def _vstatus(sm) -> str:
    async with sm() as s:
        return (await s.execute(select(Vehicle.status).where(Vehicle.code == "N-05"))).scalar_one()


async def _reports(sm) -> list[tuple]:
    async with sm() as s:
        q = select(DamageReport).order_by(DamageReport.created_at, DamageReport.id)
        return [
            (r.status, r.severity, r.assignee_id is not None, r.closed_at is not None)
            for r in (await s.execute(q)).scalars()
        ]


async def _n(sm, model, *where) -> int:
    async with sm() as s:
        return (await s.execute(select(func.count()).select_from(model).where(*where))).scalar_one()


def _brief(rows: list[dict]) -> list[tuple]:
    return [(j["vehicle_code"], j["todo"], j["action"]) for j in rows]


@pytest.mark.req("FR-25", "FR-26")
def test_xe_hong_dua_di_sua_roi_sua_xong_moi_lan_mot_nut(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, hb = await _setup(sm)
        async with client_for(sm) as c:
            await _report(c, hr, "brake")
            now_clock.advance(timedelta(minutes=1))
            await _report(c, hr, "tire")
            v = await _vid(sm)
            url = f"/api/v1/staff/vehicles/{v}/repair"
            before = await _n(sm, MaintenancePeriod, MaintenancePeriod.vehicle_id == v)

            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", True, "send_repair")]
            assert [r["category"] for r in j["reports"]] == ["brake", "tire"]
            assert j["reports"][0]["reporter_name"].startswith("sv")

            # Một lần bấm: nhận cả hai phiếu, đang xử lý, xe ngừng cho thuê.
            r = await c.post(url, json={"action": "send"}, headers=ha)
            assert r.status_code == 200, r.text
            sent = r.json()["at"]
            assert await _reports(sm) == [("in_progress", None, True, False)] * 2
            assert await _vstatus(sm) == "maintenance"
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", False, "finish_repair")]
            assert j["assignee_name"] == "vh-a@ueh.edu.vn" and j["due_at"] is not None

            now_clock.advance(timedelta(seconds=4))
            # Bấm nhầm: mọi sổ về như cũ, không để lại khoảng bảo trì rỗng.
            r = await c.post(f"{url}/undo", json={"since": sent}, headers=hb)
            assert r.status_code == 409 and r.json()["error"]["code"] == "UNDO_EXPIRED"
            r = await c.post(f"{url}/undo", json={"since": sent}, headers=ha)
            assert r.status_code == 200, r.text
            assert await _reports(sm) == [("new", None, False, False)] * 2
            assert await _vstatus(sm) == "available"
            assert await _n(sm, MaintenancePeriod, MaintenancePeriod.vehicle_id == v) == before
            r = await c.post(f"{url}/undo", json={"since": sent}, headers=ha)
            assert r.status_code == 409

            now_clock.advance(timedelta(minutes=1))
            await c.post(url, json={"action": "send"}, headers=ha)
            now_clock.advance(timedelta(minutes=5))
            # Phiếu của người khác không đóng hộ khi chưa xác nhận.
            r = await c.post(url, json={"action": "finish"}, headers=hb)
            assert r.status_code == 409 and r.json()["error"]["code"] == "JOB_HELD"
            assert r.json()["error"]["details"]["names"] == ["vh-a@ueh.edu.vn"]
            assert await _reports(sm) == [("in_progress", None, True, False)] * 2
            # Xác nhận làm thay thì được; phiếu vẫn ghi người đã nhận.
            thay = {"action": "finish", "takeover": True}
            r = await c.post(url, json=thay, headers=hb)
            assert r.status_code == 200, r.text
            done = r.json()["at"]
            assert await _reports(sm) == [("resolved", "minor", True, True)] * 2
            assert await _vstatus(sm) == "available"
            assert (await c.get(JOBS, headers=ha)).json() == []
            assert await _n(sm, Notification, Notification.kind == "damage_resolved") == 2
            page = (await c.get(f"{JOBS}/done", headers=ha)).json()
            assert page["total"] == 2
            assert {(x["kind"], x["assignee_name"]) for x in page["items"]} == {
                ("damage", "vh-a@ueh.edu.vn")
            }

            now_clock.advance(timedelta(seconds=4))
            # Hoàn tác báo xong: phiếu mở lại, xe lại ở bảo trì, rút thông báo cho người báo.
            r = await c.post(f"{url}/undo", json={"since": done}, headers=hb)
            assert r.status_code == 200, r.text
            assert await _reports(sm) == [("in_progress", None, True, False)] * 2
            assert await _vstatus(sm) == "maintenance"
            assert await _n(sm, Notification, Notification.kind == "damage_resolved") == 0

            now_clock.advance(timedelta(seconds=4))
            # Hết hai phút thì không lùi được nữa.
            r = await c.post(url, json=thay, headers=hb)
            now_clock.advance(timedelta(minutes=2, seconds=1))
            r = await c.post(f"{url}/undo", json={"since": r.json()["at"]}, headers=hb)
            assert r.status_code == 409 and r.json()["error"]["code"] == "UNDO_EXPIRED"

    run_db(body)


@pytest.mark.req("FR-26")
def test_loi_nhe_da_nhan_thi_dang_lam_va_xe_van_cho_thue(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, _ = await _setup(sm)
        async with client_for(sm) as c:
            rid = await _report(c, hr, "chain_pedal")
            await c.patch(
                f"/api/v1/staff/damage-reports/{rid}",
                json={"claim": True, "severity": "minor", "status": "in_progress"},
                headers=ha,
            )
            assert await _vstatus(sm) == "available"
            rows = (await c.get(JOBS, headers=ha)).json()
            assert _brief(rows) == [("N-05", False, "finish_repair")]
            r = await c.post(
                f"/api/v1/staff/vehicles/{await _vid(sm)}/repair",
                json={"action": "finish"},
                headers=ha,
            )
            assert r.status_code == 200 and (await c.get(JOBS, headers=ha)).json() == []

    run_db(body)


@pytest.mark.req("FR-25")
def test_xe_vao_bao_tri_khong_phieu_van_nam_trong_viec_dang_lam(run_db, now_clock) -> None:
    async def body(sm):
        hr, ha, _ = await _setup(sm)
        async with client_for(sm) as c:
            v = await _vid(sm)
            await c.post(
                f"/api/v1/staff/vehicles/{v}/maintenance", json={"action": "enter"}, headers=ha
            )
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", False, "finish_repair")] and j["reports"] == []
            r = await c.post(
                f"/api/v1/staff/vehicles/{v}/repair", json={"action": "finish"}, headers=ha
            )
            assert r.status_code == 200 and await _vstatus(sm) == "available"
            # Người thuê không có quyền bước nào.
            r = await c.post(
                f"/api/v1/staff/vehicles/{v}/repair", json={"action": "send"}, headers=hr
            )
            assert r.status_code == 403

    run_db(body)


@pytest.mark.req("FR-27")
def test_pin_yeu_nhan_viec_hoan_tac_va_tu_dong_khi_sac_du(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, _ = await _setup(sm)
        v = await _vid(sm)

        async def scan(pct: int) -> None:
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.id == v).values(battery_pct=pct))
                await alerts.scan(s, check_offline=False)

        await scan(14)
        async with client_for(sm) as c:
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", True, "charge")] and j["battery_pct"] == 14
            path = f"/api/v1/staff/alerts/{j['alert_id']}"
            a = (await c.post(f"{path}/claim", headers=ha)).json()
            [k] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([k]) == [("N-05", False, "done")]
            r = await c.post(f"{path}/undo", json={"since": a["claimed_at"]}, headers=ha)
            assert r.status_code == 200, r.text
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [("N-05", True, "charge")]

            await c.post(f"{path}/claim", headers=ha)
            await scan(95)
            assert (await c.get(JOBS, headers=ha)).json() == []
            page = (await c.get(f"{JOBS}/done", params={"kind": "low_battery"}, headers=ha)).json()
            [d] = page["items"]
            assert (d["vehicle_code"], d["assignee_name"]) == ("N-05", "vh-a@ueh.edu.vn")
            assert (await c.get(f"{JOBS}/done", params={"kind": "damage"}, headers=ha)).json()[
                "total"
            ] == 0
            assert (
                await c.get(f"{JOBS}/done", params={"vehicle_id": str(uuid.uuid4())}, headers=ha)
            ).json()["total"] == 0

    run_db(body)


@pytest.mark.req("FR-27")
def test_canh_bao_phai_ra_xem_xe_thi_khong_tu_dong(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, _ = await _setup(sm)
        v = await _vid(sm)
        async with sm() as s, s.begin():
            await alerts.open_alert(
                s, v, AlertKind.MOVING_WITHOUT_TRIP, source="threshold", severity="high", detail={}
            )
            await alerts.clear(s, v, [AlertKind.MOVING_WITHOUT_TRIP])
        async with client_for(sm) as c:
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", True, "check")]
            path = f"/api/v1/staff/alerts/{j['alert_id']}"
            await c.post(f"{path}/claim", headers=ha)
            a = (await c.post(f"{path}/resolve", headers=ha)).json()
            assert (await c.get(JOBS, headers=ha)).json() == []
            r = await c.post(f"{path}/undo", json={"since": a["resolved_at"]}, headers=ha)
            assert r.status_code == 200, r.text
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [("N-05", False, "done")]

    run_db(body)


@pytest.mark.req("FR-27")
def test_nhac_nguoi_thue_quen_tra_xe(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, _ = await _setup(sm)
        v = await _vid(sm)
        renter = await make_user(sm, "quen@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            vt = (await s.execute(select(Vehicle.vehicle_type).where(Vehicle.id == v))).scalar_one()
            tariff = (
                await s.execute(select(Tariff.id).where(Tariff.vehicle_type == vt).limit(1))
            ).scalar_one()
            s.add(
                Trip(
                    renter_id=renter.id,
                    vehicle_id=v,
                    tariff_id=tariff,
                    started_at=clock.now() - timedelta(hours=15),
                    actual_m=40,
                )
            )
            await s.flush()
            await long_trips.scan(s)
        async with client_for(sm) as c:
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", True, "remind_return")]
            assert j["trip"]["actual_m"] == 40 and j["trip"]["renter_name"].startswith("quen")
            path = f"/api/v1/staff/alerts/{j['alert_id']}/remind-return"
            assert (await c.post(path, headers=ha)).status_code == 200
            assert (await c.post(path, headers=ha)).status_code == 200  # bấm lại không gửi thêm
            async with sm() as s:
                [n] = (await s.execute(select(Notification))).scalars().all()
            assert (n.recipient_id, n.kind, n.payload["reason"]) == (
                renter.id,
                "return_requested",
                "long_trip",
            )
            # Trả xe rồi thì không còn ai để nhắc, và việc tự xong.
            async with sm() as s, s.begin():
                await s.execute(update(Trip).values(ended_at=clock.now()))
            r = await c.post(path, headers=ha)
            assert r.status_code == 409 and r.json()["error"]["code"] == "ALERT_RESOLVED"
            async with sm() as s, s.begin():
                await long_trips.scan(s)
            assert (await c.get(JOBS, headers=ha)).json() == []
            assert await _n(sm, Alert, Alert.status == "resolved") == 1

    run_db(body)


@pytest.mark.req("FR-26")
def test_phieu_nang_chua_ai_nhan_van_la_viec_can_lam(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, _ = await _setup(sm)
        async with client_for(sm) as c:
            rid = await _report(c, hr, "brake")
            # AI xếp mức nặng: xe vào bảo trì ngay, chưa nhân viên nào nhận.
            async with sm() as s, s.begin():
                r = await s.get(DamageReport, uuid.UUID(rid))
                r.severity = "major"
                await damage.on_major(s, r, by=None)
            now_clock.advance(timedelta(minutes=1))
            assert await _vstatus(sm) == "maintenance"
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", True, "send_repair")]
            url = f"/api/v1/staff/vehicles/{await _vid(sm)}/repair"
            sent = (await c.post(url, json={"action": "send"}, headers=ha)).json()["at"]
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert _brief([j]) == [("N-05", False, "finish_repair")]
            # Hoàn tác chỉ trả phiếu, không mở xe đang hỏng nặng cho thuê.
            r = await c.post(f"{url}/undo", json={"since": sent}, headers=ha)
            assert r.status_code == 200, r.text
            assert await _vstatus(sm) == "maintenance"
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [("N-05", True, "send_repair")]

    run_db(body)


@pytest.mark.req("FR-25", "FR-26")
def test_sua_phieu_di_cung_buoc_va_phieu_moi_toi_thi_dung(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, hb = await _setup(sm)
        async with client_for(sm) as c:
            rid = await _report(c, hr, "tire")
            url = f"/api/v1/staff/vehicles/{await _vid(sm)}/repair"
            step = {
                "action": "send",
                "report_ids": [rid],
                "edit": {"report_id": rid, "severity": "major", "internal_note": "Đặt lốp"},
            }
            sent = (await c.post(url, json=step, headers=ha)).json()["at"]
            assert await _reports(sm) == [("in_progress", "major", True, False)]
            now_clock.advance(timedelta(seconds=4))
            r = await c.post(f"{url}/undo", json={"since": sent}, headers=ha)
            assert r.status_code == 200, r.text
            assert await _reports(sm) == [("new", None, False, False)]
            assert await _vstatus(sm) == "available"

            await c.post(url, json={"action": "send", "report_ids": [rid]}, headers=ha)
            # Người khác không sửa được nội dung phiếu đã có người nhận.
            r = await c.post(
                url,
                json={
                    "action": "finish",
                    "takeover": True,
                    "edit": {"report_id": rid, "category": "brake"},
                },
                headers=hb,
            )
            assert r.json()["error"]["code"] == "DAMAGE_REPORT_TAKEN"
            # Vừa có thêm báo hỏng mà người bấm chưa thấy: không đóng hộ.
            new = await _report(c, hr, "brake")
            r = await c.post(url, json={"action": "finish", "report_ids": [rid]}, headers=ha)
            assert r.status_code == 409 and r.json()["error"]["code"] == "JOB_CHANGED"
            assert await _vstatus(sm) == "maintenance"
            r = await c.post(url, json={"action": "finish", "report_ids": [new, rid]}, headers=ha)
            assert r.status_code == 200, r.text
            # Xe đã sửa xong, màn hình cũ của người khác không đưa nó đi sửa lại.
            r = await c.post(url, json={"action": "send", "report_ids": [rid]}, headers=hb)
            assert r.json()["error"]["code"] == "JOB_CHANGED"
            assert await _vstatus(sm) == "available"

    run_db(body)


@pytest.mark.req("FR-27")
def test_bam_nham_da_sac_xong_thi_hoan_tac_duoc(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, _ = await _setup(sm)
        v = await _vid(sm)

        async def scan(pct: int) -> None:
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.id == v).values(battery_pct=pct))
                await alerts.scan(s, check_offline=False)

        await scan(14)
        async with client_for(sm) as c:
            [j] = (await c.get(JOBS, headers=ha)).json()
            path = f"/api/v1/staff/alerts/{j['alert_id']}"
            await c.post(f"{path}/claim", headers=ha)
            a = (await c.post(f"{path}/resolve", headers=ha)).json()
            r = await c.post(f"{path}/undo", json={"since": a["resolved_at"]}, headers=ha)
            assert r.status_code == 200, r.text
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [("N-05", False, "done")]
            # Vừa tự đóng mà lại yếu ngay: vẫn là việc đó, vẫn người đó làm.
            await scan(25)
            assert (await c.get(JOBS, headers=ha)).json() == []
            await scan(19)
            [k] = (await c.get(JOBS, headers=ha)).json()
            assert (k["alert_id"], k["todo"]) == (j["alert_id"], False)
            # Xe đi sửa rồi được sạc luôn ở xưởng: việc sạc tự xong, xe vẫn đang sửa.
            await c.post(
                f"/api/v1/staff/vehicles/{v}/maintenance", json={"action": "enter"}, headers=ha
            )
            await scan(95)
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [
                ("N-05", False, "finish_repair")
            ]

    run_db(body)


@pytest.mark.req("FR-25", "FR-27")
def test_di_sac_khi_canh_bao_pin_yeu_da_bi_dong(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, hb = await _setup(sm)
        v = await _vid(sm)
        url = f"/api/v1/staff/vehicles/{v}/charge"
        async with client_for(sm) as c:
            assert (await c.post(url, headers=ha)).status_code == 409  # pin còn đủ
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.id == v).values(battery_pct=12))
            async with sm() as s, s.begin():
                await alerts.scan(s)
            [j] = (await c.get(JOBS, headers=ha)).json()
            for step in ("claim", "resolve"):
                r = await c.post(f"/api/v1/staff/alerts/{j['alert_id']}/{step}", headers=ha)
                assert r.status_code == 200, r.text
            assert (await c.get(JOBS, headers=ha)).json() == []

            # Pin vẫn yếu: bấm "Đi sạc" thì việc hiện lại, đang làm, hoàn tác được.
            r = await c.post(url, headers=ha)
            assert r.status_code == 200, r.text
            sent = r.json()
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert (j["alert_id"], j["todo"], j["action"]) == (sent["alert_id"], False, "done")
            assert (await c.post(url, headers=ha)).json() == sent  # bấm lặp không thêm việc
            assert (await c.post(url, headers=hb)).status_code == 409
            r = await c.post(
                f"/api/v1/staff/alerts/{sent['alert_id']}/undo",
                json={"since": sent["at"]},
                headers=ha,
            )
            assert r.status_code == 200, r.text
            assert _brief((await c.get(JOBS, headers=ha)).json()) == [("N-05", True, "charge")]
            # Sạc đủ thì tự xong, không sót dòng nào.
            async with sm() as s, s.begin():
                await s.execute(update(Vehicle).where(Vehicle.id == v).values(battery_pct=90))
            async with sm() as s, s.begin():
                await alerts.scan(s)
            assert (await c.get(JOBS, headers=ha)).json() == []

    run_db(body)


@pytest.mark.req("FR-25")
def test_dua_di_kiem_khac_voi_xe_da_dong_het_phieu(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, _ = await _setup(sm)
        v = await _vid(sm)
        async with client_for(sm) as c:
            enter = {"action": "enter"}
            url = f"/api/v1/staff/vehicles/{v}/maintenance"
            assert (await c.post(url, json=enter, headers=ha)).status_code == 200
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert (j["action"], j["reports"], j["checking"]) == ("finish_repair", [], True)
            # Có phiếu rồi đóng trong lần ngừng thuê này: không còn là "đang kiểm tra".
            rid = await _report(c, hr, "brake")
            async with sm() as s, s.begin():
                await s.execute(
                    update(DamageReport)
                    .where(DamageReport.id == uuid.UUID(rid))
                    .values(status="resolved", closed_at=clock.now())
                )
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert (j["reports"], j["checking"]) == ([], False)

    run_db(body)


@pytest.mark.req("FR-25")
def test_hoan_tac_dua_di_kiem_khong_de_lai_khoang_bao_tri(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, hb = await _setup(sm)
        v = await _vid(sm)
        url = f"/api/v1/staff/vehicles/{v}/repair"
        check = {"action": "send", "report_ids": []}

        async def count() -> int:
            async with sm() as s:
                q = select(MaintenancePeriod).where(MaintenancePeriod.vehicle_id == v)
                return len((await s.execute(q)).scalars().all())

        async with client_for(sm) as c:
            at = (await c.post(url, json=check, headers=ha)).json()["at"]
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert (j["action"], j["checking"]) == ("finish_repair", True)
            # Người khác bấm trùng: không mở thêm, và hoàn tác của họ không đụng khoảng này.
            other = (await c.post(url, json=check, headers=hb)).json()["at"]
            r = await c.post(f"{url}/undo", json={"since": other}, headers=hb)
            assert (r.status_code, await count()) == (409, 1)
            r = await c.post(f"{url}/undo", json={"since": at}, headers=ha)
            assert r.status_code == 200, r.text
            assert (await c.get(JOBS, headers=ha)).json() == []
            assert await count() == 0

            # Đang kiểm mà có báo hỏng nặng: hoàn tác không mở cho thuê lại.
            at = (await c.post(url, json=check, headers=ha)).json()["at"]
            rid = await _report(c, hr, "brake")
            async with sm() as s, s.begin():
                await s.execute(
                    update(DamageReport)
                    .where(DamageReport.id == uuid.UUID(rid))
                    .values(severity="major")
                )
            r = await c.post(f"{url}/undo", json={"since": at}, headers=ha)
            assert (r.status_code, r.json()["error"]["code"]) == (409, "MAINTENANCE_BLOCKED")

    run_db(body)


@pytest.mark.req("FR-25")
def test_phieu_kiem_ghi_ket_qua_va_nguoi_khac_phai_xac_nhan(run_db, now_clock) -> None:
    async def body(sm):
        _, ha, hb = await _setup(sm)
        v = await _vid(sm)
        url = f"/api/v1/staff/vehicles/{v}/repair"
        async with client_for(sm) as c:
            await c.post(url, json={"action": "send", "report_ids": []}, headers=ha)
            now_clock.advance(timedelta(minutes=10))
            done = {"action": "finish", "report_ids": [], "note": " Siết lại tay lái "}
            r = await c.post(url, json=done, headers=hb)
            assert (r.status_code, r.json()["error"]["code"]) == (409, "JOB_HELD")
            r = await c.post(url, json=done, headers=ha)
            assert r.status_code == 200, r.text
            assert await _vstatus(sm) == "available"
            page = (await c.get(f"{JOBS}/done?kind=inspection", headers=ha)).json()
            [i] = page["items"]
            assert (i["vehicle_code"], i["detail"]) == ("N-05", {"note": "Siết lại tay lái"})
            assert i["assignee_name"] == "vh-a@ueh.edu.vn"
            assert (await c.get(f"{JOBS}/done", headers=ha)).json()["total"] == 1
            # Hoàn tác: xe lại đang kiểm, kết quả vừa ghi bỏ theo.
            r = await c.post(f"{url}/undo", json={"since": r.json()["at"]}, headers=ha)
            assert r.status_code == 200, r.text
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert j["checking"] and (await c.get(f"{JOBS}/done", headers=ha)).json()["total"] == 0

    run_db(body)


@pytest.mark.req("FR-26")
def test_kiem_thay_hong_thi_thanh_phieu_cua_nguoi_kiem(run_db, now_clock, store) -> None:
    async def body(sm):
        hr, ha, hb = await _setup(sm)
        v = await _vid(sm)
        url = f"/api/v1/staff/vehicles/{v}"
        fault = {"category": "handlebar", "severity": "major", "note": "Lỏng cổ lái"}
        async with client_for(sm) as c:
            # Xe chưa đi kiểm thì không có gì để ghi; người thuê không có quyền.
            r = await c.post(f"{url}/check/fault", json=fault, headers=ha)
            assert (r.status_code, r.json()["error"]["code"]) == (409, "JOB_CHANGED")
            assert (await c.post(f"{url}/check/fault", json=fault, headers=hr)).status_code == 403

            await c.post(f"{url}/repair", json={"action": "send", "report_ids": []}, headers=ha)
            now_clock.advance(timedelta(minutes=10))
            r = await c.post(f"{url}/check/fault", json=fault, headers=ha)
            assert r.status_code == 200, r.text
            rid = r.json()["report_id"]
            [j] = (await c.get(JOBS, headers=ha)).json()
            assert (j["checking"], j["assignee_name"]) == (False, "vh-a@ueh.edu.vn")
            assert [(x["id"], x["severity"]) for x in j["reports"]] == [(rid, "major")]
            assert await _vstatus(sm) == "maintenance"
            now_clock.advance(timedelta(minutes=10))
            done = {"action": "finish", "report_ids": [rid]}
            assert (await c.post(f"{url}/repair", json=done, headers=hb)).status_code == 409
            r = await c.post(f"{url}/repair", json=done, headers=ha)
            assert r.status_code == 200, r.text
            # Hai mươi phút không bản tin nên xe hiện mất kết nối, nhưng đã hết bảo trì.
            assert await _vstatus(sm) == "offline"
            # Phiếu tự ghi tự đóng: không báo lại cho chính mình, và không thành hai việc đã xong.
            assert await _n(sm, Notification, Notification.kind == "damage_resolved") == 0
            page = (await c.get(f"{JOBS}/done", headers=ha)).json()
            assert [x["kind"] for x in page["items"]] == ["damage"]

    run_db(body)
