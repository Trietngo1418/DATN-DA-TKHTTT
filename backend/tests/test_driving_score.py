"""Sự kiện lái, Điểm lái và quyền xem (story 10.4 gộp 10.5, 10.6; FR-52, FR-55, AD-18).

Bản tin, lệnh mở, đóng chuyến và ack đi qua đúng handler của cầu nối MQTT với bytes như trên dây
(`RecordingPublisher` thay broker); đồng hồ giả ở giờ thật để Bảng giá đang hiệu lực.
"""

import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from fleetutil import KEY, ack, telemetry
from sqlalchemy import select

from app.core import clock
from app.core.enums import UserRole, WalletTxnKind
from app.integrations import mqtt as mqtt_port
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet import device
from app.modules.fleet.models import DrivingEvent, Vehicle
from app.modules.fleet.mqtt import ack_handler, telemetry_handler
from app.modules.trips.models import Trip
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


def _iso(at: datetime) -> str:
    return at.isoformat().replace("+00:00", "Z")


def _ev(kind: str, lon: float = 106.6405, lat: float = 10.7060) -> dict:
    return {"kind": kind, "ts": _iso(clock.now()), "lat": lat, "lon": lon}


async def _v(sm, code: str) -> Vehicle:
    async with sm() as s:
        return (await s.execute(select(Vehicle).where(Vehicle.code == code))).scalar_one()


async def _events(sm, vehicle_id: uuid.UUID) -> list[DrivingEvent]:
    async with sm() as s:
        q = select(DrivingEvent).where(DrivingEvent.vehicle_id == vehicle_id)
        return list((await s.execute(q.order_by(DrivingEvent.ts))).scalars().all())


async def _send(sm, v: Vehicle, raw: bytes) -> None:
    await telemetry_handler(sm)(device.telemetry_topic(v.device_code), raw)


async def _fund(sm, user_id: uuid.UUID, amount: int = 200_000) -> None:
    async with sm() as s, s.begin():
        await wallet.apply_txn(s, user_id, WalletTxnKind.TOPUP, amount, f"vnp:{uuid.uuid4()}")


class Rider:
    """Chạy trọn một Chuyến: mở khóa, ack, bản tin kèm Sự kiện lái, trả ở Bãi, ack khóa."""

    def __init__(self, sm, c, rec, clk, v: Vehicle, st) -> None:
        self.sm, self.c, self.rec, self.clk, self.v, self.st = sm, c, rec, clk, v, st

    async def _ack_last(self, lock: str) -> None:
        cmd = [m.json() for m in self.rec.on(device.cmd_topic(self.v.device_code))][-1]
        await ack_handler(self.sm)(
            device.ack_topic(self.v.device_code), ack(cmd["cmd_id"], clock.now(), lock=lock)
        )

    async def ride(self, headers: dict, kinds: list[str]) -> uuid.UUID:
        r = await self.c.post(
            "/api/v1/me/unlocks",
            json={"vehicle_code": self.v.code, "destination_station_id": str(self.st.id)},
            headers=headers,
        )
        assert r.status_code == 202, r.text
        await self._ack_last("unlocked")
        for kind in kinds:
            self.clk.advance(timedelta(seconds=7))
            raw = telemetry(
                clock.now(),
                lon=self.st.lon,
                lat=self.st.lat,
                lock="unlocked",
                speed=9.0,
                events_=[_ev(kind, self.st.lon, self.st.lat)],
            )
            await _send(self.sm, self.v, raw)
        self.clk.advance(timedelta(minutes=2))
        await _send(self.sm, self.v, telemetry(clock.now(), lon=self.st.lon, lat=self.st.lat))
        r = await self.c.post("/api/v1/me/trips/current/end", headers=headers)
        assert r.status_code == 202, r.text
        self.clk.advance(timedelta(seconds=2))
        await self._ack_last("locked")
        async with self.sm() as s:
            q = select(Trip).where(Trip.vehicle_id == self.v.id).order_by(Trip.started_at.desc())
            trip = (await s.execute(q)).scalars().first()
        assert trip is not None and trip.ended_at is not None
        self.clk.advance(timedelta(minutes=1))
        return trip.id


async def _rider(sm, c, rec, clk, code: str = "N-05") -> Rider:
    v = await _v(sm, code)
    async with sm() as s:
        st = next(x for x in await catalog_repo.list_stations(s) if x.id == v.station_id)
    return Rider(sm, c, rec, clk, v, st)


# --- 10.4: lưu Sự kiện lái ---------------------------------------------------------------------


@pytest.mark.req("FR-52")
def test_su_kien_thiet_bi_luu_mot_lan_ke_ca_khi_xe_dang_do(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await _v(sm, "N-05")
        raw = telemetry(clock.now(), events_=[_ev("hard_brake"), _ev("fall", 106.641, 10.7061)])
        await _send(sm, v, raw)
        # Bản tin gửi lại (QoS 1): không thêm dòng.
        await _send(sm, v, raw)
        got = await _events(sm, v.id)
        assert sorted(e.kind for e in got) == ["fall", "hard_brake"]
        assert {e.source for e in got} == {"device"} and {e.trip_id for e in got} == {None}
        assert all(e.ts == clock.now() for e in got)
        assert all(e.limit_kmh is None for e in got)

    run_db(body)


@pytest.mark.req("FR-52", "FR-55")
def test_qua_toc_do_moi_lan_vuot_mot_su_kien_chep_gioi_han(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await _v(sm, "N-05")  # scooter điện, giới hạn mặc định 15 km/h
        marks = []
        for speed in (10.0, 18.0, 22.0, 16.0, 12.0, 17.0, 9.0):
            now_clock.advance(timedelta(seconds=5))
            marks.append(clock.now())
            await _send(sm, v, telemetry(clock.now(), speed=speed, lock="unlocked"))
        got = [e for e in await _events(sm, v.id) if e.kind == "overspeed"]
        assert [(e.ts, e.speed_kmh, e.limit_kmh) for e in got] == [
            (marks[1], 22.0, 15),
            (marks[5], 17.0, 15),
        ]
        assert {e.source for e in got} == {"server"}

        # Giới hạn đổi: lần vượt sau chép giới hạn mới; xe đạp có giới hạn riêng.
        async with sm() as s, s.begin():
            await catalog_settings.set(s, "speed_limit_kmh_e_scooter", 20, actor=None)
        now_clock.advance(timedelta(seconds=5))
        await _send(sm, v, telemetry(clock.now(), speed=19.0, lock="unlocked"))
        now_clock.advance(timedelta(seconds=5))
        await _send(sm, v, telemetry(clock.now(), speed=21.0, lock="unlocked"))
        got = [e for e in await _events(sm, v.id) if e.kind == "overspeed"]
        assert [(e.speed_kmh, e.limit_kmh) for e in got][-1] == (21.0, 20)
        bike = await _v(sm, "N-08")
        await _send(sm, bike, telemetry(clock.now(), speed=22.0, lock="unlocked", battery=None))
        assert await _events(sm, bike.id) == []

    run_db(body)


@pytest.mark.req("FR-52")
def test_su_kien_thiet_bi_va_qua_toc_do_cung_mot_ban_tin(run_db, now_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        v = await _v(sm, "N-05")  # giới hạn 15 km/h
        raw = telemetry(clock.now(), speed=28.0, lock="unlocked", events_=[_ev("hard_brake")])
        await _send(sm, v, raw)
        got = {e.kind: e for e in await _events(sm, v.id)}
        assert set(got) == {"hard_brake", "overspeed"}
        assert (got["overspeed"].speed_kmh, got["overspeed"].limit_kmh) == (28.0, 15)
        assert got["hard_brake"].limit_kmh is None

    run_db(body)


# --- 10.5: Điểm lái khi Chuyến đóng -------------------------------------------------------------


@pytest.mark.req("FR-52", "FR-55")
def test_chuyen_hai_phanh_mot_tang_toc_79_diem_doi_trong_so_chuyen_cu_giu_diem(
    run_db, now_clock, rec
) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        hu = bearer(u)
        await _fund(sm, u.id)
        async with client_for(sm) as c:
            rider = await _rider(sm, c, rec, now_clock)
            t79 = await rider.ride(hu, ["hard_brake", "hard_brake", "hard_accel"])
            t100 = await rider.ride(hu, [])
            t92 = await rider.ride(hu, ["hard_brake"])
            async with sm() as s, s.begin():
                await catalog_settings.set(s, "score_weight_hard_brake", 10, actor=None)
            t90 = await rider.ride(hu, ["hard_brake"])

            async with sm() as s:
                trips = {t.id: t for t in (await s.execute(select(Trip))).scalars()}
            got = {tid: trips[tid].driving_score for tid in (t79, t100, t92, t90)}
            assert got == {t79: 79, t100: 100, t92: 92, t90: 90}
            assert trips[t92].score_weights == {
                "hard_brake": 8,
                "hard_accel": 5,
                "fall": 20,
                "overspeed": 10,
            }
            assert trips[t90].score_weights["hard_brake"] == 10

            r = await c.get(f"/api/v1/me/trips/{t79}/driving", headers=hu)
            assert r.status_code == 200, r.text
            d = r.json()
            assert d["ended"] is True and d["driving_score"] == 79
            assert d["counts"] == {"hard_brake": 2, "hard_accel": 1, "fall": 0, "overspeed": 0}
            assert [(e["kind"], e["points"]) for e in d["events"]] == [
                ("hard_brake", 8),
                ("hard_brake", 8),
                ("hard_accel", 5),
            ]
            ts = [datetime.fromisoformat(e["ts"]) for e in d["events"]]
            assert ts == sorted(ts) and ts[0] >= trips[t79].started_at
        # Sự kiện gắn đúng Chuyến.
        async with sm() as s:
            rows = (await s.execute(select(DrivingEvent.trip_id, DrivingEvent.kind))).all()
        assert sorted(k for tid, k in rows if tid == t79) == [
            "hard_accel",
            "hard_brake",
            "hard_brake",
        ]
        assert len(rows) == 5 and all(tid is not None for tid, _ in rows)

    run_db(body)


# --- 10.6: quyền xem, trung bình 10 Chuyến -----------------------------------------------------


@pytest.mark.req("FR-52", "FR-53", "FR-31")
def test_quyen_xem_diem_lai_va_trung_binh_10_chuyen(run_db, now_clock, rec) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        a = await make_user(sm, "a@st.ueh.edu.vn")
        b = await make_user(sm, "b@st.ueh.edu.vn")
        op = await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR)
        ha, hb, ho = bearer(a), bearer(b), bearer(op)
        await _fund(sm, a.id)
        async with client_for(sm) as c:
            r = await c.get(f"/api/v1/staff/renters/{a.id}/driving-score", headers=ho)
            assert r.json() == {
                "renter_id": str(a.id),
                "average": None,
                "trips": [],
                "compare": None,
            }

            rider = await _rider(sm, c, rec, now_clock)
            # 92 (một phanh gấp), 100, 75 (đổ xe và tăng tốc gấp).
            done = [await rider.ride(ha, k) for k in (["hard_brake"], [], ["fall", "hard_accel"])]
            last = done[-1]

            # Người thuê B đổi ID sang Chuyến của A: 403.
            r = await c.get(f"/api/v1/me/trips/{last}/driving", headers=hb)
            assert r.status_code == 403 and r.json()["error"]["code"] == "FORBIDDEN"
            r = await c.get(f"/api/v1/me/trips/{uuid.uuid4()}/driving", headers=ha)
            assert r.status_code == 404
            # Người thuê không gọi được API bên quản trị.
            assert (
                await c.get(f"/api/v1/staff/trips/{last}/driving", headers=ha)
            ).status_code == 403
            r = await c.get(f"/api/v1/staff/renters/{a.id}/driving-score", headers=ha)
            assert r.status_code == 403

            d = (await c.get(f"/api/v1/staff/trips/{last}/driving", headers=ho)).json()
            assert d["driving_score"] == 75
            assert sorted(e["kind"] for e in d["events"]) == ["fall", "hard_accel"]

            r = (await c.get(f"/api/v1/staff/renters/{a.id}/driving-score", headers=ho)).json()
            r_avg = round((92 + 100 + 75) / 3, 1)
            assert r["average"] == r_avg
            assert [(t["trip_id"], t["driving_score"]) for t in r["trips"]] == [
                (str(done[2]), 75),
                (str(done[1]), 100),
                (str(done[0]), 92),
            ]
            r = await c.get(f"/api/v1/staff/renters/{op.id}/driving-score", headers=ho)
            assert r.status_code == 404
            # Người thuê xem trung bình của chính mình; danh sách Chuyến có Điểm lái từng Chuyến.
            mine = (await c.get("/api/v1/me/driving-score", headers=ha)).json()
            assert mine["average"] == r_avg and len(mine["trips"]) == 3
            assert (await c.get("/api/v1/me/driving-score", headers=hb)).json()["average"] is None
            items = (await c.get("/api/v1/me/trips", headers=ha)).json()["items"]
            assert [t["driving_score"] for t in items] == [75, 100, 92]
        async with sm() as s:
            locked = (await s.get(type(a), a.id)).status
        # Không tự Khóa tài khoản theo Điểm lái.
        assert locked == a.status

    run_db(body)
