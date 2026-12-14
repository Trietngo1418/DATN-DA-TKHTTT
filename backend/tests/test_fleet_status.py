"""Trạng thái xe suy ra bằng một hàm (story 3.2, phần 3.3; AD-7).

Đơn vị: `derive_status` phủ cả sáu trạng thái và mọi cặp sự kiện gốc chồng nhau.
CSDL: `recompute_status` ghi lịch sử, phát sự kiện sau commit, đọc đúng sự kiện gốc.
"""

import itertools
from datetime import timedelta

import pytest
from fleetutil import KEY, collect_events, vehicle
from sqlalchemy import func, select, update

from app.core import clock
from app.core.enums import VehicleStatus
from app.modules.fleet import status
from app.modules.fleet.models import MaintenancePeriod, Vehicle, VehicleStatusHistory
from app.seed.catalog import seed_all

# Thứ tự ưu tiên của AD-7, cao trước.
PRIORITY = [
    ("in_maintenance", VehicleStatus.MAINTENANCE),
    ("in_trip", VehicleStatus.IN_TRIP),
    ("offline", VehicleStatus.OFFLINE),
    ("reserved", VehicleStatus.RESERVED),
    ("low_battery", VehicleStatus.LOW_BATTERY),
]


def test_khong_co_su_kien_goc_la_san_sang() -> None:
    assert status.derive_status(status.StatusFacts()) is VehicleStatus.AVAILABLE


@pytest.mark.parametrize(("fact", "expected"), PRIORITY)
def test_moi_su_kien_goc_cho_dung_trang_thai(fact: str, expected: VehicleStatus) -> None:
    assert status.derive_status(status.StatusFacts(**{fact: True})) is expected


@pytest.mark.parametrize(
    ("hi", "lo"), list(itertools.combinations(range(len(PRIORITY)), 2)), ids=str
)
def test_cap_chong_nhau_lay_trang_thai_uu_tien_cao(hi: int, lo: int) -> None:
    facts = status.StatusFacts(**{PRIORITY[hi][0]: True, PRIORITY[lo][0]: True})
    assert status.derive_status(facts) is PRIORITY[hi][1]


def test_du_sau_trang_thai_va_khop_enum() -> None:
    outs = {status.derive_status(status.StatusFacts())} | {s for _, s in PRIORITY}
    assert outs == set(VehicleStatus)


# --- Trên CSDL ---------------------------------------------------------------------------------


def _fresh(v: Vehicle, now) -> None:
    v.last_seen_at = now
    v.lock_state = "locked"
    v.speed_kmh = 0.0


def test_recompute_ghi_lich_su_va_phat_sau_commit(run_db, fake_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        n05 = await vehicle(sm, "N-05")
        with collect_events() as got:
            async with sm() as s, s.begin():
                v = await s.get(Vehicle, n05.id)
                _fresh(v, clock.now())
                v.battery_pct = 15
                await s.flush()
                assert await status.recompute_status(s, v.id) is VehicleStatus.LOW_BATTERY
                # Chưa commit thì chưa phát.
                assert got == []
            assert [n for n, _ in got] == ["fleet.vehicle_status_changed"]
            assert got[0][1]["status"] == "low_battery"
            assert got[0][1]["prev_status"] == "available"

            # Rollback: không phát, không ghi lịch sử.
            async with sm() as s, s.begin():
                v = await s.get(Vehicle, n05.id)
                v.battery_pct = 90
                await s.flush()
                await status.recompute_status(s, v.id)
                await s.rollback()
            assert len(got) == 1

            # Không đổi thì không ghi thêm.
            async with sm() as s, s.begin():
                assert await status.recompute_status(s, n05.id) is VehicleStatus.LOW_BATTERY
            assert len(got) == 1

        async with sm() as s:
            rows = (
                await s.execute(
                    select(VehicleStatusHistory.prev_status, VehicleStatusHistory.status).where(
                        VehicleStatusHistory.vehicle_id == n05.id
                    )
                )
            ).all()
        assert rows == [("available", "low_battery")]

    run_db(body)


def test_bao_tri_tu_bang_maintenance_period_va_xe_dap_khong_pin_yeu(run_db, fake_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        # N-36 nạp ở trạng thái bảo trì: có sẵn một kỳ bảo trì đang mở.
        async with sm() as s:
            open_ = await s.execute(
                select(func.count())
                .select_from(MaintenancePeriod)
                .where(MaintenancePeriod.ended_at.is_(None))
            )
            assert open_.scalar_one() == 1
        n36 = await vehicle(sm, "N-36")
        bike = await vehicle(sm, "N-08")
        assert bike.vehicle_type == "bike"
        async with sm() as s, s.begin():
            for vid in (n36.id, bike.id):
                v = await s.get(Vehicle, vid)
                _fresh(v, clock.now())
                v.battery_pct = 5
            await s.flush()
            assert await status.recompute_status(s, n36.id) is VehicleStatus.MAINTENANCE
            assert await status.recompute_status(s, bike.id) is VehicleStatus.AVAILABLE
            # Đóng kỳ bảo trì thì Xe về trạng thái suy ra.
            await s.execute(
                update(MaintenancePeriod)
                .where(MaintenancePeriod.vehicle_id == n36.id)
                .values(ended_at=clock.now())
            )
            assert await status.recompute_status(s, n36.id) is VehicleStatus.AVAILABLE

    run_db(body)


def test_nguon_chuyen_va_dat_giu_do_mo_dun_khac_dang_ky(run_db, fake_clock, monkeypatch) -> None:
    trip_on: set = set()
    held: set = set()

    async def has_trip(_s, vid):
        return vid in trip_on

    async def has_hold(_s, vid):
        return vid in held

    monkeypatch.setattr(status, "_trip_sources", [has_trip])
    monkeypatch.setattr(status, "_reservation_sources", [has_hold])

    async def body(sm):
        await seed_all(sm, KEY)
        n05 = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            v = await s.get(Vehicle, n05.id)
            _fresh(v, clock.now())
            held.add(n05.id)
            assert await status.recompute_status(s, n05.id) is VehicleStatus.RESERVED
            trip_on.add(n05.id)
            assert await status.recompute_status(s, n05.id) is VehicleStatus.IN_TRIP
            # Đang có Chuyến mà quá mốc mất kết nối vẫn là đang chạy (giả định 2 của spine).
            fake_clock.advance(timedelta(minutes=30))
            assert await status.recompute_status(s, n05.id) is VehicleStatus.IN_TRIP
            trip_on.clear()
            assert await status.recompute_status(s, n05.id) is VehicleStatus.OFFLINE

    run_db(body)


def test_moc_mat_ket_noi_do_va_dang_chay(run_db, fake_clock) -> None:
    """Xe đỗ: quá 15 phút; Xe đang mở khóa hoặc chuyển động: quá 60 giây (FR-55 mặc định)."""

    async def body(sm):
        await seed_all(sm, KEY)
        parked = await vehicle(sm, "N-04")
        moving = await vehicle(sm, "N-05")
        async with sm() as s, s.begin():
            for vid in (parked.id, moving.id):
                _fresh(await s.get(Vehicle, vid), clock.now())
            (await s.get(Vehicle, moving.id)).lock_state = "unlocked"
        fake_clock.advance(timedelta(seconds=61))
        async with sm() as s, s.begin():
            assert await status.recompute_status(s, parked.id) is VehicleStatus.AVAILABLE
            assert await status.recompute_status(s, moving.id) is VehicleStatus.OFFLINE
        fake_clock.advance(timedelta(minutes=15))
        async with sm() as s, s.begin():
            assert await status.recompute_status(s, parked.id) is VehicleStatus.OFFLINE

    run_db(body)


def test_quet_mat_ket_noi_co_an_han_tu_luc_bat_dau_nghe(run_db, fake_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        # Bộ nạp không có bản tin: Xe nạp từ lâu, quét khi chưa nghe MQTT thì mất kết nối hết
        # (trừ Xe đang bảo trì, ưu tiên cao hơn).
        fake_clock.advance(timedelta(days=400))
        status.set_listening_since(clock.now())
        try:
            async with sm() as s, s.begin():
                assert await status.scan_offline(s) == 0
            fake_clock.advance(timedelta(minutes=16))
            async with sm() as s, s.begin():
                changed = await status.scan_offline(s)
        finally:
            status.set_listening_since(None)
        assert changed == 49
        async with sm() as s:
            rows = await s.execute(select(Vehicle.status, func.count()).group_by(Vehicle.status))
            counts = {st: n for st, n in rows.all()}
        assert counts == {"offline": 49, "maintenance": 1}

    run_db(body)
