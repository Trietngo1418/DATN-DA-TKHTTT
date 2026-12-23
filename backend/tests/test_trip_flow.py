"""Story 4.8–4.13 (FR-09, FR-12, FR-13, NFR-03, NFR-04; AD-9, AD-11, AD-13): Chuyến chỉ bắt đầu
khi xe xác nhận mở, km cộng dồn ở server, trả xe trong Bãi xe, trừ Ví đúng một lần khi xe đã khóa.

MQTT thay bằng `RecordingPublisher`; bản tin và ack đi qua đúng bộ xử lý cầu nối MQTT dùng.
"""

import asyncio
import io
import math
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY, ack, telemetry
from PIL import Image
from sqlalchemy import func, select

from app.core import clock, events
from app.core.enums import CommandStatus, UserRole, VehicleStatus, WalletTxnKind
from app.integrations import media
from app.integrations import mqtt as mqtt_port
from app.integrations.ai import set_llm
from app.integrations.ai.fake import FakeLlm
from app.integrations.media.local import LocalMediaStore
from app.integrations.routing import set_routing
from app.integrations.routing.fake import FakeRouting
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import settings as catalog_settings
from app.modules.catalog.models import Tariff
from app.modules.catalog.pricing import compute_fare
from app.modules.fleet import commands, device
from app.modules.fleet.models import Vehicle, VehicleCommand
from app.modules.fleet.mqtt import ack_handler, telemetry_handler
from app.modules.fleet.schemas import range_m
from app.modules.support.models import Notification
from app.modules.trips import photos, rides
from app.modules.trips.models import HelmetCheck, Reservation, Trip, TripPhoto
from app.modules.wallet import service as wallet
from app.modules.wallet.models import Complaint, WalletTxn
from app.seed.catalog import seed_all

UNLOCK = "/api/v1/me/unlocks"
END = "/api/v1/me/trips/current/end"
CURRENT = "/api/v1/me/trips/current"
FAR = (106.7000, 10.7800)  # cách Cơ sở N vài km, ngoài mọi Bãi xe


@pytest.fixture
def now_clock() -> Iterator[clock.FakeClock]:
    """Đồng hồ giả đứng ở giờ thật (token JWT và Bảng giá đang hiệu lực), tự tiến bằng tay."""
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
def seen() -> Iterator[list[events.Event]]:
    got: list[events.Event] = []
    off = events.subscribe("trips.*", got.append)
    yield got
    off()


async def _vehicle(sm, vehicle_type: str = "e_scooter") -> Vehicle:
    async with sm() as s:
        return (
            await s.execute(
                select(Vehicle)
                .where(Vehicle.vehicle_type == vehicle_type, Vehicle.status == "available")
                .order_by(Vehicle.code)
                .limit(1)
            )
        ).scalar_one()


async def _fund(sm, user, amount: int) -> None:
    async with sm() as s, s.begin():
        await wallet.apply_txn(s, user.id, WalletTxnKind.TOPUP, amount, f"vnp:{uuid.uuid4()}")


async def _station_of(sm, v: Vehicle) -> tuple[float, float]:
    async with sm() as s:
        rows = await catalog_repo.list_stations(s)
    st = next(r for r in rows if r.id == v.station_id)
    return st.lon, st.lat


def _cmds(rec, v: Vehicle) -> list[dict]:
    return [m.json() for m in rec.on(device.cmd_topic(v.device_code))]


async def _go(sm, v: Vehicle, **extra: str) -> dict:
    """Thân lệnh mở khóa: điểm đến bắt buộc, lấy một Bãi khác cùng Cơ sở với Xe."""
    async with sm() as s:
        all_ = await catalog_repo.list_stations(s)
    here = next(r for r in all_ if r.id == v.station_id)
    other = next(
        (r for r in all_ if r.id != here.id and r.campus_code == here.campus_code),
        here,
    )
    return {"vehicle_code": v.code, "destination_station_id": str(other.id), **extra}


async def _ack_last(sm, rec, v: Vehicle, *, ok: bool = True, lock: str = "unlocked") -> None:
    cmd = _cmds(rec, v)[-1]
    await ack_handler(sm)(
        device.ack_topic(v.device_code), ack(cmd["cmd_id"], clock.now(), ok=ok, lock=lock)
    )


async def _ping(sm, v: Vehicle, lon: float, lat: float, lock: str = "unlocked") -> None:
    await telemetry_handler(sm)(
        device.telemetry_topic(v.device_code),
        telemetry(clock.now(), lon=lon, lat=lat, lock=lock, speed=12.0),
    )


async def _count(sm, model, *where) -> int:
    async with sm() as s:
        return (await s.execute(select(func.count()).select_from(model).where(*where))).scalar_one()


@pytest.mark.req("FR-09")
def test_chuyen_chi_bat_dau_khi_xe_xac_nhan_ack_trung_khong_tao_hai(
    run_db, now_clock, rec, seen
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        async with client_for(sm) as c:
            await c.post("/api/v1/me/reservations", json={"vehicle_code": v.code}, headers=hu)
            r = await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            again = await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            trips_before = await _count(sm, Trip)
            now_clock.advance(timedelta(seconds=3))
            acked_at = clock.now()
            await _ack_last(sm, rec, v)
            # QoS 1 gửi lại ack: không tạo Chuyến thứ hai.
            await _ack_last(sm, rec, v)
            st = await c.get(f"{UNLOCK}/{r.json()['command_id']}", headers=hu)
            cur = await c.get(CURRENT, headers=hu)
        async with sm() as s:
            trip = (await s.execute(select(Trip))).scalar_one()
            held = (await s.execute(select(Reservation))).scalar_one()
            vstatus = await s.scalar(select(Vehicle.status).where(Vehicle.id == v.id))
            tariff = await s.get(Tariff, trip.tariff_id)
        return r, again, trips_before, acked_at, st, cur, trip, held, vstatus, tariff

    r, again, before, acked_at, st, cur, trip, held, vstatus, tariff = run_db(body)
    assert r.status_code == 202 and r.json()["status"] == "pending"
    # Bấm lại khi lệnh mở đang chờ: trả đúng lệnh đó.
    assert again.json()["command_id"] == r.json()["command_id"]
    assert before == 0
    assert trip.started_at == acked_at and trip.unlock_command_id == uuid.UUID(
        r.json()["command_id"]
    )
    assert (tariff.renter_kind, tariff.vehicle_type) == ("student", "e_scooter")
    assert held.status == "used"
    assert vstatus == VehicleStatus.IN_TRIP
    assert st.json()["status"] == "succeeded" and st.json()["trip_id"] == str(trip.id)
    assert cur.status_code == 200 and cur.json()["fare"]["total"] == tariff.unlock_fee
    assert [e.name for e in seen] == ["trips.trip_started"]


@pytest.mark.req("FR-09")
def test_hai_nguoi_cung_quet_mot_xe_chi_mot_nguoi_mo_duoc(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        await _fund(sm, a, 50_000)
        await _fund(sm, b, 50_000)
        v = await _vehicle(sm)
        go = await _go(sm, v)
        async with client_for(sm) as c:
            both = await asyncio.gather(
                c.post(UNLOCK, json=go, headers=bearer(a)),
                c.post(UNLOCK, json=go, headers=bearer(b)),
            )
            sent = len(_cmds(rec, v))
            await _ack_last(sm, rec, v)
            late = await c.post(UNLOCK, json=go, headers=bearer(b))
        async with sm() as s:
            trips = (await s.execute(select(Trip.renter_id))).scalars().all()
        return a.id, b.id, both, sent, late, trips

    a, b, both, sent, late, trips = run_db(body)
    assert sorted(r.status_code for r in both) == [202, 409]
    assert sent == 1
    # Chuyến thuộc về đúng người mở được.
    assert trips == [a if both[0].status_code == 202 else b]
    assert late.status_code in (202, 409)


@pytest.mark.req("FR-40")
def test_xe_khong_xac_nhan_qua_30_giay_khong_co_chuyen_khong_tru_tien(
    run_db, now_clock, rec, seen
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm, "bike")
        async with client_for(sm) as c:
            r = await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            now_clock.advance(timedelta(seconds=31))
            async with sm() as s, s.begin():
                await commands.expire_overdue(s)
            st = await c.get(f"{UNLOCK}/{r.json()['command_id']}", headers=hu)
            cur = await c.get(CURRENT, headers=hu)
            retry = await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
        return (
            r,
            st,
            cur,
            retry,
            await _count(sm, Trip),
            await _count(sm, WalletTxn, WalletTxn.kind == "trip_charge"),
        )

    r, st, cur, retry, trips, charges = run_db(body)
    assert st.json()["status"] == "failed" and st.json()["trip_id"] is None
    assert cur.status_code == 404
    assert trips == 0 and charges == 0
    # Thử lại được ngay: lệnh mới.
    assert retry.status_code == 202 and retry.json()["command_id"] != r.json()["command_id"]
    assert [e.name for e in seen] == ["trips.unlock_failed"]


@pytest.mark.req("FR-10")
def test_mo_khoa_kiem_lai_dieu_kien_thieu_tien_thi_409_khong_gui_lenh(
    run_db, now_clock, rec
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        v = await _vehicle(sm)
        async with client_for(sm) as c:
            r = await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
        return r, _cmds(rec, v)

    r, sent = run_db(body)
    assert r.status_code == 409 and r.json()["error"]["details"]["reasons"] == ["BALANCE_LOW"]
    assert sent == []


@pytest.mark.req("FR-12")
def test_km_cong_don_o_server_bo_buoc_nhay_va_nhac_80_mot_lan(run_db, now_clock, rec, seen) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 12_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            # Đi về phía bắc 0,001° vĩ độ (~111 m) mỗi 10 giây: ~40 km/h là quá nhanh với
            # scooter; 0,0003° (~33 m / 10 s ≈ 12 km/h) là hợp lệ.
            pts = [(lon, lat + 0.0003 * i) for i in range(1, 6)]
            for p in pts:
                now_clock.advance(timedelta(seconds=10))
                await _ping(sm, v, *p)
            # Bước nhảy 5 km trong 10 giây: bỏ.
            now_clock.advance(timedelta(seconds=10))
            await _ping(sm, v, lon + 0.05, lat)
            now_clock.advance(timedelta(minutes=20))
            await _ping(sm, v, lon + 0.05, lat)
            now_clock.advance(timedelta(minutes=10))
            await _ping(sm, v, lon + 0.05, lat)
            cur = await c.get(CURRENT, headers=hu)
        return cur, await _count(sm, Notification, Notification.kind == "fare_80")

    cur, warned = run_db(body)
    body = cur.json()
    # 5 bước ~33 m; bước nhảy không cộng.
    assert 160 <= body["actual_m"] <= 175, body["actual_m"]
    assert body["fare_warned"] is True and warned == 1
    # Quãng đường còn đi được (story 11.3): chưa nạp mô hình thì là ước lượng tạm theo % pin.
    assert body["range_m"] == range_m(body["vehicle_type"], body["battery_pct"])
    names = [e.name for e in seen]
    assert names.count("trips.trip_updated") == 8


@pytest.mark.req("FR-13")
@pytest.mark.req("NFR-04")
def test_tra_xe_ngoai_bai_bao_bai_gan_nhat_trong_bai_khoa_va_tru_dung_mot_lan(
    run_db, now_clock, rec, seen
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(seconds=30))
            await _ping(sm, v, *FAR)
            outside = await c.post(END, headers=hu)
            cur_out = await c.get(CURRENT, headers=hu)
            # Quay về bãi (bước nhảy, không cộng km) rồi đi thêm hai bước hợp lệ.
            now_clock.advance(timedelta(seconds=10))
            await _ping(sm, v, lon, lat)
            cur_in = await c.get(CURRENT, headers=hu)
            # Đi ra 2 bước ~22 m rồi quay về tâm bãi: ~89 m.
            for i in (1, 2, 1, 0):
                now_clock.advance(timedelta(seconds=10))
                await _ping(sm, v, lon, lat + 0.0002 * i)
            now_clock.advance(timedelta(seconds=75))
            await _ping(sm, v, lon, lat)
            ends = [await c.post(END, headers=hu) for _ in range(5)]
            now_clock.advance(timedelta(seconds=2))
            ended_at = clock.now()
            await _ack_last(sm, rec, v, lock="locked")
            await _ack_last(sm, rec, v, lock="locked")
            cur = await c.get(CURRENT, headers=hu)
            hist = await c.get("/api/v1/me/trips", headers=hu)
        async with sm() as s:
            trip = (await s.execute(select(Trip))).scalar_one()
            tariff = await s.get(Tariff, trip.tariff_id)
            charges = list(
                (
                    await s.execute(select(WalletTxn).where(WalletTxn.kind == "trip_charge"))
                ).scalars()
            )
            bal = await wallet.balance_of(s, u.id)
            vstatus = await s.scalar(select(Vehicle.status).where(Vehicle.id == v.id))
            kinds = list((await s.execute(select(Notification.kind))).scalars())
            locks = await s.scalar(
                select(func.count())
                .select_from(VehicleCommand)
                .where(VehicleCommand.kind == "lock")
            )
        spots = cur_out.json()["station"], cur_in.json()["station"]
        return (
            outside,
            ends,
            ended_at,
            cur,
            hist,
            trip,
            tariff,
            charges,
            bal,
            vstatus,
            kinds,
            locks,
            spots,
        )

    outside, ends, ended_at, cur, hist, trip, tariff, charges, bal, vstatus, kinds, locks, spots = (
        run_db(body)
    )
    err = outside.json()["error"]
    assert outside.status_code == 409 and err["code"] == "OUTSIDE_STATION"
    assert err["details"]["station_name"] and err["details"]["distance_m"] > 100
    # Chuyến đang chạy cho app biết Bãi gần nhất và Xe đã vào bãi chưa (kiểm trước màn chụp ảnh).
    far, near = spots
    assert far["inside"] is False and far["station_name"] == err["details"]["station_name"]
    assert far["distance_m"] == err["details"]["distance_m"]
    assert near["inside"] is True and near["distance_m"] < 5
    assert {e.status_code for e in ends} == {202}
    # Bấm kết thúc 5 lần: một lệnh khóa duy nhất.
    assert len({e.json()["command_id"] for e in ends}) == 1 and locks == 1
    assert trip.ended_at == ended_at and trip.end_station_id is not None
    seconds = int((ended_at - trip.started_at).total_seconds())
    want = compute_fare(tariff, seconds, trip.actual_m)
    assert trip.billed_m == trip.actual_m and 85 <= trip.actual_m <= 92, trip.actual_m
    assert trip.fare == want.total and trip.billed_minutes == want.minutes
    assert [c.amount for c in charges] == [want.total]
    assert charges[0].idempotency_key == f"trip:{trip.id}"
    assert bal.balance == 50_000 - want.total
    assert vstatus == VehicleStatus.AVAILABLE
    assert "trip_ended" in kinds
    assert cur.status_code == 404
    assert hist.json()["total"] == 1 and hist.json()["items"][0]["fare"]["total"] == want.total
    assert "trips.trip_ended" in [e.name for e in seen]


@pytest.mark.req("NFR-04")
def test_cuoc_lon_hon_so_du_thi_so_du_ve_0_va_no_cuoc(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 10_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(hours=2))
            await _ping(sm, v, lon, lat)
            await c.post(END, headers=hu)
            await _ack_last(sm, rec, v, lock="locked")
        async with sm() as s:
            trip = (await s.execute(select(Trip))).scalar_one()
            bal = await wallet.balance_of(s, u.id)
            kinds = list((await s.execute(select(Notification.kind))).scalars())
        return trip, bal, kinds

    trip, bal, kinds = run_db(body)
    assert trip.fare > 10_000
    assert bal.balance == 0 and bal.debt == trip.fare - 10_000
    assert "balance_low" in kinds


@pytest.mark.req("FR-40")
def test_khoa_that_bai_chuyen_van_mo_khoa_lai_duoc(run_db, now_clock, rec, seen) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(minutes=3))
            await _ping(sm, v, lon, lat)
            first = await c.post(END, headers=hu)
            now_clock.advance(timedelta(seconds=31))
            async with sm() as s, s.begin():
                await commands.expire_overdue(s)
            st = await c.get(f"/api/v1/me/trip-ends/{first.json()['command_id']}", headers=hu)
            cur = await c.get(CURRENT, headers=hu)
            await _ping(sm, v, lon, lat)
            again = await c.post(END, headers=hu)
        return first, st, cur, again, await _count(sm, WalletTxn, WalletTxn.kind == "trip_charge")

    first, st, cur, again, charges = run_db(body)
    assert st.json()["status"] == CommandStatus.FAILED
    assert cur.status_code == 200 and cur.json()["fare"]["minutes"] == 4
    assert charges == 0
    assert again.status_code == 202 and again.json()["command_id"] != first.json()["command_id"]
    assert "trips.lock_failed" in [e.name for e in seen]


def test_ban_tin_cu_thi_coi_roi_bao_location_stale(run_db, now_clock, rec) -> None:
    async def never(session, vehicle_id, since) -> bool:
        return False

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            await _ping(sm, v, lon, lat)
            now_clock.advance(timedelta(seconds=61))
        user = await _current_user(sm, u)
        async with sm() as s:
            try:
                await rides.end(s, user, waiter=never)
            except Exception as e:  # noqa: BLE001
                err = e
            else:
                err = None
        return err, [m["kind"] for m in _cmds(rec, v)]

    err, kinds = run_db(body)
    assert err is not None and err.code == "LOCATION_STALE"
    assert kinds == ["unlock", "beep"]


async def _current_user(sm, u):
    from app.core.permissions import CurrentUser

    return CurrentUser(
        id=u.id,
        email=u.email,
        role=u.role,
        renter_kind=u.renter_kind,
        account_locked=False,
        token_version=u.token_version,
    )


@pytest.mark.req("FR-15")
def test_danh_gia_chuyen_da_ket_thuc_cua_minh(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        ho = bearer(other)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            trip_id = (await c.get(CURRENT, headers=hu)).json()["id"]
            early = await c.post(
                f"/api/v1/me/trips/{trip_id}/rating", json={"rating": 5}, headers=hu
            )
            now_clock.advance(timedelta(minutes=5))
            await _ping(sm, v, lon, lat)
            await c.post(END, headers=hu)
            await _ack_last(sm, rec, v, lock="locked")
            rated = await c.post(
                f"/api/v1/me/trips/{trip_id}/rating",
                json={"rating": 4, "comment": "Xe êm"},
                headers=hu,
            )
            theirs = await c.get(f"/api/v1/me/trips/{trip_id}", headers=ho)
            bad = await c.post(f"/api/v1/me/trips/{trip_id}/rating", json={"rating": 6}, headers=hu)
        return early, rated, theirs, bad

    early, rated, theirs, bad = run_db(body)
    assert early.status_code == 409
    assert rated.status_code == 200 and rated.json()["rating"] == 4
    assert rated.json()["end_station_name"]
    assert theirs.status_code == 404 and bad.status_code == 422


@pytest.mark.req("FR-18")
@pytest.mark.req("NFR-05")
def test_lo_trinh_chuyen_dung_tu_ban_tin_chi_chu_chuyen_xem_duoc(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        ho = bearer(await make_user(sm, "ban@st.ueh.edu.vn"))
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        # Bản tin trước khi mở khóa không thuộc Chuyến.
        await _ping(sm, v, lon - 0.001, lat, lock="locked")
        now_clock.advance(timedelta(seconds=10))
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            trip_id = (await c.get(CURRENT, headers=hu)).json()["id"]
            pts = [(lon, lat + 0.0002 * i) for i in (1, 2, 1, 0)]
            for p in pts:
                now_clock.advance(timedelta(seconds=10))
                await _ping(sm, v, *p)
            running = await c.get(f"/api/v1/me/trips/{trip_id}/track", headers=hu)
            await c.post(END, headers=hu)
            await _ack_last(sm, rec, v, lock="locked")
            now_clock.advance(timedelta(minutes=5))
            await _ping(sm, v, lon + 0.001, lat, lock="locked")
            done = await c.get(f"/api/v1/me/trips/{trip_id}/track", headers=hu)
            theirs = await c.get(f"/api/v1/me/trips/{trip_id}/track", headers=ho)
        return pts, running, done, theirs

    pts, running, done, theirs = run_db(body)
    line = [tuple(p) for p in done.json()["line"]]
    assert done.status_code == 200 and line == pts
    assert [tuple(p) for p in running.json()["line"]] == pts
    assert theirs.status_code == 404


@pytest.mark.req("FR-13")
def test_tra_xe_trong_vung_cam_do_bi_tu_choi_va_chi_bai_gan_nhat(run_db, now_clock, rec) -> None:
    from app.modules.catalog.models import Zone

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        # Vùng cấm đỗ vuông ~22 m, cách tâm bãi ~110 m về phía bắc.
        plon, plat, d = lon, lat + 0.001, 0.0001
        corners = [(-d, -d), (d, -d), (d, d), (-d, d), (-d, -d)]
        ring = ",".join(f"{plon + x} {plat + y}" for x, y in corners)
        async with sm() as s, s.begin():
            s.add(
                Zone(
                    name="Cấm đỗ thử", kind="no_parking", area=f"SRID=4326;MULTIPOLYGON((({ring})))"
                )
            )
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(seconds=30))
            await _ping(sm, v, plon, plat)
            return await c.post(END, headers=hu)

    r = run_db(body)
    err = r.json()["error"]
    assert (r.status_code, err["code"]) == (409, "IN_NO_PARKING_ZONE")
    near = err["details"]["nearest_parkable_station"]
    assert near["station_name"] and near["distance_m"] > 50


# --- Story 10.1 (phần 10.2), 10.3: điểm đến, Tuyến gợi ý, Lệch tuyến -------------------------

ESTIMATE = "/api/v1/me/route-estimates"
DEST = "/api/v1/me/trips/current/destination"
GUIDE = "/api/v1/me/trips/current/guide"


@pytest.fixture
def fake_routes() -> Iterator[FakeRouting]:
    port = FakeRouting()
    set_routing(port)
    yield port
    set_routing(None)


def _walk(path: list[tuple[float, float]], step_m: float = 60.0) -> list[tuple[float, float]]:
    """Chia đường gấp khúc thành các bước ≤ step_m (10 giây mỗi bước, dưới ngưỡng bước nhảy)."""
    pts: list[tuple[float, float]] = []
    for a, b in zip(path, path[1:], strict=False):
        n = max(1, math.ceil(rides.haversine_m(*a, *b) / step_m))
        pts += [
            (a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)
        ]
    return pts


async def _two_stations(sm):
    """Xe ở Bãi ký túc xá và Bãi xa nhất cùng Cơ sở N (đủ dài để thử Lệch tuyến)."""
    async with sm() as s:
        rows = await catalog_repo.list_stations(s)
        here = next(r for r in rows if r.name == "Bãi ký túc xá")
        v = (
            await s.execute(
                select(Vehicle)
                .where(
                    Vehicle.station_id == here.id,
                    Vehicle.vehicle_type == "e_scooter",
                    Vehicle.status == "available",
                )
                .order_by(Vehicle.code)
                .limit(1)
            )
        ).scalar_one()

    def dist(r) -> float:
        return rides.haversine_m(here.lon, here.lat, r.lon, r.lat)

    there = max((r for r in rows if r.campus_code == "N" and r.id != here.id), key=dist)
    return v, here, there


async def _ride(sm, rec, now_clock, v, path) -> None:
    for p in _walk(path):
        now_clock.advance(timedelta(seconds=10))
        await _ping(sm, v, *p)


async def _finish(sm, c, rec, now_clock, v, hu) -> Trip:
    r = await c.post(END, headers=hu)
    assert r.status_code == 202, r.text
    now_clock.advance(timedelta(seconds=2))
    await _ack_last(sm, rec, v, lock="locked")
    async with sm() as s:
        return (await s.execute(select(Trip))).scalar_one()


@pytest.mark.req("FR-11")
@pytest.mark.req("FR-14")
def test_di_dung_tuyen_tra_dung_bai_diem_den_km_theo_tuyen(
    run_db, now_clock, rec, fake_routes
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v, here, there = await _two_stations(sm)
        async with client_for(sm) as c:
            est = await c.post(
                ESTIMATE,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            await c.post(
                UNLOCK,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            await _ack_last(sm, rec, v)
            cur = await c.get(CURRENT, headers=hu)
            await _ride(sm, rec, now_clock, v, est.json()["route"]["line"])
            trip = await _finish(sm, c, rec, now_clock, v, hu)
            hist = await c.get(f"/api/v1/me/trips/{trip.id}", headers=hu)
        async with sm() as s:
            tariff = await s.get(Tariff, trip.tariff_id)
            parked = await s.scalar(select(Vehicle.station_id).where(Vehicle.id == v.id))
        return est, cur, trip, tariff, hist, there, (here.id, parked)

    est, cur, trip, tariff, hist, there, (start, parked) = run_db(body)
    # Trả trong Bãi điểm đến: Xe thuộc Bãi đó, không còn mang bãi lúc mở khóa (audit 21/12, A1).
    assert start != there.id and parked == there.id
    e = est.json()
    assert est.status_code == 200 and e["station_name"] == there.name
    route = e["route"]
    want_est = compute_fare(tariff, route["duration_s"], route["length_m"])
    assert e["fare"]["total"] == want_est.total
    assert cur.json()["destination_name"] == there.name and cur.json()["route"]
    assert trip.destination_station_id == there.id and trip.end_station_id == there.id
    assert not trip.off_route and trip.billed_by_route
    assert trip.billed_m == trip.suggested_route_m == route["length_m"]
    seconds = int((trip.ended_at - trip.started_at).total_seconds())
    assert trip.fare == compute_fare(tariff, seconds, route["length_m"]).total
    assert hist.json()["billed_by_route"] is True
    # Chuyến giữ đúng Cước ước tính app đã hiện trước khi mở khóa (FR-50).
    assert trip.estimated_fare == want_est.total


@pytest.mark.req("FR-14")
def test_chi_duong_toi_bai_khac_khong_doi_diem_den_km_van_theo_tuyen(
    run_db, now_clock, rec, fake_routes
) -> None:
    """Audit 21/12 (R3): nút 'Chỉ đường tới bãi' chỉ vẽ đường, không âm thầm đổi điểm đến nên
    km không chuyển sang tính thực tế. Dòng Ví của Chuyến mang mã xe ('Cước chuyến N-05')."""

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v, here, there = await _two_stations(sm)
        async with client_for(sm) as c:
            est = await c.post(
                ESTIMATE,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            await c.post(
                UNLOCK,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            await _ack_last(sm, rec, v)
            guided = await c.post(GUIDE, json={"station_id": str(here.id)}, headers=hu)
            cur = await c.get(CURRENT, headers=hu)
            await _ride(sm, rec, now_clock, v, est.json()["route"]["line"])
            trip = await _finish(sm, c, rec, now_clock, v, hu)
            txns = await c.get("/api/v1/me/wallet/transactions", headers=hu)
            no_trip = await c.post(GUIDE, json={"station_id": str(here.id)}, headers=hu)
        return guided, cur, trip, txns, no_trip, v, here, there

    guided, cur, trip, txns, no_trip, v, here, there = run_db(body)
    g = guided.json()
    assert guided.status_code == 200 and g["station_name"] == here.name and g["route"]["line"]
    assert g["fare"] is None
    c = cur.json()
    assert c["destination_station_id"] == str(there.id) and not c["destination_changed"]
    assert trip.destination_station_id == there.id and not trip.destination_changed
    assert trip.billed_by_route
    items = txns.json()["items"]
    charge = next(t for t in items if t["kind"] == "trip_charge")
    assert charge["trip_id"] == str(trip.id) and charge["vehicle_code"] == v.code
    assert all(t["vehicle_code"] is None for t in items if t["trip_id"] is None)
    assert no_trip.status_code == 404


@pytest.mark.req("FR-30")
def test_scooter_chi_chon_bai_cung_co_so_xe_dap_dien_sang_co_so_khac(
    run_db, now_clock, rec, fake_routes
) -> None:
    """Audit 21/12 (R2): scooter điện chỉ chạy trong khuôn viên nên không chọn được Bãi Cơ sở A,
    cả lúc ước tính, lúc mở khóa kèm điểm đến và lúc đổi điểm đến giữa Chuyến."""

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        scooter, here, near = await _two_stations(sm)
        bike = await _vehicle(sm, "e_bike")
        async with sm() as s:
            far = next(r for r in await catalog_repo.list_stations(s) if r.campus_code == "A")
        out = {"here": str(here.id)}
        async with client_for(sm) as c:
            for name, code, st in (
                ("scooter_far", scooter.code, far),
                ("scooter_near", scooter.code, near),
                ("bike_far", bike.code, far),
            ):
                out[name] = await c.post(
                    ESTIMATE,
                    json={"vehicle_code": code, "destination_station_id": str(st.id)},
                    headers=hu,
                )
            out["unlock_far"] = await c.post(
                UNLOCK,
                json={"vehicle_code": scooter.code, "destination_station_id": str(far.id)},
                headers=hu,
            )
            await c.post(
                UNLOCK,
                json={"vehicle_code": scooter.code, "destination_station_id": str(here.id)},
                headers=hu,
            )
            await _ack_last(sm, rec, scooter)
            # Chỉ đường cũng theo luật Cơ sở: scooter không được chỉ sang Bãi Cơ sở khác.
            out["guide_far"] = await c.post(GUIDE, json={"station_id": str(far.id)}, headers=hu)
            out["guide_near"] = await c.post(GUIDE, json={"station_id": str(near.id)}, headers=hu)
            out["after_guide"] = await c.get(CURRENT, headers=hu)
            out["change_far"] = await c.put(DEST, json={"station_id": str(far.id)}, headers=hu)
            out["change_near"] = await c.put(DEST, json={"station_id": str(near.id)}, headers=hu)
        return out

    out = run_db(body)
    for name in ("scooter_far", "unlock_far", "guide_far", "change_far"):
        r = out[name]
        assert (r.status_code, r.json()["error"]["code"]) == (422, "DESTINATION_NOT_ALLOWED"), name
    for name in ("scooter_near", "bike_far", "guide_near", "change_near"):
        assert out[name].status_code == 200, (name, out[name].text)
    # Chỉ đường (kể cả bị từ chối) không đặt điểm đến cho Chuyến.
    after = out["after_guide"].json()
    assert not after["destination_changed"] and after["destination_station_id"] == out["here"]


@pytest.mark.req("FR-14")
def test_lech_tuyen_qua_60_giay_thi_km_theo_thuc_te(run_db, now_clock, rec, fake_routes) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v, here, there = await _two_stations(sm)
        async with client_for(sm) as c:
            est = await c.post(
                ESTIMATE,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            line = est.json()["route"]["line"]
            await c.post(
                UNLOCK,
                json={"vehicle_code": v.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            await _ack_last(sm, rec, v)
            # Ra xa tuyến ~200 m (phía ngược điểm đến), đứng 80 giây, rồi quay lại đúng tuyến.
            o = line[0]
            side = -1.0 if there.lat >= o[1] else 1.0
            away = (o[0], o[1] + side * 0.0018)
            await _ride(sm, rec, now_clock, v, [o, away])
            for _ in range(8):
                now_clock.advance(timedelta(seconds=10))
                await _ping(sm, v, *away)
            await _ride(sm, rec, now_clock, v, [away, *line])
            trip = await _finish(sm, c, rec, now_clock, v, hu)
        return trip

    trip = run_db(body)
    assert trip.off_route and not trip.billed_by_route
    assert trip.end_station_id == trip.destination_station_id
    assert trip.billed_m == trip.actual_m > (trip.suggested_route_m or 0) + 300


@pytest.mark.req("FR-11")
@pytest.mark.req("FR-14")
def test_doi_diem_den_giua_chuyen_va_tim_duong_loi_deu_tinh_km_thuc_te(
    run_db, now_clock, rec, fake_routes
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u, 50_000)
        v, here, there = await _two_stations(sm)
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(seconds=5))
            await _ping(sm, v, here.lon, here.lat)
            changed = await c.put(DEST, json={"station_id": str(there.id)}, headers=hu)
            await _ride(sm, rec, now_clock, v, changed.json()["route"]["line"])
            trip = await _finish(sm, c, rec, now_clock, v, hu)
            # Tìm đường lỗi: màn vẫn nhận điểm đến, không có tuyến, vẫn mở khóa được.
            fake_routes.fail = True
            # Scooter cùng Cơ sở N với hai Bãi (scooter chỉ chọn được Bãi cùng Cơ sở, FR-30).
            async with sm() as s:
                v2 = (
                    await s.execute(
                        select(Vehicle)
                        .where(
                            Vehicle.vehicle_type == "e_scooter",
                            Vehicle.status == "available",
                            Vehicle.code.startswith("N-"),
                        )
                        .order_by(Vehicle.code)
                        .limit(1)
                    )
                ).scalar_one()
            broken = await c.post(
                ESTIMATE,
                json={"vehicle_code": v2.code, "destination_station_id": str(there.id)},
                headers=hu,
            )
            unlock2 = await c.post(
                UNLOCK,
                json={"vehicle_code": v2.code, "destination_station_id": str(here.id)},
                headers=hu,
            )
        return changed, trip, broken, unlock2

    changed, trip, broken, unlock2 = run_db(body)
    assert changed.status_code == 200 and changed.json()["fare"] is None
    assert trip.destination_changed and not trip.billed_by_route
    assert trip.billed_m == trip.actual_m
    assert broken.status_code == 200
    assert broken.json()["route"] is None and broken.json()["fare"] is None
    assert unlock2.status_code == 202


# --- Story 9.4, 9.5: Ảnh đội mũ, Ảnh trả xe, Cờ vi phạm, quyền xem và hạn lưu ----------------

HELMET = "/api/v1/me/helmet-checks"
RETURN = "/api/v1/me/trips/current/return-photos"


@pytest.fixture
def photo_env(tmp_path) -> Iterator[None]:
    media.set_media_store(LocalMediaStore(tmp_path))
    set_llm(FakeLlm())
    yield
    media.set_media_store(None)
    set_llm(None)


def _jpeg() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (40, 30), (20, 120, 90)).save(buf, "JPEG")
    return buf.getvalue()


def _file(name: str) -> dict:
    return {"file": (name, _jpeg(), "image/jpeg")}


@pytest.mark.req("FR-48")
def test_xe_dap_dien_can_anh_doi_mu_dat_con_han_dung_nguoi_dung_xe(
    run_db, now_clock, rec, photo_env
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        hu, ho = bearer(u), bearer(other)
        await _fund(sm, u, 50_000)
        await _fund(sm, other, 50_000)
        eb = await _vehicle(sm, "e_bike")
        sc = await _vehicle(sm, "e_scooter")
        r: dict = {}
        async with client_for(sm) as c:
            r["no_check"] = await c.post(UNLOCK, json=await _go(sm, eb), headers=hu)
            r["scooter"] = await c.post(
                HELMET, data={"vehicle_code": sc.code}, files=_file("mu.jpg"), headers=hu
            )
            r["fail"] = await c.post(
                HELMET, data={"vehicle_code": eb.code}, files=_file("nohelmet.jpg"), headers=hu
            )
            r["with_fail"] = await c.post(
                UNLOCK,
                json=await _go(sm, eb, helmet_check_id=r["fail"].json()["id"]),
                headers=hu,
            )
            r["error"] = await c.post(
                HELMET, data={"vehicle_code": eb.code}, files=_file("loi.jpg"), headers=hu
            )
            r["ok"] = await c.post(
                HELMET, data={"vehicle_code": eb.code}, files=_file("doi-mu.jpg"), headers=hu
            )
            ok_id = r["ok"].json()["id"]
            r["stolen"] = await c.post(
                UNLOCK, json=await _go(sm, eb, helmet_check_id=ok_id), headers=ho
            )
            # Hết hạn 5 phút.
            r["old"] = await c.post(
                HELMET, data={"vehicle_code": eb.code}, files=_file("doi-mu.jpg"), headers=hu
            )
            now_clock.advance(timedelta(minutes=6))
            r["expired"] = await c.post(
                UNLOCK,
                json=await _go(sm, eb, helmet_check_id=r["old"].json()["id"]),
                headers=hu,
            )
            r["fresh"] = await c.post(
                HELMET, data={"vehicle_code": eb.code}, files=_file("doi-mu.jpg"), headers=hu
            )
            fresh = r["fresh"].json()["id"]
            r["unlock"] = await c.post(
                UNLOCK, json=await _go(sm, eb, helmet_check_id=fresh), headers=hu
            )
            await _ack_last(sm, rec, eb)
            r["own_media"] = None
        async with sm() as s:
            trip = (await s.execute(select(Trip))).scalar_one()
            photo = (
                await s.execute(select(TripPhoto).where(TripPhoto.trip_id == trip.id))
            ).scalar_one()
            check = await s.get(HelmetCheck, uuid.UUID(fresh))
        async with client_for(sm) as c:
            r["own_media"] = await c.get(f"/api/v1/media/{photo.media_key}", headers=hu)
            r["other_media"] = await c.get(f"/api/v1/media/{photo.media_key}", headers=ho)
        return r, trip, photo, check, fresh

    r, trip, photo, check, fresh = run_db(body)
    assert r["no_check"].json()["error"]["code"] == "HELMET_CHECK_REQUIRED"
    assert r["scooter"].json()["error"]["code"] == "HELMET_NOT_NEEDED"
    assert r["fail"].status_code == 201 and r["fail"].json()["status"] == "fail"
    assert r["with_fail"].json()["error"]["code"] == "HELMET_CHECK_INVALID"
    assert r["error"].json()["status"] == "error" and not r["error"].json()["passed"]
    assert r["ok"].json()["passed"]
    assert r["stolen"].json()["error"]["code"] == "HELMET_CHECK_INVALID"
    assert r["expired"].json()["error"]["code"] == "HELMET_CHECK_INVALID"
    assert r["unlock"].status_code == 202
    assert str(trip.helmet_check_id) == fresh and check.used_at is not None
    assert photo.kind == "helmet"
    assert r["own_media"].status_code == 200 and r["other_media"].status_code == 403


@pytest.mark.req("FR-47")
def test_anh_chup_trong_man_lai_chi_nhan_cho_xe_ao_va_tra_ly_do(
    run_db, now_clock, rec, photo_env
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        hu = bearer(u := await make_user(sm, "sv@st.ueh.edu.vn"))
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        virtual = {"virtual": "true"}
        r: dict = {}
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            now_clock.advance(timedelta(seconds=20))
            await _ping(sm, v, *await _station_of(sm, v))
            # Xe thật thì phải chụp bằng máy ảnh, không nhận ảnh dựng trong cảnh 3D.
            async with sm.begin() as s:
                (await s.get(Vehicle, v.id)).is_simulated = False
            r["real"] = await c.post(RETURN, data=virtual, files=_file("xe.jpg"), headers=hu)
            async with sm.begin() as s:
                (await s.get(Vehicle, v.id)).is_simulated = True
            r["bad"] = await c.post(RETURN, data=virtual, files=_file("xe-nghieng.jpg"), headers=hu)
            r["ok"] = await c.post(RETURN, data=virtual, files=_file("xe.jpg"), headers=hu)
        return r

    r = run_db(body)
    assert r["real"].status_code == 422
    assert r["real"].json()["error"]["code"] == "PHOTO_NOT_VIRTUAL"
    bad, ok = r["bad"].json(), r["ok"].json()
    assert not bad["passed"] and bad["can_retry"] and bad["reason"]
    # Lần bị từ chối vì xe thật không tính vào ba lượt.
    assert ok["passed"] and ok["proceed"] and ok["attempt"] == 2


@pytest.mark.req("FR-47")
@pytest.mark.req("NFR-24")
def test_anh_tra_xe_ba_lan_khong_dat_van_khoa_duoc_gan_co_cho_xet(
    run_db, now_clock, rec, photo_env
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        hu, hop = bearer(u), bearer(op)
        other = bearer(await make_user(sm, "vh2@ueh.edu.vn", UserRole.OPERATOR))
        await _fund(sm, u, 50_000)
        v = await _vehicle(sm)
        lon, lat = await _station_of(sm, v)
        r: dict = {}
        async with client_for(sm) as c:
            await c.post(UNLOCK, json=await _go(sm, v), headers=hu)
            await _ack_last(sm, rec, v)
            # Bản tin cũ quá 60 giây: không đoán vị trí, báo LOCATION_STALE.
            now_clock.advance(timedelta(minutes=2))
            r["stale"] = await c.post(RETURN, files=_file("xe.jpg"), headers=hu)
            now_clock.advance(timedelta(seconds=20))
            await _ping(sm, v, *FAR)
            r["outside"] = await c.post(RETURN, files=_file("xe.jpg"), headers=hu)
            now_clock.advance(timedelta(seconds=20))
            await _ping(sm, v, lon, lat)
            r["tries"] = [
                await c.post(RETURN, files=_file("xe-nghieng.jpg"), headers=hu) for _ in range(3)
            ]
            r["fourth"] = await c.post(RETURN, files=_file("xe.jpg"), headers=hu)
            r["end"] = await c.post(END, headers=hu)
            now_clock.advance(timedelta(seconds=2))
            await _ack_last(sm, rec, v, lock="locked")
            async with sm() as s:
                trip = (await s.execute(select(Trip))).scalar_one()
            r["flag"] = trip.violation_status
            r["photos"] = await c.get(f"/api/v1/staff/trips/{trip.id}/photos", headers=hop)
            r["renter_review"] = await c.post(
                f"/api/v1/staff/trips/{trip.id}/violation-review",
                json={"confirm": True},
                headers=hu,
            )
            url = f"/api/v1/staff/trips/{trip.id}/violation-review"
            r["row"] = (await c.get("/api/v1/staff/trips", headers=hop)).json()["items"][0]
            # Bấm nhầm: chỉ người vừa xét, đúng mốc, trong 2 phút mới lùi được, và chỉ một lần.
            first = (await c.post(url, json={"confirm": False}, headers=hop)).json()
            since = {"since": first["reviewed_at"]}
            wrong = {"since": (clock.now() - timedelta(seconds=1)).isoformat()}
            r["undo"] = [
                await c.post(f"{url}/undo", json=body, headers=h)
                for body, h in ((since, other), (wrong, hop), (since, hop), (since, hop))
            ]
            r["undone"] = (await c.get(f"/api/v1/staff/trips/{trip.id}", headers=hop)).json()
            r["review"] = await c.post(url, json={"confirm": True}, headers=hop)
            r["counts"] = (await c.get("/api/v1/staff/trips/counts", headers=hop)).json()
            r["renter_counts"] = await c.get("/api/v1/staff/trips/counts", headers=hu)
            now_clock.advance(timedelta(minutes=2, seconds=1))
            r["late"] = await c.post(
                f"{url}/undo", json={"since": r["review"].json()["reviewed_at"]}, headers=hop
            )
            r["again"] = await c.post(
                f"/api/v1/staff/trips/{trip.id}/violation-review",
                json={"confirm": False},
                headers=hop,
            )
            key = r["photos"].json()[0]["url"].rsplit("/", 1)[-1]
            r["staff_media"] = await c.get(f"/api/v1/media/{key}", headers=hop)
        async with sm() as s:
            n_confirmed = await photos.confirmed_violations(s, u.id)
        return r, n_confirmed

    r, n_confirmed = run_db(body)
    assert r["stale"].status_code == 409
    assert r["stale"].json()["error"]["code"] == "LOCATION_STALE"
    out = r["outside"].json()["error"]
    assert out["code"] == "OUTSIDE_STATION" and out["details"]["distance_m"] > 100
    assert out["details"]["station_name"]
    t1, t2, t3 = (t.json() for t in r["tries"])
    assert (t1["attempt"], t1["passed"], t1["can_retry"], t1["proceed"]) == (1, False, True, False)
    assert (t2["attempt"], t2["can_retry"]) == (2, True)
    assert (t3["attempt"], t3["can_retry"], t3["proceed"]) == (3, False, True)
    assert r["fourth"].json()["error"]["code"] == "RETURN_PHOTO_LIMIT"
    assert r["end"].status_code == 202 and r["flag"] == "pending"
    shots = r["photos"].json()
    assert [p["attempt"] for p in shots] == [1, 2, 3]
    assert all(p["kind"] == "return" and p["ai_verdict"] == "fail" for p in shots)
    assert r["renter_review"].status_code == 403
    assert r["row"]["failed_photos"] == 3 and r["row"]["violation_status"] == "pending"
    assert [u.status_code for u in r["undo"]] == [409, 409, 200, 409]
    assert r["undo"][0].json()["error"]["code"] == "UNDO_EXPIRED"
    assert r["undone"]["violation_status"] == "pending" and r["undone"]["reviewed_at"] is None
    assert r["review"].json()["violation_status"] == "confirmed"
    assert (r["counts"]["total"], r["counts"]["confirmed"], r["counts"]["pending"]) == (1, 1, 0)
    assert list(r["counts"]["days"].values()) == [1]
    assert r["renter_counts"].status_code == 403
    assert r["late"].json()["error"]["code"] == "UNDO_EXPIRED"
    assert r["again"].json()["error"]["code"] == "VIOLATION_NOT_PENDING"
    assert r["staff_media"].status_code == 200 and n_confirmed == 1


@pytest.mark.req("NFR-24")
def test_job_han_luu_xoa_anh_qua_30_ngay_giu_anh_tra_xe_co_co_hoac_khieu_nai(
    run_db, photo_env
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        v = await _vehicle(sm)
        old = datetime.now(UTC) - timedelta(days=31)
        keys: dict[str, str] = {}
        async with sm() as s, s.begin():
            tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()

            def trip(flag: str = "none") -> Trip:
                t = Trip(
                    renter_id=u.id,
                    vehicle_id=v.id,
                    tariff_id=tariff.id,
                    started_at=old,
                    ended_at=old + timedelta(minutes=5),
                    fare=1_000,
                    violation_status=flag,
                )
                s.add(t)
                return t

            plain, flagged, disputed = trip(), trip("pending"), trip()
            await s.flush()
            s.add(
                Complaint(
                    trip_id=disputed.id,
                    renter_id=u.id,
                    content="Tính sai cước giúp tôi.",
                    requested_amount=500,
                    created_at=old,
                )
            )
            for name, kind, t in (
                ("helmet", "helmet", plain),
                ("plain", "return", plain),
                ("flagged", "return", flagged),
                ("disputed", "return", disputed),
                ("fresh", "return", None),
            ):
                key = await media.save_image(_jpeg())
                keys[name] = key
                s.add(
                    TripPhoto(
                        media_key=key,
                        kind=kind,
                        renter_id=u.id,
                        vehicle_id=v.id,
                        trip_id=t.id if t else None,
                        verdict="pass",
                        created_at=datetime.now(UTC) if name == "fresh" else old,
                    )
                )
        first = await photos.run_retention(sm)
        second = await photos.run_retention(sm)
        left = {n: await media.read_media(k) is not None for n, k in keys.items()}
        return first, second, left

    first, second, left = run_db(body)
    assert (first, second) == (2, 0)
    assert left == {
        "helmet": False,
        "plain": False,
        "flagged": True,
        "disputed": True,
        "fresh": True,
    }
