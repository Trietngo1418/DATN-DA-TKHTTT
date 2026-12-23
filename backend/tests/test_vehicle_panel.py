"""Panel xe và nút vào, ra bảo trì (story 5.3 gộp 5.4; FR-24, FR-25, UC27–UC29, AD-7).

Bản tin, lệnh và ack đi qua đúng handler của cầu nối MQTT (`RecordingPublisher` thay broker).
"""

import io
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY, ack, telemetry
from PIL import Image
from sqlalchemy import func, select

from app.core import clock
from app.core.enums import UserRole, VehicleStatus, WalletTxnKind
from app.integrations import media
from app.integrations import mqtt as mqtt_port
from app.integrations.media.local import LocalMediaStore
from app.modules.accounts.models import UserAccount
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet import device
from app.modules.fleet.models import MaintenancePeriod, Vehicle, VehicleCommand
from app.modules.fleet.mqtt import ack_handler, telemetry_handler
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all


@pytest.fixture
def now_clock() -> Iterator[clock.FakeClock]:
    fc = clock.FakeClock(datetime.now(UTC).replace(microsecond=0))
    clock.set_clock(fc)
    catalog_settings.clear_cache()
    yield fc
    clock.reset_clock()
    catalog_settings.clear_cache()


@pytest.fixture
def rec() -> Iterator[mqtt_port.RecordingPublisher]:
    r = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(r)
    yield r
    mqtt_port.set_publisher(None)


@pytest.fixture
def store(tmp_path: Path) -> Iterator[Path]:
    media.set_media_store(LocalMediaStore(tmp_path))
    yield tmp_path
    media.set_media_store(None)


async def _v(sm, code: str) -> Vehicle:
    async with sm() as s:
        return (await s.execute(select(Vehicle).where(Vehicle.code == code))).scalar_one()


async def _periods(sm, vehicle_id: uuid.UUID) -> int:
    async with sm() as s:
        q = select(func.count()).where(MaintenancePeriod.vehicle_id == vehicle_id)
        return (await s.execute(q)).scalar_one()


async def _ping(sm, v: Vehicle, **kw) -> None:
    await telemetry_handler(sm)(device.telemetry_topic(v.device_code), telemetry(clock.now(), **kw))


def _png() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (32, 32), (200, 40, 40)).save(out, format="PNG")
    return out.getvalue()


def _map_codes(r) -> set[str]:
    return {x["code"] for x in r.json()["vehicles"]}


@pytest.mark.req("FR-24", "FR-23")
def test_panel_xe_co_trang_thai_ban_tin_lenh_cho_canh_bao(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        hu = bearer(await make_user(sm, "sv@st.ueh.edu.vn"))
        v = await _v(sm, "N-05")
        url = f"/api/v1/staff/vehicles/{v.id}"
        async with client_for(sm) as c:
            await _ping(sm, v, battery=64)
            p = (await c.get(url, headers=ho)).json()
            assert (p["code"], p["status"], p["battery_pct"]) == ("N-05", "available", 64)
            assert p["lock_state"] == "locked" and p["speed_kmh"] == 0.0
            assert p["lon"] == pytest.approx(106.6405) and p["lat"] == pytest.approx(10.7060)
            assert p["last_seen_at"] is not None and p["station_name"]
            assert p["trip"] is None and p["pending_command"] is None
            assert p["lock_needs_confirm"] is False
            assert p["maintenance"] == {
                "active": False,
                "since": None,
                "note": None,
                "started_by_name": None,
                "action": "enter",
                "blocked_reasons": [],
            }
            assert p["alerts"] == [] and p["damage_reports"] == []

            # Xe chạy khi không có Chuyến: cần hỏi lại trước khi khóa, Cảnh báo hiện trong panel.
            now_clock.advance(timedelta(seconds=10))
            await _ping(sm, v, speed=11.0, lock="unlocked")
            r = await c.post(f"{url}/commands", json={"kind": "lock"}, headers=ho)
            assert r.status_code == 202
            p = (await c.get(url, headers=ho)).json()
            assert p["lock_needs_confirm"] is True and p["speed_kmh"] == 11.0
            assert [a["kind"] for a in p["alerts"]] == ["moving_without_trip"]
            assert p["pending_command"]["id"] == r.json()["id"]
            assert p["pending_command"]["kind"] == "lock"

            assert (await c.get(url, headers=hu)).status_code == 403
            r = await c.get(f"/api/v1/staff/vehicles/{uuid.uuid4()}", headers=ho)
            assert r.status_code == 404 and r.json()["error"]["code"] == "VEHICLE_NOT_FOUND"

    run_db(body)


@pytest.mark.req("FR-25", "FR-07")
def test_vao_ra_bao_tri_xe_bien_khoi_ban_do_roi_hien_lai(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ho = bearer(await make_user(sm, "vh-a@ueh.edu.vn", role=UserRole.OPERATOR))
        hu = bearer(await make_user(sm, "sv@st.ueh.edu.vn"))
        v = await _v(sm, "N-05")
        url = f"/api/v1/staff/vehicles/{v.id}/maintenance"
        async with client_for(sm) as c:
            assert "N-05" in _map_codes(await c.get("/api/v1/public/map"))
            r = await c.post(url, json={"action": "enter", "note": "Kiểm phanh"}, headers=hu)
            assert r.status_code == 403

            r = await c.post(url, json={"action": "enter", "note": "Kiểm phanh"}, headers=ho)
            assert r.status_code == 200, r.text
            p = r.json()
            assert p["status"] == "maintenance"
            m = p["maintenance"]
            assert m["active"] is True and m["note"] == "Kiểm phanh"
            assert m["started_by_name"] == "vh-a@ueh.edu.vn"
            assert (m["action"], m["blocked_reasons"]) == ("exit", [])
            assert "N-05" not in _map_codes(await c.get("/api/v1/public/map"))
            # Bấm lại "Vào" (giao diện cũ): không thêm khoảng bảo trì.
            r = await c.post(url, json={"action": "enter"}, headers=ho)
            assert r.status_code == 200 and await _periods(sm, v.id) == 1

            # Pin tụt khi đang bảo trì: ra bảo trì thì về trạng thái suy ra (pin yếu).
            await _ping(sm, v, battery=15)
            assert (await _v(sm, "N-05")).status == VehicleStatus.MAINTENANCE
            p = (await c.post(url, json={"action": "exit"}, headers=ho)).json()
            assert p["status"] == "low_battery" and p["maintenance"]["active"] is False
            now_clock.advance(timedelta(seconds=5))
            await _ping(sm, v, battery=90)
            assert "N-05" in _map_codes(await c.get("/api/v1/public/map"))
            r = await c.post(url, json={"action": "exit"}, headers=ho)
            assert r.status_code == 200 and r.json()["status"] == "available"
            async with sm() as s:
                p_row = (
                    await s.execute(
                        select(MaintenancePeriod).where(MaintenancePeriod.vehicle_id == v.id)
                    )
                ).scalar_one()
                assert p_row.ended_at is not None and p_row.ended_by is not None
            r = await c.post(url, json={"action": "pause"}, headers=ho)
            assert r.status_code == 422
            r = await c.post(
                f"/api/v1/staff/vehicles/{uuid.uuid4()}/maintenance",
                json={"action": "enter"},
                headers=ho,
            )
            assert r.status_code == 404

    run_db(body)


@pytest.mark.req("FR-25", "FR-24")
def test_vao_bao_tri_bi_chan_khi_xe_co_chuyen_hoac_lenh_mo_chuyen_dang_cho(
    run_db, now_clock, rec
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        async with sm() as s, s.begin():
            (await s.get(UserAccount, u.id)).full_name = "Lê Văn An"
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        v = await _v(sm, "N-05")
        async with sm() as s, s.begin():
            await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, 50_000, f"vnp:{uuid.uuid4()}")
            st = next(x for x in await catalog_repo.list_stations(s) if x.id == v.station_id)
        url = f"/api/v1/staff/vehicles/{v.id}"
        async with client_for(sm) as c:
            r = await c.post(
                "/api/v1/me/unlocks",
                json={"vehicle_code": "N-05", "destination_station_id": str(st.id)},
                headers=hu,
            )
            assert r.status_code == 202, r.text
            # Lệnh mở chuyến đang chờ: Xe đã giữ cho Người thuê.
            r = await c.post(f"{url}/maintenance", json={"action": "enter"}, headers=ho)
            assert r.status_code == 409
            err = r.json()["error"]
            assert err["code"] == "MAINTENANCE_BLOCKED"
            assert err["details"]["reasons"] == ["VEHICLE_IN_TRIP"]

            async with sm() as s:
                cmd = (
                    (
                        await s.execute(
                            select(VehicleCommand).order_by(VehicleCommand.sent_at.desc())
                        )
                    )
                    .scalars()
                    .first()
                )
            await ack_handler(sm)(
                device.ack_topic(v.device_code), ack(str(cmd.id), clock.now(), lock="unlocked")
            )
            now_clock.advance(timedelta(seconds=30))
            await _ping(sm, v, lon=st.lon, lat=st.lat, lock="unlocked", speed=9.0)
            p = (await c.get(url, headers=ho)).json()
            assert p["status"] == "in_trip" and p["lock_needs_confirm"] is True
            assert p["trip"]["renter_name"] == "Lê Văn An"
            assert p["trip"]["return_requested_at"] is None
            assert "fare" not in p["trip"]
            assert p["maintenance"]["blocked_reasons"] == ["VEHICLE_IN_TRIP"]
            r = await c.post(f"{url}/maintenance", json={"action": "enter"}, headers=ho)
            assert r.json()["error"]["details"]["reasons"] == ["VEHICLE_IN_TRIP"]
        assert await _periods(sm, v.id) == 0

    run_db(body)


@pytest.mark.req("FR-25", "FR-26")
def test_ra_bao_tri_bi_chan_khi_con_bao_hong_nang_chua_xong(run_db, now_clock, rec, store) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        hu = bearer(await make_user(sm, "sv@st.ueh.edu.vn"))
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        v = await _v(sm, "N-05")
        url = f"/api/v1/staff/vehicles/{v.id}"
        async with client_for(sm) as c:
            r = await c.post(
                "/api/v1/me/damage-reports",
                data={"vehicle_code": "N-05", "category": "broken", "description": "Nứt khung"},
                files=[("photos", ("a.png", _png(), "image/png"))],
                headers=hu,
            )
            rid = r.json()["id"]
            dmg = f"/api/v1/staff/damage-reports/{rid}"
            await c.patch(dmg, json={"claim": True, "severity": "major"}, headers=ho)

            p = (await c.get(url, headers=ho)).json()
            assert p["status"] == "maintenance"
            assert p["maintenance"]["note"] == f"damage:{rid}"
            assert p["maintenance"]["started_by_name"] == "vh@ueh.edu.vn"
            assert p["maintenance"]["blocked_reasons"] == ["MAJOR_DAMAGE_OPEN"]
            [d] = p["damage_reports"]
            assert (d["id"], d["severity"], d["category"]) == (rid, "major", "broken")
            assert d["assignee_name"] == "vh@ueh.edu.vn"

            r = await c.post(f"{url}/maintenance", json={"action": "exit"}, headers=ho)
            assert r.status_code == 409
            assert r.json()["error"]["details"]["reasons"] == ["MAJOR_DAMAGE_OPEN"]
            assert (await _v(sm, "N-05")).status == VehicleStatus.MAINTENANCE

            await c.patch(dmg, json={"status": "resolved"}, headers=ho)
            p = (await c.get(url, headers=ho)).json()
            assert p["damage_reports"] == [] and p["maintenance"]["blocked_reasons"] == []
            r = await c.post(f"{url}/maintenance", json={"action": "exit"}, headers=ho)
            assert r.status_code == 200 and r.json()["status"] == "available"

    run_db(body)
