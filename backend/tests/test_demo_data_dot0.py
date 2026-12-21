"""Đợt 0 audit giao diện 21/12/2026: dữ liệu và số liệu cho buổi demo.

- Chuyến mẫu nối tới hết hôm qua, chỉ thêm (`seed-trips --extend`).
- Mô hình chạy bù khi lỡ lịch (máy tắt lúc 02:00), chạy dù trễ.
- Cảnh báo đã hết điều kiện vẫn trong hàng việc nhưng không quá hạn, không gấp.
- Bãi của Xe theo vị trí thật: bản tin Xe khóa trong một Bãi, số Xe đỗ ở ghim bãi, lệnh đồng bộ.
"""

from datetime import UTC, date, datetime, time, timedelta
from typing import Any

import pytest
from fleetutil import api_client, telemetry
from sqlalchemy import func, select, update

from app.core import clock
from app.core.config import Settings
from app.core.enums import WalletTxnKind
from app.jobs.registry import demo_jobs, jobs, last_due, ml_jobs, stale_models
from app.ml.runs import RunRecord, upsert_run
from app.modules.catalog import repo as catalog_repo
from app.modules.catalog.models import Station
from app.modules.fleet import device, parking
from app.modules.fleet.models import Alert, Telemetry, Vehicle
from app.modules.fleet.mqtt import telemetry_handler
from app.modules.reports import monitor
from app.modules.trips.models import Trip
from app.modules.wallet.models import WalletTxn
from app.seed import history
from app.seed.catalog import seed_all
from app.seed.trips import TZ, extend_trips, seed_trips

KEY = "k" * 64
END = date(2026, 12, 10)
SEEDED_AT = datetime(2026, 12, 10, 10, 30, tzinfo=TZ)
LATER = datetime(2026, 12, 13, 9, 0, tzinfo=TZ)  # ba ngày sau, không ai chạy lại seed


@pytest.fixture
def at_clock() -> Any:
    fc = clock.FakeClock(SEEDED_AT)
    clock.set_clock(fc)
    yield fc
    clock.reset_clock()


# --- Chuyến mẫu nối tới hôm qua --------------------------------------------------------------


@pytest.mark.req("NFR-11")
def test_noi_chuyen_mau_toi_het_hom_qua_chi_them_va_chay_lai_khong_doi(run_db, at_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await seed_trips(s, end=END, days=2, demo=True, seed=history.DEFAULT_SEED)
        async with sm() as s:
            before = {
                t.id: (t.started_at, t.ended_at, t.fare)
                for t in (await s.execute(select(Trip))).scalars()
            }
            ledger_before = (
                await s.execute(select(func.count()).select_from(WalletTxn))
            ).scalar_one()
        at_clock.set(LATER)
        async with sm() as s, s.begin():
            first = await extend_trips(s)
        async with sm() as s, s.begin():
            again = await extend_trips(s)
        async with sm() as s:
            trips = (await s.execute(select(Trip).order_by(Trip.started_at))).scalars().all()
            charges = {
                x.trip_id: x
                for x in (
                    await s.execute(
                        select(WalletTxn).where(WalletTxn.kind == WalletTxnKind.TRIP_CHARGE.value)
                    )
                ).scalars()
            }
            ledger_after = (
                await s.execute(select(func.count()).select_from(WalletTxn))
            ).scalar_one()
            fixes = (
                await s.execute(
                    select(func.count())
                    .select_from(Telemetry)
                    .where(Telemetry.received_at > max(b for _, b, _ in before.values()))
                )
            ).scalar_one()
        return before, first, again, trips, charges, ledger_before, ledger_after, fixes

    before, first, again, trips, charges, ledger_before, ledger_after, fixes = run_db(body)
    cutoff = datetime.combine(LATER.date(), time.min, TZ)
    last_seeded = max(b for _, b, _ in before.values())
    new = [t for t in trips if t.id not in before]
    assert first["trips"] == len(new) > 100  # hai ngày rưỡi, khoảng trăm Chuyến mỗi ngày
    assert again == {"trips": 0}
    # Chỉ thêm: mọi Chuyến cũ còn nguyên, không đổi giờ, không đổi Cước.
    kept = {t.id: (t.started_at, t.ended_at, t.fare) for t in trips if t.id in before}
    assert kept == before
    # Nối liền: bắt đầu sau Chuyến mẫu cuối, kết thúc trước 0 giờ hôm nay; đủ từng ngày.
    assert all(last_seeded < t.started_at and t.ended_at <= cutoff for t in new)
    days = {t.ended_at.astimezone(TZ).date() for t in new}
    assert days == {date(2026, 12, 10), date(2026, 12, 11), date(2026, 12, 12)}
    assert all(t.is_seed and t.fare is not None for t in new)
    # Cước trừ Ví đúng một lần mỗi Chuyến có Cước, lúc trả xe; có bản tin dọc tuyến.
    assert all(charges[t.id].created_at == t.ended_at for t in new if t.fare)
    assert ledger_after > ledger_before and fixes > 0
    # Một Xe, một Người thuê không có hai Chuyến chồng nhau.
    for key in ("vehicle_id", "renter_id"):
        last: dict[Any, datetime] = {}
        for t in trips:
            k = getattr(t, key)
            assert k not in last or t.started_at >= last[k], key
            last[k] = t.ended_at


def test_csdl_khong_co_chuyen_mau_thi_khong_noi(run_db, at_clock) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            out = await extend_trips(s)
        async with sm() as s:
            n = (await s.execute(select(func.count()).select_from(Trip))).scalar_one()
        return out, n

    assert run_db(body) == ({"trips": 0}, 0)


# --- Lịch mô hình ----------------------------------------------------------------------------


def test_moc_lich_gan_nhat_ngay_va_tuan() -> None:
    settings = Settings(_env_file=None, ml_daily_at="02:00", ml_weekly_day="mon")
    morning = datetime(2026, 12, 21, 9, 0, tzinfo=TZ)  # thứ Hai
    night = datetime(2026, 12, 21, 1, 0, tzinfo=TZ)
    assert last_due("daily", settings, morning) == datetime(2026, 12, 21, 2, 0, tzinfo=TZ)
    assert last_due("daily", settings, night) == datetime(2026, 12, 20, 2, 0, tzinfo=TZ)
    assert last_due("weekly", settings, morning) == datetime(2026, 12, 21, 2, 0, tzinfo=TZ)
    assert last_due("weekly", settings, night) == datetime(2026, 12, 14, 2, 0, tzinfo=TZ)
    sunday = datetime(2026, 12, 20, 23, 0, tzinfo=TZ)
    assert last_due("weekly", settings, sunday) == datetime(2026, 12, 14, 2, 0, tzinfo=TZ)


def test_lich_chay_du_tre_va_co_viec_chay_bu_luc_khoi_dong() -> None:
    settings = Settings(_env_file=None)
    # Máy ngủ qua 02:00: job học máy vẫn chạy khi máy thức, không bỏ lỡ cả ngày.
    assert all(j.misfire_grace_time is None for j in ml_jobs(settings))
    ids = {j.id for j in demo_jobs(settings)}
    assert ids == {"seed.extend_trips", "startup.catch_up"}
    assert ids <= {j.id for j in jobs(settings)}


def test_mo_hinh_lo_lich_thi_chay_bu_chua_tung_chay_thi_bo_qua(run_db) -> None:
    now = datetime(2026, 12, 21, 9, 0, tzinfo=TZ)
    settings = Settings(_env_file=None, ml_daily_at="02:00", ml_weekly_day="mon")

    async def body(sm):
        async with sm() as s, s.begin():
            for name, started in (
                ("risk", datetime(2026, 12, 15, 6, 0, tzinfo=UTC)),  # cũ 6 ngày
                ("range", datetime(2026, 12, 20, 19, 5, tzinfo=UTC)),  # 02:05 hôm nay
                ("cluster", datetime(2026, 12, 20, 19, 30, tzinfo=UTC)),  # 02:30 thứ Hai này
            ):
                await upsert_run(
                    s,
                    RunRecord(
                        run_id=f"t-{name}",
                        model=name,
                        kind="score",
                        trigger="cli",
                        status="succeeded",
                        started_at=started,
                        finished_at=started,
                    ),
                )
        async with sm() as s:
            return await stale_models(s, settings, now)

    # anomaly, forecast chưa từng chạy thành công (CSDL chưa có lịch sử): không chạy bù.
    assert run_db(body) == ["risk"]


# --- Cảnh báo đã hết điều kiện ---------------------------------------------------------------


@pytest.mark.req("FR-27")
def test_canh_bao_het_dieu_kien_van_trong_hang_viec_nhung_khong_qua_han(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        now = datetime.now(UTC)
        async with sm() as s, s.begin():
            vs = list((await s.execute(select(Vehicle).order_by(Vehicle.code).limit(2))).scalars())
            for v, cleared in ((vs[0], now - timedelta(hours=5)), (vs[1], None)):
                s.add(
                    Alert(
                        vehicle_id=v.id,
                        kind="out_of_zone",
                        source="threshold",
                        severity="high",
                        dedupe_key=f"{v.id}:out_of_zone",
                        status="new",
                        opened_at=now - timedelta(hours=6),
                        last_seen_at=now - timedelta(hours=6),
                        cleared_at=cleared,
                    )
                )
        async with sm() as s:
            items = await monitor.work_queue(s)
            strip = await monitor.strip(s)
        return {i.vehicle_code: i for i in items}, strip, [v.code for v in vs]

    items, strip, (cleared, live) = run_db(body)
    assert set(items) == {cleared, live}  # vẫn giữ trong danh sách
    assert not items[cleared].overdue and not items[cleared].urgent
    assert items[live].overdue and items[live].urgent
    assert strip.overdue == 1


# --- Bãi của Xe theo vị trí thật -------------------------------------------------------------


async def _stations(sm) -> dict[str, Any]:
    async with sm() as s:
        return {r.name: r for r in await catalog_repo.list_stations(s)}


async def _vehicle_at(sm, name: str) -> Vehicle:
    st = (await _stations(sm))[name]
    async with sm() as s:
        return (
            await s.execute(
                select(Vehicle).where(Vehicle.station_id == st.id).order_by(Vehicle.code).limit(1)
            )
        ).scalar_one()


async def _parked(client) -> dict[str, int]:
    r = await client.get("/api/v1/staff/fleet")
    assert r.status_code == 200, r.text
    return {s["name"]: s["parked"] for s in r.json()["stations"]}


@pytest.mark.req("FR-22")
def test_xe_khoa_trong_bai_khac_thi_doi_bai_va_ghim_dem_theo_vi_tri(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        st = await _stations(sm)
        v = await _vehicle_at(sm, "Bãi ký túc xá")
        n1 = st["Bãi tòa N1"]
        async with api_client(sm) as c:
            before = await _parked(c)
            # Đang mở khóa (dắt xe) thì chưa đổi bãi; khóa trong Bãi tòa N1 thì thuộc Bãi tòa N1.
            handle = telemetry_handler(sm)
            now = datetime.now(UTC)
            await handle(
                device.telemetry_topic(v.device_code),
                telemetry(now, lon=n1.lon, lat=n1.lat, lock="unlocked"),
            )
            async with sm() as s:
                mid = await s.scalar(select(Vehicle.station_id).where(Vehicle.id == v.id))
            await handle(
                device.telemetry_topic(v.device_code),
                telemetry(now + timedelta(seconds=5), lon=n1.lon, lat=n1.lat, lock="locked"),
            )
            after = await _parked(c)
        async with sm() as s:
            end = await s.scalar(select(Vehicle.station_id).where(Vehicle.id == v.id))
        return before, after, mid, end, st

    before, after, mid, end, st = run_db(body)
    assert mid == st["Bãi ký túc xá"].id and end == st["Bãi tòa N1"].id
    assert after["Bãi ký túc xá"] == before["Bãi ký túc xá"] - 1
    assert after["Bãi tòa N1"] == before["Bãi tòa N1"] + 1


def test_ghim_dem_theo_vi_tri_khong_theo_bai_dang_ky_va_lenh_dong_bo(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        st = await _stations(sm)
        v = await _vehicle_at(sm, "Bãi ký túc xá")
        n1 = st["Bãi tòa N1"]
        async with api_client(sm) as c:
            before = await _parked(c)
        # Dữ liệu cũ: Xe nằm ở Bãi tòa N1 mà bãi đăng ký vẫn là Bãi ký túc xá.
        async with sm() as s, s.begin():
            await s.execute(
                update(Vehicle)
                .where(Vehicle.id == v.id)
                .values(last_location=f"SRID=4326;POINT({n1.lon} {n1.lat})")
            )
        async with api_client(sm) as c:
            pins = await _parked(c)
        async with sm() as s, s.begin():
            dry = await parking.sync_all_stations(s, apply=False)
        async with sm() as s, s.begin():
            done = await parking.sync_all_stations(s, apply=True)
        async with sm() as s, s.begin():
            again = await parking.sync_all_stations(s, apply=True)
        async with sm() as s:
            end = await s.scalar(select(Vehicle.station_id).where(Vehicle.id == v.id))
            available = await parking.parked_counts(s, available_only=True)
        return v.code, before, pins, dry, done, again, end, st, available

    code, before, pins, dry, done, again, end, st, available = run_db(body)
    # Ghim đếm theo vị trí: Xe nằm ở Bãi tòa N1 thì Bãi tòa N1 có nó, dù bãi đăng ký khác.
    assert pins["Bãi tòa N1"] == before["Bãi tòa N1"] + 1
    assert pins["Bãi ký túc xá"] == before["Bãi ký túc xá"] - 1
    assert (code, "Bãi ký túc xá", "Bãi tòa N1") in dry and dry == done
    assert again == [] and end == st["Bãi tòa N1"].id
    assert available.get(st["Bãi tòa N1"].id, 0) >= 1


def test_lenh_dong_bo_ghi_ca_co_so_theo_bai(run_db) -> None:
    """Bãi và Cơ sở đổi cùng nhau như `park_at`: Xe đúng Bãi mà sai Cơ sở cũng là Xe lệch."""

    async def body(sm):
        await seed_all(sm, KEY)
        st = await _stations(sm)
        v = await _vehicle_at(sm, "Bãi tòa N1")
        async with sm() as s, s.begin():
            campus_n = await s.scalar(select(Station.campus_id).where(Station.id == v.station_id))
            campus_a = await s.scalar(
                select(Station.campus_id).where(Station.id == st["Bãi cổng chính A"].id)
            )
            await s.execute(update(Vehicle).where(Vehicle.id == v.id).values(campus_id=campus_a))
        async with sm() as s, s.begin():
            done = await parking.sync_all_stations(s, apply=True)
        async with sm() as s, s.begin():
            again = await parking.sync_all_stations(s, apply=False)
        async with sm() as s:
            end = (await s.execute(select(Vehicle).where(Vehicle.id == v.id))).scalar_one()
        return v.code, done, again, end.station_id, end.campus_id, campus_n, st

    code, done, again, sid, campus, campus_n, st = run_db(body)
    assert (code, "Bãi tòa N1", "Bãi tòa N1") in done
    assert again == []
    assert sid == st["Bãi tòa N1"].id and campus == campus_n
