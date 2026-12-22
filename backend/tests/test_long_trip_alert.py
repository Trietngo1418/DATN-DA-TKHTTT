"""Cảnh báo "quá lâu chưa trả", và Xe khóa đứng yên giữa Chuyến không bị báo nhầm mất kết nối."""

from datetime import timedelta

from authutil import make_user
from fleetutil import KEY, vehicle
from sqlalchemy import select, update

from app.core import clock
from app.core.config import get_settings
from app.core.enums import AlertKind, UserRole, VehicleStatus
from app.modules.catalog.models import Tariff
from app.modules.fleet import alerts, status
from app.modules.fleet.models import Alert, Vehicle
from app.modules.trips import long_trips
from app.modules.trips.models import Trip
from app.seed.catalog import seed_all


async def _open_trip(sm, code: str, *, lock: str) -> Trip:
    """Seed, mọi Xe vừa gửi bản tin; `code` có Chuyến vừa mở với khóa ở trạng thái `lock`."""
    await seed_all(sm, KEY)
    renter = await make_user(sm, "long-trip@st.ueh.edu.vn")
    v = await vehicle(sm, code)
    async with sm() as s, s.begin():
        await s.execute(
            update(Vehicle).values(
                battery_pct=90, last_seen_at=clock.now(), lock_state="locked", speed_kmh=0
            )
        )
        await s.execute(update(Vehicle).where(Vehicle.id == v.id).values(lock_state=lock))
        tariff = (
            await s.execute(select(Tariff.id).where(Tariff.vehicle_type == v.vehicle_type).limit(1))
        ).scalar_one()
        t = Trip(
            renter_id=renter.id,
            vehicle_id=v.id,
            tariff_id=tariff,
            started_at=clock.now(),
            actual_m=40,
        )
        s.add(t)
    return t


async def _rows(sm) -> list[Alert]:
    async with sm() as s:
        return list((await s.execute(select(Alert).order_by(Alert.opened_at))).scalars())


async def _step(sm, fn) -> object:
    async with sm() as s, s.begin():
        return await fn(s)


def test_xe_khoa_giua_chuyen_dung_moc_cua_xe_do(run_db, fake_clock) -> None:
    async def body(sm):
        t = await _open_trip(sm, "N-05", lock="locked")
        # Xe đã khóa gửi bản tin 5 phút một lần: im 5 phút là bình thường.
        fake_clock.advance(timedelta(minutes=5))
        await _step(sm, alerts.scan)
        assert await _rows(sm) == []
        # Im quá 15 phút thì mất kết nối thật, và vẫn ghi là đang có Chuyến.
        fake_clock.advance(timedelta(minutes=10, seconds=1))
        await _step(sm, alerts.scan)
        mine = [a for a in await _rows(sm) if a.vehicle_id == t.vehicle_id]
        assert [(a.kind, a.severity, a.detail["in_trip"]) for a in mine] == [
            ("offline", "high", True)
        ]
        async with sm() as s, s.begin():
            assert await status.recompute_status(s, t.vehicle_id) is VehicleStatus.IN_TRIP

    run_db(body)


def test_xe_mo_khoa_giua_chuyen_van_dung_moc_mot_phut(run_db, fake_clock) -> None:
    async def body(sm):
        t = await _open_trip(sm, "N-05", lock="unlocked")
        fake_clock.advance(timedelta(seconds=61))
        await _step(sm, alerts.scan)
        assert [(a.vehicle_id, a.kind) for a in await _rows(sm)] == [(t.vehicle_id, "offline")]

    run_db(body)


def test_chuyen_qua_lau_mot_canh_bao_roi_het_khi_ket_thuc(run_db, fake_clock) -> None:
    async def body(sm):
        t = await _open_trip(sm, "N-05", lock="locked")
        limit = get_settings().long_trip_minutes
        fake_clock.advance(timedelta(minutes=limit) - timedelta(seconds=1))
        assert await _step(sm, long_trips.scan) == 0
        assert await _rows(sm) == []

        fake_clock.advance(timedelta(seconds=1))
        for _ in range(3):
            assert await _step(sm, long_trips.scan) == 1
            fake_clock.advance(timedelta(minutes=1))
        (a,) = await _rows(sm)
        assert (a.kind, a.source, a.severity, a.status) == ("long_trip", "threshold", "high", "new")
        assert a.vehicle_id == t.vehicle_id and a.cleared_at is None
        assert a.detail == {
            "trip_id": str(t.id),
            "started_at": t.started_at.isoformat(),
            "actual_m": 40,
        }

        # Nhân viên đóng khi Chuyến còn mở: cùng Chuyến đó không báo lại.
        op = await make_user(sm, "op-long-trip@ueh.edu.vn", role=UserRole.OPERATOR)
        async with sm() as s, s.begin():
            await alerts.claim(s, a.id, op.id)
            await alerts.resolve(s, a.id, op.id)
        await _step(sm, long_trips.scan)
        assert len(await _rows(sm)) == 1

        # Chuyến kết thúc thì điều kiện hết; Chuyến sau của cùng Xe quá lâu thì báo mới.
        async with sm() as s, s.begin():
            await s.execute(update(Trip).values(ended_at=clock.now()))
        assert await _step(sm, long_trips.scan) == 0
        assert (await _rows(sm))[0].cleared_at == clock.now()
        async with sm() as s, s.begin():
            s.add(
                Trip(
                    renter_id=t.renter_id,
                    vehicle_id=t.vehicle_id,
                    tariff_id=t.tariff_id,
                    started_at=clock.now(),
                )
            )
        fake_clock.advance(timedelta(minutes=limit))
        assert await _step(sm, long_trips.scan) == 1
        assert [(x.kind, x.status) for x in await _rows(sm)] == [
            (AlertKind.LONG_TRIP.value, "resolved"),
            (AlertKind.LONG_TRIP.value, "new"),
        ]

    run_db(body)
