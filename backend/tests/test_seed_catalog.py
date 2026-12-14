"""Nạp danh mục trên CSDL thật (story 3.1, 4.1).

Đủ số, chạy lại không trùng, phép không gian bằng PostGIS.
"""

import asyncio
import math
from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select, text

from app import cli
from app.core.enums import CampusCode, RenterKind, VehicleStatus, VehicleType
from app.core.errors import AppError
from app.modules.catalog import pricing, repo
from app.modules.catalog.models import Campus, ChargingDock, Station, Tariff, Zone
from app.modules.fleet.models import Vehicle
from app.modules.fleet.service import device_secret, hash_secret
from app.seed import catalog_data as data
from app.seed import osm_data
from app.seed.catalog import seed_all

KEY = "k" * 64
TABLES = (Campus, Station, ChargingDock, Zone, Tariff, Vehicle)


async def _counts(sm) -> dict[str, int]:
    async with sm() as s:
        return {
            t.__tablename__: (await s.execute(select(func.count()).select_from(t))).scalar_one()
            for t in TABLES
        }


def test_nap_du_so_va_chay_lai_khong_trung(run_db) -> None:
    async def body(sm):
        first = await seed_all(sm, KEY)
        c1 = await _counts(sm)
        second = await seed_all(sm, KEY)
        skipped = await seed_all(sm, KEY, if_empty=True)
        return first, c1, second, await _counts(sm), skipped

    first, c1, second, c2, skipped = run_db(body)
    assert c1 == {
        "campus": 3,
        "station": 6,
        "charging_dock": 10,
        "zone": 3,
        "tariff": 6,
        "vehicle": 50,
    }
    assert first["vehicle"] == 50
    assert all(v == 0 for v in second.values())
    assert c2 == c1
    assert skipped is None


def test_xe_theo_co_so_va_loai_khoa_chi_luu_ban_bam(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            rows = (
                await s.execute(
                    select(Campus.code, Vehicle.vehicle_type, func.count())
                    .join(Campus, Campus.id == Vehicle.campus_id)
                    .group_by(Campus.code, Vehicle.vehicle_type)
                )
            ).all()
            v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-01"))).scalar_one()
            return rows, v.device_code, v.device_secret_hash, v.is_simulated

    rows, device_code, stored, simulated = run_db(body)
    per_campus: dict[str, int] = {}
    for campus, _vt, n in rows:
        per_campus[campus] = per_campus.get(campus, 0) + n
    assert per_campus == {"N": 37, "A": 7, "B": 6}
    assert {vt for c, vt, _ in rows if c == "N"} == {t.value for t in VehicleType}
    assert simulated
    assert stored == hash_secret(device_secret(KEY, device_code))
    assert device_secret(KEY, device_code) not in stored


def test_vung_hoat_dong_scooter_trong_khuon_vien_xe_dap_di_ca_tuyen(run_db) -> None:
    # Điểm giữa tuyến B–N, ngoài mọi khuôn viên.
    mid_route = "SRID=4326;POINT(106.655910 10.725573)"

    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            q = text(
                "SELECT vehicle_type, ST_Covers(area, ST_GeogFromText(:p)) FROM zone ORDER BY 1"
            )
            return dict((await s.execute(q, {"p": mid_route})).all())

    covers = run_db(body)
    assert covers == {"bike": True, "e_bike": True, "e_scooter": False}


def _distance_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Tính tay khoảng cách ngắn (equirectangular), đủ chính xác ở vài trăm mét."""
    lat = math.radians((a[1] + b[1]) / 2)
    dx = math.radians(b[0] - a[0]) * math.cos(lat) * 6_378_137
    dy = math.radians(b[1] - a[1]) * 6_356_752
    return math.hypot(dx, dy)


def test_bai_gan_nhat_va_trong_ban_kinh(run_db) -> None:
    n = data.CAMPUS_CENTERS[data.CampusCode.N]
    spec = {x.name: x for x in data.STATIONS if x.campus is data.CampusCode.N}
    gd = spec["Bãi giảng đường"]
    # Điểm dò cách tâm mỗi bãi 10 m về phía bắc.
    probes = [
        (data.offset(n, x.x, x.z - 10), name, data.offset(n, x.x, x.z)) for name, x in spec.items()
    ]
    near = data.offset(n, gd.x, gd.z - 10)  # cách 10 m, trong bán kính
    far = data.offset(n, gd.x, gd.z - (gd.radius_m + 5))  # ngoài bán kính 5 m

    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            nearest = [await repo.nearest_station(s, *p) for p, _, _ in probes]
            sid = (
                await s.execute(select(Station.id).where(Station.name == "Bãi giảng đường"))
            ).scalar_one()
            inside = await repo.within_station(s, sid, *near)
            outside = await repo.within_station(s, sid, *far)
            return nearest, inside, outside

    nearest, inside, outside = run_db(body)
    for (point, name, center), got in zip(probes, nearest, strict=True):
        assert got is not None and got.name == name
        assert abs(got.distance_m - _distance_m(point, center)) < 1
    assert inside is True
    assert outside is False


def test_chon_bang_gia_dong_gan_nhat_khong_sau_thoi_diem(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            s.add(
                Tariff(
                    renter_kind="student",
                    vehicle_type="e_scooter",
                    unlock_fee=3000,
                    per_minute=600,
                    per_km=1100,
                    effective_from=datetime(2026, 12, 1, tzinfo=UTC),
                )
            )
        async with sm() as s:
            nov = await pricing.select_tariff(
                s, RenterKind.STUDENT, VehicleType.E_SCOOTER, datetime(2026, 11, 15, tzinfo=UTC)
            )
            dec = await pricing.select_tariff(
                s, RenterKind.STUDENT, VehicleType.E_SCOOTER, datetime(2026, 12, 2, tzinfo=UTC)
            )
            current = await pricing.current_tariffs(s, datetime(2026, 11, 15, tzinfo=UTC))
            with pytest.raises(AppError) as info:
                await pricing.select_tariff(
                    s, RenterKind.STUDENT, VehicleType.BIKE, datetime(2025, 1, 1, tzinfo=UTC)
                )
            return nov.unlock_fee, dec.unlock_fee, len(current), info.value

    nov, dec, n_current, err = run_db(body)
    assert (nov, dec) == (2000, 3000)
    assert n_current == 6
    assert (err.status_code, err.code) == (404, "TARIFF_NOT_FOUND")


# --- Story 3.7: Bãi ký túc xá, ranh Cơ sở N phía nam, mã xe theo kịch bản trang mở đầu ---

ES, EB, BK = VehicleType.E_SCOOTER.value, VehicleType.E_BIKE.value, VehicleType.BIKE.value


async def _vehicles(sm) -> dict[str, tuple]:
    async with sm() as s:
        q = text(
            "SELECT v.code, v.vehicle_type, s.name, v.status, v.battery_pct, "
            "ST_X(v.last_location::geometry), ST_Y(v.last_location::geometry), "
            "v.device_code, v.qr_token "
            "FROM vehicle v LEFT JOIN station s ON s.id = v.station_id"
        )
        return {r[0]: tuple(r[1:]) for r in (await s.execute(q)).all()}


def test_co_so_n_bon_bai_ma_xe_theo_kich_ban(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        return await _vehicles(sm)

    v = run_db(body)
    mix: dict[str, dict[str, int]] = {}
    for code, (vt, st, *_rest) in v.items():
        if code.startswith("N-"):
            mix.setdefault(st, {}).setdefault(vt, 0)
            mix[st][vt] += 1
    assert mix == {
        "Bãi ký túc xá": {ES: 5, EB: 2, BK: 1},
        "Bãi giảng đường": {ES: 4, EB: 3, BK: 3},
        "Bãi tòa N1": {ES: 3, EB: 4, BK: 3},
        "Bãi quảng trường": {ES: 3, EB: 3, BK: 3},
    }
    for code in ("N-01", "N-02", "N-03", "N-04", "N-05"):
        assert v[code][:2] == (ES, "Bãi ký túc xá"), code
    assert v["N-07"][:2] == (EB, "Bãi ký túc xá")
    assert v["N-08"][:2] == (BK, "Bãi ký túc xá")
    assert v["N-12"][:2] == (EB, "Bãi quảng trường")
    # Trạng thái và pin cố định của bộ số trang mở đầu.
    status = {c: (v[c][0], v[c][2], v[c][3]) for c in data.STATUS_OVERRIDES}
    assert status == {
        "N-03": (ES, VehicleStatus.LOW_BATTERY.value, 14),
        "N-04": (ES, VehicleStatus.AVAILABLE.value, 57),
        "N-05": (ES, VehicleStatus.AVAILABLE.value, 82),
        "N-07": (EB, VehicleStatus.AVAILABLE.value, 76),
        "N-12": (EB, VehicleStatus.AVAILABLE.value, 82),
        "N-29": (ES, VehicleStatus.LOW_BATTERY.value, 17),
        "N-36": (BK, VehicleStatus.MAINTENANCE.value, 100),
    }
    assert v["N-29"][1] == v["N-36"][1] == "Bãi tòa N1"


# Giữa cầu qua rạch (hệ cảnh x 0, z 157) và một điểm ruộng phía nam ký túc xá (x 117,5, z 307,2).
MID_BRIDGE = "POINT(106.640577 10.704596)"
# Điểm giữa tuyến B–N, ngoài mọi khuôn viên (như test vùng hoạt động xe đạp ở trên).
MID_ROUTE_BN = "POINT(106.655910 10.725573)"
SOUTH_FIELD = "POINT(106.641652 10.703238)"


def test_vung_scooter_gom_cau_khong_gom_ruong_phia_nam(run_db) -> None:
    ktx = next(s for s in data.STATIONS if s.name == "Bãi ký túc xá")
    lon, lat = data.offset(data.CAMPUS_CENTERS[CampusCode.N], ktx.x, ktx.z)

    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            q = text(
                "SELECT ST_Covers(area, ST_GeogFromText(:p)) FROM zone WHERE vehicle_type = :t"
            )
            return {
                name: (await s.execute(q, {"p": p, "t": ES})).scalar_one()
                for name, p in (
                    ("cau", MID_BRIDGE),
                    ("ruong", SOUTH_FIELD),
                    ("bai_ktx", f"POINT({lon} {lat})"),
                )
            }

    assert run_db(body) == {"cau": True, "ruong": False, "bai_ktx": True}


# Dữ liệu nạp trước story 3.7 (bản đợt D, 29/11/2026): ba bãi đo theo mặt bằng còn lệch 63 m.
_N_OLD_FLYCAM = [(106.640052, 10.704439), (106.640543, 10.704826)]
OLD_STATIONS = [
    data.StationSpec(
        CampusCode.N,
        "Bãi giảng đường",
        4.4,
        29.2,
        30,
        20,
        2,
        {VehicleType.E_SCOOTER: 6, VehicleType.E_BIKE: 4, VehicleType.BIKE: 4},
        ((21.1, -14.1), (-18.5, 17.4)),
        data.PLAN_AXIS,
        52.0,
    ),
    data.StationSpec(
        CampusCode.N,
        "Bãi tòa N1",
        -70.6,
        89.8,
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 4, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
        ((5.7, -3.2), (2.9, -1.0)),
        data.PLAN_AXIS,
        14.0,
    ),
    data.StationSpec(
        CampusCode.N,
        "Bãi quảng trường",
        -83.4,
        50.2,
        15,
        16,
        2,
        {VehicleType.E_SCOOTER: 5, VehicleType.E_BIKE: 4, VehicleType.BIKE: 3},
        ((8.9, -4.8), (6.2, -2.6)),
        data.PLAN_AXIS,
        20.0,
    ),
    *[s for s in data.STATIONS if s.campus is not CampusCode.N],
]
OLD_OVERRIDES = {
    "N-03": (VehicleStatus.LOW_BATTERY, 14),
    "N-05": (VehicleStatus.AVAILABLE, 82),
    "N-17": (VehicleStatus.LOW_BATTERY, 17),
    "N-23": (VehicleStatus.MAINTENANCE, 100),
}


def test_dong_bo_csdl_nap_truoc_3_7_khop_lan_nap_moi(run_db, monkeypatch) -> None:
    from app.seed.catalog import vehicle_plan

    new_ring = osm_data.CAMPUS_BOUNDARY["N"]
    # Ranh cũ: 4 đỉnh OSM đầu, hai đỉnh flycam chưa dời, rồi phần OSM còn lại (bỏ 15 đỉnh của
    # story 3.7).
    old_ring = [*new_ring[:4], *_N_OLD_FLYCAM, *new_ring[19:]]
    # Chỗ cắt đúng là hai đỉnh flycam đã dời: sửa ranh mà quên chỗ cắt thì test báo ở đây.
    assert (new_ring[4], new_ring[18]) == ((106.640454, 10.704846), (106.640945, 10.705233))

    async def body(sm):
        with monkeypatch.context() as m:
            m.setitem(osm_data.CAMPUS_BOUNDARY, "N", old_ring)
            m.setattr(data, "STATIONS", OLD_STATIONS)
            m.setattr(data, "STATUS_OVERRIDES", OLD_OVERRIDES)
            await seed_all(sm, KEY)
        before = await _vehicles(sm)
        c_old = await _counts(sm)
        first = await seed_all(sm, KEY, sync=True)
        second = await seed_all(sm, KEY, sync=True)
        after = await _vehicles(sm)
        async with sm() as s:
            plan = await vehicle_plan(s)
            names = dict((await s.execute(text("SELECT id, name FROM station"))).all())
            docks = (
                await s.execute(
                    text(
                        "SELECT d.code, s.name, "
                        "ST_X(d.location::geometry), ST_Y(d.location::geometry) "
                        "FROM charging_dock d JOIN station s ON s.id = d.station_id ORDER BY d.code"
                    )
                )
            ).all()
            q = text(
                "SELECT ST_Covers(area, ST_GeogFromText(:p)) FROM zone WHERE vehicle_type = :t"
            )
            covers = (
                (await s.execute(q, {"p": MID_BRIDGE, "t": ES})).scalar_one(),
                (await s.execute(q, {"p": SOUTH_FIELD, "t": ES})).scalar_one(),
                (await s.execute(q, {"p": MID_BRIDGE, "t": EB})).scalar_one(),
                (await s.execute(q, {"p": MID_ROUTE_BN, "t": EB})).scalar_one(),
                (await s.execute(q, {"p": MID_ROUTE_BN, "t": BK})).scalar_one(),
            )
            stations = (
                await s.execute(
                    text(
                        "SELECT name, ST_X(location::geometry), ST_Y(location::geometry), "
                        "radius_m, capacity FROM station"
                    )
                )
            ).all()
            ring_ok = (
                await s.execute(
                    text(
                        "SELECT ST_Equals(boundary::geometry, ST_GeomFromText(:w, 4326)) "
                        "FROM campus WHERE code = 'N'"
                    ),
                    {
                        "w": "POLYGON(("
                        + ", ".join(f"{x} {y}" for x, y in [*new_ring, new_ring[0]])
                        + "))"
                    },
                )
            ).scalar_one()
        return (
            before, c_old, first, second, after, plan, names, docks, covers, await _counts(sm),
            stations, ring_ok,
        )  # fmt: skip

    (
        before, c_old, first, second, after, plan, names, docks, covers, c_new, stations, ring_ok,
    ) = run_db(body)  # fmt: skip
    assert c_old["station"] == 5 and c_old["charging_dock"] == 8
    # Lần đầu: thêm Bãi ký túc xá và hai Dock, không thêm xe; ranh, ba bãi cũ, vùng và xe đổi theo.
    assert (first["station"], first["charging_dock"], first["vehicle"]) == (1, 2, 0)
    assert first["campus_doi"] == 1 and first["station_doi"] == 3 and first["zone_doi"] == 3

    # Số xe đổi đúng bằng số xe có dữ liệu khác lần nạp cũ: cả 37 xe N, và vài xe A, B đổi pin vì
    # thứ tự loại xe ở N đổi nên dãy ngẫu nhiên tới A, B lệch đi (vị trí A, B giữ nguyên).
    def differs(p) -> bool:
        vt, st, status, battery, lon, lat = before[p.code][:6]
        return (vt, st, status, battery) != (
            p.vehicle_type.value,
            names[p.station_id],
            p.status.value,
            p.battery_pct,
        ) or max(abs(lon - p.position[0]), abs(lat - p.position[1])) > 1e-9

    moved = [p.code for p in plan if differs(p)]
    assert sum(c.startswith("N-") for c in moved) == 37
    assert first["charging_dock_doi"] == 6 and first["vehicle_doi"] == len(moved)
    # Lần hai: không thêm, không đổi gì.
    assert all(v == 0 for v in second.values()), second
    assert c_new == {**c_old, "station": 6, "charging_dock": 10}
    # Xe theo mã khớp đúng danh sách nạp mới; mã thiết bị, mã QR giữ như trước.
    assert len(plan) == len(after) == 50
    for p in plan:
        vt, st, status, battery, lon, lat, dev, qr = after[p.code]
        assert (vt, st, status, battery) == (
            p.vehicle_type.value,
            names[p.station_id],
            p.status.value,
            p.battery_pct,
        ), p.code
        assert abs(lon - p.position[0]) < 1e-9 and abs(lat - p.position[1]) < 1e-9, p.code
        if p.code in before:
            assert (dev, qr) == before[p.code][6:], p.code
    # Dock theo mã thuộc đúng bãi và đúng vị trí của lần nạp mới.
    from app.seed.catalog import catalog_seed

    expected = []
    n_no: dict[CampusCode, int] = {}
    for st in catalog_seed().stations:
        for pos in st.docks:
            n_no[st.campus] = n_no.get(st.campus, 0) + 1
            expected.append((f"D-{st.campus.value}-{n_no[st.campus]:02d}", st.name, *pos))
    assert len(docks) == len(expected)
    for got, exp in zip(docks, sorted(expected), strict=True):
        assert got[:2] == exp[:2]
        assert abs(got[2] - exp[2]) < 1e-9 and abs(got[3] - exp[3]) < 1e-9
    assert covers == (True, False, True, True, True)
    # Bãi xe (vị trí, bán kính, sức chứa) và ranh Cơ sở N đúng như lần nạp mới.
    got = {n: (x, y, r, c) for n, x, y, r, c in stations}
    assert len(got) == len(catalog_seed().stations)
    for st in catalog_seed().stations:
        x, y, r, c = got[st.name]
        assert abs(x - st.center[0]) < 1e-9 and abs(y - st.center[1]) < 1e-9, st.name
        assert (r, c) == (st.radius_m, st.capacity), st.name
    assert ring_ok


def test_nap_thuong_tren_csdl_cu_bi_chan_khoi_dong_chi_nhac(run_db, monkeypatch, caplog) -> None:
    # Nạp thường chỉ thêm dòng thiếu. Trên CSDL trước 3.7 nó sẽ tạo Bãi ký túc xá không Dock, không
    # xe, và gắn D-N-07, 08 vào Bãi tòa N1. Lệnh phải dừng, không ghi gì; lúc api khởi động
    # (--if-empty) thì chỉ nhắc chạy --sync.
    from app.seed.catalog import StaleSeedError

    async def body(sm):
        with monkeypatch.context() as m:
            m.setattr(data, "STATIONS", OLD_STATIONS)
            m.setattr(data, "STATUS_OVERRIDES", OLD_OVERRIDES)
            await seed_all(sm, KEY)
        c_old = await _counts(sm)
        with pytest.raises(StaleSeedError, match="--sync"):
            await seed_all(sm, KEY)
        c_after = await _counts(sm)
        with caplog.at_level("WARNING"):
            skipped = await seed_all(sm, KEY, if_empty=True)
        return c_old, c_after, skipped

    c_old, c_after, skipped = run_db(body)
    assert c_after == c_old
    assert skipped is None
    assert "--sync" in caplog.text


def test_co_sync_cung_if_empty_bi_tu_choi(capsys: pytest.CaptureFixture[str]) -> None:
    # Hai chế độ loại trừ nhau: argparse báo lỗi, thoát mã khác 0, không đụng CSDL.
    with pytest.raises(SystemExit) as exc:
        cli.main(["seed-catalog", "--sync", "--if-empty"])
    assert exc.value.code != 0
    assert "not allowed with argument" in capsys.readouterr().err


def test_seed_all_tu_choi_sync_cung_if_empty() -> None:
    # Lớp dưới cũng chặn, phòng khi gọi seed_all trực tiếp (không qua CLI); chặn trước khi mở phiên.
    with pytest.raises(ValueError):
        asyncio.run(seed_all(None, KEY, if_empty=True, sync=True))  # type: ignore[arg-type]
