"""Báo hỏng (story 7.1 gộp 7.2, 7.3 gộp 7.4; FR-19, FR-26, FR-20, FR-10, NFR-24, AD-21, AD-24).

Ảnh đi qua kho cục bộ trong thư mục tạm. Chuyến thật dựng bằng lệnh mở + ack như cầu nối MQTT
(`RecordingPublisher` thay broker), để kiểm yêu cầu trả xe giữa Chuyến và Xe vẫn bảo trì sau khi
trả.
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
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet import device
from app.modules.fleet.models import MaintenancePeriod, Vehicle
from app.modules.fleet.mqtt import ack_handler, telemetry_handler
from app.modules.maintenance import service as maintenance
from app.modules.maintenance.models import DamageReport, DamageReportChange
from app.modules.support.models import Notification
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all

ME = "/api/v1/me/damage-reports"
STAFF = "/api/v1/staff/damage-reports"


@pytest.fixture
def now_clock() -> Iterator[clock.FakeClock]:
    """Đồng hồ giả ở giờ thật (Bảng giá đang hiệu lực, token JWT còn hạn), tiến bằng tay."""
    fc = clock.FakeClock(datetime.now(UTC).replace(microsecond=0))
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


@pytest.fixture
def rec() -> Iterator[mqtt_port.RecordingPublisher]:
    r = mqtt_port.RecordingPublisher()
    mqtt_port.set_publisher(r)
    yield r
    mqtt_port.set_publisher(None)


def _png(color=(10, 120, 200)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (64, 48), color).save(out, format="PNG")
    return out.getvalue()


def _files(n: int, data: bytes | None = None) -> list[tuple[str, tuple[str, bytes, str]]]:
    return [("photos", (f"p{i}.png", data or _png(), "image/png")) for i in range(n)]


def _form(code: str = "N-05", category: str = "brake", **extra: str) -> dict[str, str]:
    return {"vehicle_code": code, "category": category, "description": "Phanh sau kêu", **extra}


def _saved(root: Path) -> list[Path]:
    return sorted(root.rglob("*.jpg"))


async def _count(sm, model, *where) -> int:
    async with sm() as s:
        return (await s.execute(select(func.count()).select_from(model).where(*where))).scalar_one()


async def _vstatus(sm, code: str) -> str:
    async with sm() as s:
        return (await s.execute(select(Vehicle.status).where(Vehicle.code == code))).scalar_one()


# --- 7.1: gửi phiếu kèm ảnh ------------------------------------------------------------------


@pytest.mark.req("FR-19", "NFR-24")
@pytest.mark.req("FR-54")
def test_gui_bao_hong_kem_anh_chi_chu_phieu_va_nhan_vien_xem_anh(run_db, now_clock, store) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        alice = await make_user(sm, "alice@st.ueh.edu.vn")
        bob = await make_user(sm, "bob@st.ueh.edu.vn")
        op = await make_user(sm, "vh-dmg@ueh.edu.vn", role=UserRole.OPERATOR)
        ha, hb, ho = bearer(alice), bearer(bob), bearer(op)
        async with client_for(sm) as c:
            r = await c.post(ME, data=_form(), files=_files(2), headers=ha)
            assert r.status_code == 201, r.text
            mine = r.json()
            assert mine["status"] == "new" and mine["category"] == "brake"
            assert mine["vehicle_code"] == "N-05" and mine["trip_id"] is None
            assert len(mine["photos"]) == 2
            # AD-21: phản hồi của Người thuê không có trường AI, ghi chú nội bộ, người xử lý.
            assert not {"ai_category", "ai_severity", "internal_note", "assignee_id"} & set(mine)
            assert len(_saved(store)) == 2

            photo = mine["photos"][0]
            assert (await c.get(photo, headers=ha)).headers["content-type"] == "image/jpeg"
            assert (await c.get(photo, headers=hb)).status_code == 403
            assert (await c.get(photo, headers=ho)).status_code == 200

            # Bên quản trị: phiếu kèm ảnh, chưa phân loại.
            page = (await c.get(STAFF, headers=ho)).json()
            assert page["total"] == 1
            item = page["items"][0]
            assert item["photos"] == mine["photos"] and item["reporter_name"].startswith("alice")
            assert item["ai_category"] is None and item["severity"] is None
            assert item["status"] == "new" and item["assignee_id"] is None

            # Người thuê theo dõi phiếu ở "Khiếu nại và báo hỏng" (support).
            cases = (await c.get("/api/v1/me/cases", headers=ha)).json()
            assert [(x["kind"], x["id"], x["status"]) for x in cases] == [
                ("damage", mine["id"], "new")
            ]
            assert cases[0]["result"]["photos"] == mine["photos"]
            r = await c.get(f"/api/v1/me/cases/damage/{mine['id']}", headers=hb)
            assert r.status_code == 403

            # Nhân viên không gửi phiếu qua /me (thiếu quyền damage.report).
            r = await c.post(ME, data=_form(), files=_files(1), headers=ho)
            assert r.status_code == 403
            # Người thuê không vào danh sách bên quản trị.
            assert (await c.get(STAFF, headers=ha)).status_code == 403

    run_db(body)


@pytest.mark.req("FR-19")
def test_thieu_anh_qua_nhieu_anh_anh_hong_xe_la_bi_tu_choi_khong_de_anh_mo_coi(
    run_db, now_clock, store
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        h = bearer(await make_user(sm, "sv@st.ueh.edu.vn"))
        async with client_for(sm) as c:
            r = await c.post(ME, data=_form(), headers=h)
            assert r.status_code == 422
            r = await c.post(ME, data=_form(), files=_files(4), headers=h)
            assert r.json()["error"]["code"] == "DAMAGE_TOO_MANY_PHOTOS"
            r = await c.post(ME, data=_form(category="engine"), files=_files(1), headers=h)
            assert r.status_code == 422
            # Ảnh thứ hai hỏng: ảnh thứ nhất đã lưu bị xóa.
            bad = [*_files(1), ("photos", ("x.png", b"<svg/>", "image/png"))]
            r = await c.post(ME, data=_form(), files=bad, headers=h)
            assert r.status_code == 422 and r.json()["error"]["code"] == "MEDIA_INVALID"
            r = await c.post(ME, data=_form(code="Z-99"), files=_files(1), headers=h)
            assert r.status_code == 404 and r.json()["error"]["code"] == "VEHICLE_NOT_FOUND"
            other_trip = str(uuid.uuid4())
            r = await c.post(ME, data=_form(trip_id=other_trip), files=_files(1), headers=h)
            assert r.status_code == 404 and r.json()["error"]["code"] == "TRIP_NOT_FOUND"
        assert _saved(store) == []
        assert await _count(sm, DamageReport) == 0

    run_db(body)


# --- 7.2: nhận việc, sửa, đóng ---------------------------------------------------------------


@pytest.mark.req("FR-26", "FR-20")
def test_nhan_viec_sua_ghi_chu_dong_phieu_nguoi_bao_nhan_mot_thong_bao(
    run_db, now_clock, store
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh-a@ueh.edu.vn", role=UserRole.OPERATOR)
        op2 = await make_user(sm, "vh-b@ueh.edu.vn", role=UserRole.OPERATOR)
        ho, ho2 = bearer(op), bearer(op2)
        async with client_for(sm) as c:
            rid = (await c.post(ME, data=_form(), files=_files(1), headers=bearer(u))).json()["id"]
            url = f"{STAFF}/{rid}"
            r = await c.patch(url, json={"severity": "minor"}, headers=ho)
            assert r.json()["error"]["code"] == "DAMAGE_REPORT_NOT_CLAIMED"

            t0 = clock.now()
            r = await c.patch(url, json={"claim": True}, headers=ho)
            assert r.status_code == 200 and r.json()["assignee_name"] == "vh-a@ueh.edu.vn"
            r = await c.patch(url, json={"claim": True, "severity": "major"}, headers=ho2)
            assert r.status_code == 409 and r.json()["error"]["code"] == "DAMAGE_REPORT_TAKEN"
            r = await c.patch(url, json={"status": "resolved"}, headers=ho)
            assert r.json()["error"]["code"] == "DAMAGE_SEVERITY_REQUIRED"
            r = await c.patch(url, json={"bogus": 1}, headers=ho)
            assert r.status_code == 422

            now_clock.advance(timedelta(minutes=5))
            t1 = clock.now()
            body_ = {
                "category": "tire",
                "severity": "minor",
                "status": "in_progress",
                "internal_note": "Thay săm sau",
            }
            r = await c.patch(url, json=body_, headers=ho)
            got = r.json()
            assert (got["category"], got["severity"], got["status"]) == (
                "tire",
                "minor",
                "in_progress",
            )
            assert got["internal_note"] == "Thay săm sau"
            r = await c.patch(url, json={"status": "new"}, headers=ho)
            assert r.json()["error"]["code"] == "DAMAGE_STATUS_BACKWARD"

            now_clock.advance(timedelta(hours=2))
            t2 = clock.now()
            done = (await c.patch(url, json={"status": "resolved"}, headers=ho)).json()
            assert done["status"] == "resolved"
            assert _ts(done["closed_at"]) == t2 and _ts(done["claimed_at"]) == t0
            # Lịch sử: mỗi lần sửa một dòng, đủ người, thời điểm, giá trị cũ và mới.
            hist = [(_ts(x["at"]), x["actor_name"], x["changes"]) for x in done["changes"]]
            assert [h[0] for h in hist] == [t0, t1, t2]
            assert {h[1] for h in hist} == {"vh-a@ueh.edu.vn"}
            assert hist[1][2]["category"] == {"from": "brake", "to": "tire"}
            assert hist[1][2]["severity"] == {"from": None, "to": "minor"}
            assert hist[2][2]["status"] == {"from": "in_progress", "to": "resolved"}
            assert _ts(done["due_at"]) == _ts(done["created_at"]) + timedelta(days=7)

            r = await c.patch(url, json={"internal_note": "x"}, headers=ho)
            assert r.json()["error"]["code"] == "DAMAGE_REPORT_CLOSED"
            # Gọi lại "đã xong" không gửi thêm thông báo.
            r = await c.patch(url, json={"status": "resolved"}, headers=ho)
            assert r.status_code == 409
            r = await c.get(STAFF, params={"status": "resolved", "severity": "minor"}, headers=ho)
            assert [x["id"] for x in r.json()["items"]] == [rid]
            r = await c.get(STAFF, params={"status": "new"}, headers=ho)
            assert r.json()["total"] == 0
            assert (await c.get(f"{STAFF}/{uuid.uuid4()}", headers=ho)).status_code == 404
        n = await _count(
            sm,
            Notification,
            Notification.recipient_id == u.id,
            Notification.kind == "damage_resolved",
        )
        assert n == 1
        assert await _count(sm, DamageReportChange) == 3

    run_db(body)


# --- 7.3: nặng chặn thuê, nhẹ hiện ghi chú ---------------------------------------------------


@pytest.mark.req("FR-26", "FR-10", "FR-25")
def test_phieu_nang_dua_xe_vao_bao_tri_va_chan_mo_khoa(run_db, now_clock, store) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        async with sm() as s, s.begin():
            await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, 50_000, f"vnp:{uuid.uuid4()}")
        async with client_for(sm) as c:
            assert await _vstatus(sm, "N-05") == VehicleStatus.AVAILABLE
            rid = (await c.post(ME, data=_form(), files=_files(1), headers=hu)).json()["id"]
            await c.patch(f"{STAFF}/{rid}", json={"claim": True, "severity": "major"}, headers=ho)
            assert await _vstatus(sm, "N-05") == VehicleStatus.MAINTENANCE
            async with sm() as s:
                v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-05"))).scalar_one()
                assert await maintenance.has_open_major(s, v.id) is True
                p = (
                    await s.execute(
                        select(MaintenancePeriod).where(
                            MaintenancePeriod.vehicle_id == v.id,
                            MaintenancePeriod.ended_at.is_(None),
                        )
                    )
                ).scalar_one()
                assert p.note == f"damage:{rid}"
            r = await c.post("/api/v1/me/unlock-checks", json={"vehicle_code": "N-05"}, headers=hu)
            assert r.status_code == 409
            assert r.json()["error"]["details"]["reasons"] == ["MAJOR_DAMAGE_OPEN"]
            codes = {x["code"] for x in (await c.get("/api/v1/public/map")).json()["vehicles"]}
            assert "N-05" not in codes
            # Thẻ xe mở theo mã hay QR nêu đúng lý do chưa cho thuê.
            card = (await c.get("/api/v1/public/vehicles/N-05")).json()
            assert card["status"] == "maintenance" and card["damage_major"] is True
            card = (await c.get(f"/api/v1/public/qr/{v.qr_token}")).json()
            assert card["damage_major"] is True
            # Xong phiếu: Xe vẫn bảo trì tới khi nhân viên cho ra (story 5.3).
            await c.patch(f"{STAFF}/{rid}", json={"status": "resolved"}, headers=ho)
            assert await _vstatus(sm, "N-05") == VehicleStatus.MAINTENANCE
            async with sm() as s:
                assert await maintenance.has_open_major(s, v.id) is False
            card = (await c.get("/api/v1/public/vehicles/N-05")).json()
            assert card["damage_major"] is False

    run_db(body)


@pytest.mark.req("FR-26")
def test_phieu_nhe_xe_van_thue_duoc_the_xe_hien_ghi_chu(run_db, now_clock, store) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        hu = bearer(await make_user(sm, "sv@st.ueh.edu.vn"))
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        async with client_for(sm) as c:
            rid = (await c.post(ME, data=_form(), files=_files(1), headers=hu)).json()["id"]
            card = (await c.get("/api/v1/public/vehicles/N-05")).json()
            # Phiếu chưa đặt mức cũng hiện ghi chú; Xe vẫn sẵn sàng.
            assert card["damage_notes"] == ["brake"] and card["status"] == "available"
            now_clock.advance(timedelta(minutes=1))
            await c.post(ME, data=_form(category="tire"), files=_files(1), headers=hu)
            await c.patch(f"{STAFF}/{rid}", json={"claim": True, "severity": "minor"}, headers=ho)
            vehicles = (await c.get("/api/v1/public/map")).json()["vehicles"]
            n05 = next(x for x in vehicles if x["code"] == "N-05")
            assert n05["damage_notes"] == ["brake", "tire"]
            assert next(x for x in vehicles if x["code"] == "N-04")["damage_notes"] == []
            assert await _vstatus(sm, "N-05") == VehicleStatus.AVAILABLE
            await c.patch(f"{STAFF}/{rid}", json={"status": "resolved"}, headers=ho)
            card = (await c.get("/api/v1/public/vehicles/N-05")).json()
            assert card["damage_notes"] == ["tire"]
            assert card["damage_major"] is False
            async with sm() as s:
                v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-05"))).scalar_one()
            card = (await c.get(f"/api/v1/public/qr/{v.qr_token}")).json()
            assert card["damage_notes"] == ["tire"]

    run_db(body)


# --- 7.4: nâng mức nặng giữa Chuyến ----------------------------------------------------------


@pytest.mark.req("FR-26", "FR-20")
def test_nang_giua_chuyen_yeu_cau_tra_xe_mot_lan_tra_xong_xe_van_bao_tri(
    run_db, now_clock, store, rec
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        ho = bearer(await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR))
        async with sm() as s, s.begin():
            await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, 50_000, f"vnp:{uuid.uuid4()}")
            v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-05"))).scalar_one()
            st = next(x for x in await catalog_repo.list_stations(s) if x.id == v.station_id)

        async def ack_last(lock: str) -> None:
            cmd = [m.json() for m in rec.on(device.cmd_topic(v.device_code))][-1]
            await ack_handler(sm)(
                device.ack_topic(v.device_code), ack(cmd["cmd_id"], clock.now(), lock=lock)
            )

        async def ping() -> None:
            await telemetry_handler(sm)(
                device.telemetry_topic(v.device_code),
                telemetry(clock.now(), lon=st.lon, lat=st.lat, lock="unlocked", speed=8.0),
            )

        async with client_for(sm) as c:
            r = await c.post(
                "/api/v1/me/unlocks",
                json={"vehicle_code": "N-05", "destination_station_id": str(st.id)},
                headers=hu,
            )
            assert r.status_code == 202, r.text
            await ack_last("unlocked")
            async with sm() as s:
                trip = (await s.execute(select(Trip))).scalar_one()
            # Báo hỏng trong Chuyến: phiếu tự gắn Chuyến đang mở.
            now_clock.advance(timedelta(minutes=2))
            mine = (await c.post(ME, data=_form(), files=_files(1), headers=hu)).json()
            assert mine["trip_id"] == str(trip.id)
            url = f"{STAFF}/{mine['id']}"
            await c.patch(url, json={"claim": True, "severity": "major"}, headers=ho)
            # Hạ rồi nâng lại: không sinh thêm yêu cầu trả xe.
            await c.patch(url, json={"severity": "minor"}, headers=ho)
            await c.patch(url, json={"severity": "major"}, headers=ho)
            async with sm() as s:
                t = await s.get(Trip, trip.id)
                assert t.return_requested_at is not None and t.ended_at is None
            assert await _vstatus(sm, "N-05") == VehicleStatus.MAINTENANCE

            # Trả xe ở bãi: Chuyến đóng, Cước tính tới lúc trả, Xe vẫn bảo trì.
            now_clock.advance(timedelta(minutes=3))
            await ping()
            r = await c.post("/api/v1/me/trips/current/end", headers=hu)
            assert r.status_code == 202, r.text
            now_clock.advance(timedelta(seconds=2))
            ended = clock.now()
            await ack_last("locked")
        async with sm() as s:
            t = await s.get(Trip, trip.id)
            assert t.ended_at == ended and t.fare is not None
        assert await _vstatus(sm, "N-05") == VehicleStatus.MAINTENANCE
        n = await _count(
            sm,
            Notification,
            Notification.recipient_id == u.id,
            Notification.kind == "return_requested",
        )
        assert n == 1

    run_db(body)


def _ts(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


@pytest.mark.req("FR-19", "NFR-20")
@pytest.mark.req("FR-54")
def test_nguoi_thue_van_thay_loai_minh_chon_sau_khi_ai_va_nhan_vien_doi_loai(
    run_db, now_clock, store
) -> None:
    """AD-21: AI chép gợi ý sang cột chính thức, nhân viên sửa tiếp; `/me/cases` vẫn hiện loại
    Người thuê chọn lúc gửi, bên quản trị thấy loại chính thức kèm loại lúc gửi."""
    from app.integrations.ai.fake import FakeLlm
    from app.modules.maintenance import damage_ai

    async def body(sm):
        await seed_all(sm, KEY)
        alice = await make_user(sm, "alice-rc@st.ueh.edu.vn")
        op = await make_user(sm, "vh-rc@ueh.edu.vn", role=UserRole.OPERATOR)
        ha, ho = bearer(alice), bearer(op)
        async with client_for(sm) as c:
            # Chọn "phanh" nhưng mô tả lốp xẹp: `FakeLlm` xếp vào loại lốp.
            sent = await c.post(
                ME, data=_form(category="brake", description="Lốp xẹp"), files=_files(1), headers=ha
            )
            rid = sent.json()["id"]
            await damage_ai.classify(sm, uuid.UUID(rid), FakeLlm())
            after_ai = (await c.get(f"{STAFF}/{rid}", headers=ho)).json()
            mine_ai = (await c.get(f"/api/v1/me/cases/damage/{rid}", headers=ha)).json()
            await c.patch(f"{STAFF}/{rid}", json={"claim": True, "category": "other"}, headers=ho)
            after_staff = (await c.get(f"{STAFF}/{rid}", headers=ho)).json()
            staff_list = (await c.get(STAFF, headers=ho)).json()["items"]
            listed = (await c.get("/api/v1/me/cases", headers=ha)).json()
        async with sm() as s:
            stored = (await s.execute(select(DamageReport.reported_category))).scalar_one()
        return after_ai, mine_ai, after_staff, staff_list, listed, stored

    after_ai, mine_ai, after_staff, staff_list, listed, stored = run_db(body)
    assert (after_ai["ai_category"], after_ai["category"]) == ("tire", "tire")
    assert after_ai["reported_category"] == "brake"
    assert (after_staff["category"], after_staff["reported_category"]) == ("other", "brake")
    assert [(x["category"], x["reported_category"]) for x in staff_list] == [("other", "brake")]
    assert mine_ai["result"]["category"] == "brake"
    assert [x["result"]["category"] for x in listed] == ["brake"]
    assert stored == "brake"
