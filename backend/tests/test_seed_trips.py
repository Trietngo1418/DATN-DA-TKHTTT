"""Story 5.9, B0 (NFR-11, FR-53, FR-15, FR-52; AD-16, AD-30): Chuyến mẫu lấy từ trình sinh lịch
sử, qua `compute_fare`, `wallet.apply_txn`, có Điểm lái, kèm một tuần vận hành tin được."""

from collections import Counter
from datetime import UTC, date, datetime, time, timedelta
from typing import Any

import pytest
from authutil import bearer, client_for, make_user
from geoalchemy2 import WKTElement
from sqlalchemy import func, select

from app.core import clock
from app.core.enums import (
    ReservationStatus,
    UserRole,
    VehicleStatus,
    ViolationStatus,
    WalletTxnKind,
)
from app.modules.accounts.models import UserAccount
from app.modules.catalog.models import Station, Tariff
from app.modules.catalog.pricing import compute_fare
from app.modules.fleet import driving
from app.modules.fleet.models import (
    Alert,
    DrivingEvent,
    MaintenancePeriod,
    Telemetry,
    Vehicle,
    VehicleCommand,
    VehicleStatusHistory,
)
from app.modules.maintenance.models import DamageReport
from app.modules.reports import monitor, operations, revenue
from app.modules.reports.revenue import TZ, Period
from app.modules.support.models import Notification
from app.modules.trips.models import Reservation, Trip
from app.modules.wallet.models import Complaint, Wallet, WalletTxn
from app.seed import catalog_data, history, ops_week
from app.seed.catalog import seed_all
from app.seed.marks import is_seed_id
from app.seed.trips import SeedConflict, run_key, seed_trips

KEY = "k" * 64
END = date(2026, 12, 10)  # thứ năm
PARKED = (106.5, 10.5)  # xa mọi Cơ sở
NOW = datetime(2026, 12, 10, 10, 30, tzinfo=TZ)  # 10 giờ 30 hôm sau ngày cuối của lịch sử
TRIPS = "/api/v1/staff/trips"
TABLES = (
    Trip,
    WalletTxn,
    Telemetry,
    DrivingEvent,
    VehicleStatusHistory,
    MaintenancePeriod,
    DamageReport,
    VehicleCommand,
    Reservation,
)


@pytest.fixture(autouse=True)
def _now() -> Any:
    clock.set_clock(clock.FakeClock(NOW.astimezone(UTC)))
    yield
    clock.reset_clock()


async def _seed(sm, **kw: Any) -> dict[str, int]:
    kw.setdefault("seed", history.DEFAULT_SEED)
    async with sm() as s, s.begin():
        kw.setdefault("days", 2)
        return await seed_trips(s, end=END, demo=True, **kw)


async def _counts(sm) -> dict[str, int]:
    async with sm() as s:
        return {
            m.__tablename__: (await s.execute(select(func.count()).select_from(m))).scalar_one()
            for m in TABLES
        }


# Xe danh mục nạp sẵn đang bảo trì (kỳ bảo trì mở thật): `seed_trips` không chọn cho tình huống.
IN_REPAIR = frozenset(
    c for c, (st, _) in catalog_data.STATUS_OVERRIDES.items() if st is VehicleStatus.MAINTENANCE
)


def _plan(days: int = 2) -> ops_week.OpsPlan:
    """Đúng kế hoạch mà `seed_trips` lập; `now` ở UTC như `clock.now()`."""
    h = history.generate("ml", history.DEFAULT_SEED, END, demo=True)
    return ops_week.plan(
        h,
        h.end - timedelta(days=days),
        NOW.astimezone(UTC),
        run_key(h.seed, END, True),
        exclude=IN_REPAIR,
    )


@pytest.mark.req("NFR-11", "FR-52")
def test_chuyen_mau_tu_trinh_sinh_qua_ham_cuoc_va_vi_co_diem_lai_chay_lai_khong_doi(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        first = await _seed(sm)
        before = await _counts(sm)
        again = await _seed(sm)
        after = await _counts(sm)
        async with sm() as s:
            trips = (await s.execute(select(Trip).order_by(Trip.started_at))).scalars().all()
            tariffs = {t.id: t for t in (await s.execute(select(Tariff))).scalars()}
            ledger = (await s.execute(select(WalletTxn))).scalars().all()
            events = Counter((await s.execute(select(DrivingEvent.trip_id))).scalars().all())
            weights = await driving.current_weights(s)
            joined = dict(
                (
                    await s.execute(
                        select(UserAccount.id, UserAccount.created_at).where(
                            UserAccount.id.in_({t.renter_id for t in trips})
                        )
                    )
                ).all()
            )
            # Nhóm giá của Người thuê, Loại xe của từng Chuyến: Bảng giá phải khớp cả hai.
            kinds = dict((await s.execute(select(UserAccount.id, UserAccount.renter_kind))).all())
            vtypes = dict((await s.execute(select(Vehicle.id, Vehicle.vehicle_type))).all())
            pairs = {t.id: (kinds[t.renter_id], vtypes[t.vehicle_id]) for t in trips if t.ended_at}
            alerts = (await s.execute(select(func.count()).select_from(Alert))).scalar_one()
            notes = (await s.execute(select(func.count()).select_from(Notification))).scalar_one()
        quiet = (alerts, notes, pairs)
        return first, again, before, after, trips, tariffs, ledger, events, weights, joined, quiet

    first, again, before, after, trips, tariffs, ledger, events, weights, joined, quiet = run_db(
        body
    )
    h = history.generate("ml", history.DEFAULT_SEED, END, demo=True)
    window = [t for t in h.trips if t["started_at"] >= h.end - timedelta(days=2)]
    # Cùng trình sinh với hist_trip: Chuyến hai ngày cuối, cộng Chuyến từ 0 giờ hôm nay chép từ
    # tuần trước, trừ Chuyến bỏ cho tình huống gài sẵn.
    replay = ops_week.today(h, NOW)
    assert (
        first["trips"] == len(trips) == len(window) + len(replay) - first["removed_for_scenarios"]
    )
    assert replay and any(t.started_at >= h.end for t in trips)
    assert all(t.ended_at <= NOW for t in trips)
    # Một Người thuê, một Xe không có hai Chuyến chồng nhau (AD-8).
    for key in ("renter_id", "vehicle_id"):
        last: dict[Any, datetime] = {}
        for t in trips:
            k = getattr(t, key)
            assert k not in last or t.started_at >= last[k]
            last[k] = t.ended_at
    assert len(joined) > 40 and all(t.is_seed for t in trips)
    # Tài khoản mẫu đăng ký trước Chuyến đầu tiên, không phải lúc chạy lệnh.
    assert all(joined[t.renter_id] < t.started_at for t in trips)
    assert again == {"wiped": 0, "trips": 0, "skipped": len(trips)} and after == before
    charges = {x.trip_id: x for x in ledger if x.kind == WalletTxnKind.TRIP_CHARGE.value}
    topups = {
        x.idempotency_key.removeprefix("seed:topup:"): x
        for x in ledger
        if x.kind == WalletTxnKind.TOPUP.value
    }
    # Ví thiếu thì nạp lúc mở khóa, trước khi trừ Cước: không Chuyến mẫu nào sinh nợ.
    assert topups and all(x.debt_delta == 0 and x.debt_after == 0 for x in ledger)
    by_id = {str(t.id): t for t in trips}
    assert all(x.created_at == by_id[k].started_at for k, x in topups.items())
    *quiet, pairs = quiet
    assert len(pairs) == len(trips)
    for t in trips:
        # Như màn khiếu nại tính lại (`complaints._staff_view`): Bảng giá của chính Chuyến, đúng
        # Loại xe và nhóm giá của Người thuê, Cước bằng `compute_fare`.
        tariff = tariffs[t.tariff_id]
        assert (tariff.renter_kind, tariff.vehicle_type) == pairs[t.id]
        seconds = int((t.ended_at - t.started_at).total_seconds())
        fare = compute_fare(tariff, seconds, t.billed_m)
        assert t.fare == fare.total and t.billed_minutes == fare.minutes
        txn = charges[t.id]
        assert txn.amount == t.fare and txn.idempotency_key == f"trip:{t.id}"
        assert txn.created_at == t.ended_at
        # Điểm lái như hook đóng Chuyến: trọng số hiện hành, chép lên Chuyến.
        assert t.score_weights == weights and t.driving_score is not None
        if events[t.id] == 0:
            assert t.driving_score == 100
    assert sum(events.values()) == first["driving_event"] > 0
    assert any(t.driving_score < 100 for t in trips)
    assert quiet == [0, 0]


@pytest.mark.req("FR-36", "FR-26")
def test_tuan_van_hanh_hien_tren_bao_cao_va_dai_giam_sat(run_db, monkeypatch) -> None:
    monkeypatch.setattr(operations, "FLAG_LIMIT", 1000)  # xem đủ danh sách Xe bị cờ
    p = _plan(days=7)
    sc = p.scenario

    async def body(sm):
        await seed_all(sm, KEY)
        await _seed(sm, days=7)
        async with sm() as s:
            today = NOW.date()
            period = Period(today - timedelta(days=7), today - timedelta(days=1))
            ops = await operations.operations(s, period, operations.Filters())
            rev = await revenue.revenue(s, period)
            refunds = (
                await s.execute(
                    select(WalletTxn.amount, Complaint.refund_amount, Trip.fare)
                    .join(Complaint, Complaint.id == WalletTxn.complaint_id)
                    .join(Trip, Trip.id == WalletTxn.trip_id)
                    .where(WalletTxn.kind == WalletTxnKind.REFUND.value)
                )
            ).all()
            queue = await monitor.work_queue(s)
            strip = await monitor.strip(s)
            status = dict((await s.execute(select(Vehicle.code, Vehicle.status))).all())
            down_open = (
                await s.execute(
                    select(MaintenancePeriod.started_at, MaintenancePeriod.note)
                    .join(Vehicle, Vehicle.id == MaintenancePeriod.vehicle_id)
                    .where(Vehicle.code == sc["down"], MaintenancePeriod.ended_at.is_(None))
                )
            ).one()
            res = Counter((await s.execute(select(Reservation.status))).scalars().all())
            latest = (
                select(VehicleStatusHistory.status)
                .where(VehicleStatusHistory.vehicle_id == Vehicle.id)
                .order_by(VehicleStatusHistory.changed_at.desc())
                .limit(1)
                .scalar_subquery()
            )
            mismatched = (
                await s.execute(select(Vehicle.code).where(Vehicle.status != latest))
            ).all()
            parked = dict(
                (
                    await s.execute(
                        select(Vehicle.code, Station.name).join(
                            Station, Station.id == Vehicle.station_id
                        )
                    )
                ).all()
            )
        return ops, queue, strip, status, down_open, res, parked, rev, refunds, mismatched

    ops, queue, strip, status, down_open, res, parked, rev, refunds, mismatched = run_db(body)
    # Dòng lịch sử trạng thái mới nhất của mỗi Xe khớp trạng thái hiện tại (AD-7).
    assert mismatched == []
    # Xe đỗ ở bãi cuối của Chuyến hôm nay, không thì ở bãi nhà.
    assert parked == p.station
    moved = {t["vehicle_code"]: t["end_station"] for t in p.trips if "copy_of" in t}
    assert moved and all(parked[c] == st for c, st in moved.items())
    # Xe bảo trì hơn hai ngày, kèm phiếu nặng đang xử lý đã quá hạn 48 giờ.
    assert status[sc["down"]] == VehicleStatus.MAINTENANCE
    assert NOW - down_open[0] > timedelta(days=2) and down_open[1].startswith("damage:")
    assert status[sc["low_battery"]] == VehicleStatus.LOW_BATTERY
    assert status[sc["offline"]] == VehicleStatus.OFFLINE
    assert ops.not_rentable.count >= 3 and ops.not_rentable.down_hours > 0
    assert ops.not_rentable.longest is not None and ops.not_rentable.longest.hours > 24
    # Hai Xe nằm không quá 48 giờ, Xe mở khóa hỏng 3 lần trong 24 giờ.
    idle = {f.code: f for f in ops.idle}
    assert idle[sc["idle_a"]].hours >= 48 and idle[sc["idle_b"]].hours >= 48
    flags = {f.code: f for f in ops.unlock_failures}
    assert flags[sc["unlock_failures"]].failed == 3
    # Hàng việc: phiếu chưa nhận quá hạn, phiếu nặng, cờ vi phạm chờ xét.
    kinds = Counter((i.kind, i.subtype) for i in queue)
    assert kinds[("damage", "major")] == 1 and kinds[("violation", "pending")] >= 2
    major = next(i for i in queue if i.subtype == "major")
    assert major.vehicle_code == sc["down"] and major.overdue
    assert any(i.kind == "damage" and i.subtype != "major" and i.overdue for i in queue)
    assert strip.overdue >= 2
    handled = {(h.kind, h.subtype): h for h in ops.handling}
    assert handled[("violation", "pending")].closed > 0
    assert all(res[s.value] > 0 for s in (ReservationStatus.USED, ReservationStatus.EXPIRED))
    # Tab Doanh thu: hoàn tiền khiếu nại qua sổ cái, khiếu nại chờ cũ nhất khoảng năm ngày.
    assert refunds and all(a == r and 0 < a <= f for a, r, f in refunds)
    assert 0 < rev.refund_rate < 0.05 and rev.refunded_complaints > 0
    assert rev.pending_complaints >= 1 and NOW - rev.oldest_pending_at > timedelta(days=4)
    assert res[ReservationStatus.CANCELLED.value] > 0


def test_lich_su_trang_thai_lien_mach_va_khop_trang_thai_cuoi() -> None:
    p = _plan()
    rows = ops_week.status_rows(p)
    last: dict[str, VehicleStatus] = {}
    prev: dict[str, VehicleStatus | None] = {}
    for code, at, status, before in rows:
        assert before == prev.get(code) and status != before and p.window_start <= at <= p.now
        prev[code] = status
        last[code] = status
    assert last[p.scenario["down"]] == VehicleStatus.MAINTENANCE
    assert last[p.scenario["low_battery"]] == VehicleStatus.LOW_BATTERY
    assert last[p.scenario["offline"]] == VehicleStatus.OFFLINE
    assert not IN_REPAIR & set(p.scenario.values())
    # Đợt pin yếu, mất kết nối không trùng Chuyến của chính Xe đó; đợt lẻ tẻ rơi vào ban ngày giờ
    # Việt Nam dù `now` ở UTC.
    for e in p.episodes:
        end = e.end or p.now
        assert not any(
            t["vehicle_code"] == e.code and t["started_at"] < end and t["ended_at"] > e.start
            for t in p.trips
        )
        if e.end is not None:
            assert 8 <= e.start.astimezone(TZ).hour <= 17
    # Cờ cũ hơn ngày cuối đã được xét, sau lúc trả xe; cờ chờ xét chỉ trong ngày cuối.
    last_day = datetime.combine(END, time(), TZ) - timedelta(days=1)
    trips = {t["id"]: t for t in p.trips}
    for tid, (st, reviewed) in p.violations.items():
        t = trips[tid]
        if st is ViolationStatus.PENDING:
            assert t["started_at"] >= last_day and reviewed is None
        else:
            assert t["ended_at"] < reviewed <= p.now


def test_reset_xoa_du_lieu_mau_cu_roi_ghi_lai_vi_khop_so_cai(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        await _seed(sm, seed=1)
        # Bản tin thật (Xe ảo, thiết bị) rơi vào cửa sổ một Chuyến mẫu: `--reset` không được xóa.
        async with sm() as s, s.begin():
            t = (await s.execute(select(Trip).where(Trip.is_seed).limit(1))).scalar_one()
            mid = t.started_at + (t.ended_at - t.started_at) / 2
            real = Telemetry(
                vehicle_id=t.vehicle_id,
                device_ts=mid - timedelta(seconds=1),
                received_at=mid,
                location=WKTElement("POINT(106.7 10.7)", srid=4326),
                speed_kmh=12.0,
                lock_state="unlocked",
                accel_x=0.1,
                accel_y=0.0,
                accel_z=9.7,
                tilt_deg=3.0,
                battery_pct=60,
                events=[],
            )
            s.add(real)
        try:
            await _seed(sm, seed=2)
            conflict = False
        except SeedConflict:
            conflict = True
        out = await _seed(sm, seed=2, reset=True)
        async with sm() as s:

            async def count(model, *where) -> int:
                q = select(func.count()).select_from(model).where(*where)
                return (await s.execute(q)).scalar_one()

            def ledger(col):  # noqa: ANN001, ANN202 - tổng một cột của sổ cái theo Ví
                q = select(func.coalesce(func.sum(col), 0)).where(
                    WalletTxn.user_id == Wallet.user_id
                )
                return q.scalar_subquery()

            got = {
                "trips": await count(Trip, Trip.is_seed),
                "status": await count(VehicleStatusHistory, is_seed_id(VehicleStatusHistory.id)),
                "commands": await count(VehicleCommand, is_seed_id(VehicleCommand.id)),
                "real_kept": await count(Telemetry, Telemetry.id == real.id),
                "bad_balance": await count(
                    Wallet, Wallet.balance != ledger(WalletTxn.balance_delta)
                ),
                "bad_debt": await count(Wallet, Wallet.debt != ledger(WalletTxn.debt_delta)),
            }
        return conflict, out, got

    conflict, out, got = run_db(body)
    assert conflict and out["wiped"] > 0
    # Chỉ còn dữ liệu mẫu của lần chạy mới; Ví khớp sổ cái; bản tin thật còn nguyên.
    assert got == {
        "trips": out["trips"],
        "status": out["vehicle_status_history"],
        "commands": out["vehicle_command"],
        "real_kept": 1,
        "bad_balance": 0,
        "bad_debt": 0,
    }


def test_tham_so_ngoai_tam_bao_loi_truoc_khi_ghi(run_db) -> None:
    async def body(sm):
        errors = []
        for kw in ({"days": 1}, {"end": END - timedelta(days=5)}, {"end": END + timedelta(days=1)}):
            async with sm() as s:
                try:
                    await seed_trips(s, **{"end": END, "days": 7, **kw})
                except ValueError as e:
                    errors.append(str(e))
        return errors

    assert len(run_db(body)) == 3


@pytest.mark.req("FR-53", "FR-15")
def test_chi_tiet_chuyen_nhan_vien_khong_co_cuoc_quan_tri_khop_vi(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        out = await _seed(sm)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s:
            rated = (
                await s.execute(
                    select(Trip)
                    .where(Trip.rating.is_not(None), Trip.comment.is_not(None))
                    .order_by(Trip.started_at)
                    .limit(1)
                )
            ).scalar_one()
            code = await s.scalar(select(Vehicle.code).where(Vehicle.id == rated.vehicle_id))
        # Trình giả lập gửi nhịp "xe đang đỗ" ở nơi khác đúng lúc Chuyến mẫu diễn ra.
        async with sm() as s, s.begin():
            at = rated.started_at + (rated.ended_at - rated.started_at) / 2
            s.add(
                Telemetry(
                    vehicle_id=rated.vehicle_id,
                    device_ts=at,
                    received_at=at,
                    location=WKTElement(f"POINT({PARKED[0]} {PARKED[1]})", srid=4326),
                    speed_kmh=0,
                    lock_state="locked",
                    accel_x=0,
                    accel_y=0.1,
                    accel_z=9.81,
                    tilt_deg=6,
                )
            )
        async with client_for(sm) as c:
            got = {
                "admin": await c.get(f"{TRIPS}/{rated.id}", headers=bearer(admin)),
                "ops": await c.get(f"{TRIPS}/{rated.id}", headers=bearer(ops)),
                "by_code": await c.get(TRIPS, params={"q": code.lower()}, headers=bearer(ops)),
                "page": await c.get(TRIPS, params={"page_size": 10}, headers=bearer(ops)),
            }
        return got, rated, code, out

    got, rated, code, out = run_db(body)
    a = got["admin"].json()
    assert a["rating"] == rated.rating and a["comment"] == rated.comment and a["is_seed"]
    assert a["fare"] == rated.fare == a["charged"] == a["fare_breakdown"]["total"]
    assert a["refunded"] == 0 and len(a["track"]) >= 2 and a["end_station"]
    # Lộ trình Chuyến mẫu không trộn nhịp đỗ của trình giả lập.
    assert list(PARKED) not in a["track"]
    o = got["ops"].json()
    for k in ("fare", "fare_breakdown", "charged", "refunded"):
        assert k not in o
    assert o["track"] == a["track"] and o["renter_email"] == a["renter_email"]
    assert o["renter_email"].endswith(".mau@st.ueh.edu.vn") or o["renter_email"].endswith(
        ".mau@ueh.edu.vn"
    )
    assert {i["vehicle_code"] for i in got["by_code"].json()["items"]} == {code}
    assert got["page"].json()["total"] == out["trips"]
