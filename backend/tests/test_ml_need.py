"""Số xe cần đầu khung trừ xe được trả về trong khung (22/12/2026), và bãi hết xe, hết chỗ."""

import uuid
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest
from geoalchemy2 import WKTElement
from sqlalchemy import func, select

from app.ml.need import SlotNeed, need_table, vehicles_needed
from app.modules.catalog.models import Station
from app.modules.fleet.models import Telemetry, Vehicle
from app.modules.reports.lots import lot_hours
from app.modules.reports.revenue import Period
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, generate
from app.seed.history_db import write_history

VN = ZoneInfo("Asia/Ho_Chi_Minh")
LOT = uuid.uuid4()
MONDAY_9 = datetime(2026, 12, 21, 9, tzinfo=VN)
SUNDAY_9 = datetime(2026, 12, 20, 9, tzinfo=VN)


@pytest.mark.req("FR-43")
@pytest.mark.parametrize(
    ("peak", "departures", "predicted", "expected"),
    [
        (5, 10.0, 10.0, 5),  # nửa số lượt đi được xe trả về bù lại
        (5, 10.0, 14.0, 7),  # ngày đông hơn thường: nhân theo dự báo
        (5, 10.0, 3.0, 2),
        (9, 4.0, 4.0, 4),  # không bao giờ vượt số lượt thuê
        (0, 10.0, 6.0, 1),  # xe về luôn trước xe đi, vẫn giữ một xe cho người đầu tiên
        (0, 10.0, 0.3, 0),
        (5, 10.0, 0.0, 0),
    ],
)
def test_so_xe_can_tru_xe_tra_ve(
    peak: int, departures: float, predicted: float, expected: int
) -> None:
    table = {(LOT, 9, False): SlotNeed(peak, departures)}
    assert vehicles_needed(table, LOT, MONDAY_9, predicted) == expected


def test_chua_co_lich_su_thi_bang_so_luot() -> None:
    assert vehicles_needed({}, LOT, MONDAY_9, 4.2) == 5
    # Cuối tuần không mượn số của ngày thường.
    assert vehicles_needed({(LOT, 9, False): SlotNeed(1, 9.0)}, LOT, SUNDAY_9, 4.2) == 5


def test_bang_nhu_cau_tu_lich_su(run_db) -> None:
    async def go(sm):
        await seed_all(sm, "k" * 64)
        async with sm() as s, s.begin():
            await write_history(s, generate("ml", DEFAULT_SEED, date(2026, 12, 14)))
        async with sm() as s:
            return await need_table(s)

    table = run_db(go)
    assert table
    # Cả bảng: số xe cần đi kèm ít hơn hẳn số lượt đi, vì xe quay vòng trong khung.
    busy = [n for (_, _, weekend), n in table.items() if not weekend and n.departures >= 5]
    assert busy
    assert sum(n.peak for n in busy) < 0.9 * sum(n.departures for n in busy)


@pytest.mark.req("FR-36")
def test_bai_het_xe_het_cho_theo_ban_tin(run_db) -> None:
    async def go(sm):
        await seed_all(sm, "k" * 64)
        async with sm() as s, s.begin():
            lots = list((await s.execute(select(Station).order_by(Station.name))).scalars())
            home, empty, added = lots[:3]
            empty.created_at = datetime(2026, 10, 1, tzinfo=VN)
            added.created_at = datetime(2026, 11, 5, 20, tzinfo=VN)
            home.capacity = 5
            wkt = await s.scalar(
                select(func.ST_AsText(Station.location)).where(Station.id == home.id)
            )
            for v in (await s.execute(select(Vehicle))).scalars():
                s.add(
                    Telemetry(
                        vehicle_id=v.id,
                        device_ts=datetime(2026, 11, 5, 12, tzinfo=VN),
                        received_at=datetime(2026, 11, 5, 12, tzinfo=VN),
                        location=WKTElement(wkt, srid=4326),
                        speed_kmh=0,
                        lock_state="locked",
                        accel_x=0,
                        accel_y=0,
                        accel_z=9.8,
                        tilt_deg=0,
                    )
                )
        p = Period(date(2026, 11, 5), date(2026, 11, 5))
        async with sm() as s:
            caps = {str(x.id): x.capacity for x in (await s.execute(select(Station))).scalars()}
            r = await lot_hours(s, p, caps, datetime(2026, 11, 5, 23, tzinfo=VN))
            before = await lot_hours(s, p, caps, datetime(2026, 11, 5, 11, tzinfo=VN))
        return r, before, str(home.id), str(empty.id), str(added.id)

    r, before, home, empty, added = run_db(go)
    assert before == {}  # chưa xe nào có bản tin: không đọc thành "bãi trống"
    assert r[home].by_hour[0] is None and r[home].by_hour[12 - 6] == 50
    assert (r[home].full_share, r[home].empty_share) == (1.0, 0.0)
    assert (r[empty].full_share, r[empty].empty_share) == (0.0, 1.0)
    assert added not in r  # bãi vừa thêm, chưa có xe nào: chưa có số liệu
