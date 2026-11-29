"""Nạp danh mục trên CSDL thật (story 3.1, 4.1).

Đủ số, chạy lại không trùng, phép không gian bằng PostGIS.
"""

import math
from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select, text

from app.core.enums import RenterKind, VehicleType
from app.core.errors import AppError
from app.modules.catalog import pricing, repo
from app.modules.catalog.models import Campus, ChargingDock, Station, Tariff, Zone
from app.modules.fleet.models import Vehicle
from app.modules.fleet.service import device_secret, hash_secret
from app.seed import catalog_data as data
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
        "station": 5,
        "charging_dock": 8,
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
