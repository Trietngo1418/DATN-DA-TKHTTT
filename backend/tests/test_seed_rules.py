"""Luật đi kèm dữ liệu nạp sẵn: vị trí trong khuôn viên, Bảng giá bất biến, khóa chỉ đòi khi cần."""

from datetime import UTC, datetime

import pytest
from sqlalchemy import select, text, update
from sqlalchemy.exc import DBAPIError

from app.core.config import get_settings
from app.core.errors import AppError
from app.modules.catalog import repo
from app.modules.catalog.models import Station, Tariff
from app.seed.catalog import seed_all

KEY = "k" * 64


def test_moi_xe_va_dock_nam_trong_ranh_gioi_co_so(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            outside_vehicles = (
                (
                    await s.execute(
                        text(
                            "SELECT v.code FROM vehicle v JOIN campus c ON c.id = v.campus_id "
                            "WHERE NOT ST_Covers(c.boundary, v.last_location)"
                        )
                    )
                )
                .scalars()
                .all()
            )
            outside_docks = (
                (
                    await s.execute(
                        text(
                            "SELECT d.code FROM charging_dock d"
                            " JOIN station s ON s.id = d.station_id "
                            "JOIN campus c ON c.id = s.campus_id "
                            "WHERE NOT ST_Covers(c.boundary, d.location)"
                        )
                    )
                )
                .scalars()
                .all()
            )
            return outside_vehicles, outside_docks

    vehicles, docks = run_db(body)
    assert vehicles == []
    assert docks == []


def test_bang_gia_da_hieu_luc_khong_sua_khong_xoa_duoc_dong_tuong_lai_thi_duoc(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        with pytest.raises(DBAPIError) as info:
            async with sm() as s, s.begin():
                await s.execute(update(Tariff).values(unlock_fee=9999))
        async with sm() as s, s.begin():
            future = Tariff(
                renter_kind="staff",
                vehicle_type="bike",
                unlock_fee=700,
                per_minute=150,
                per_km=300,
                effective_from=datetime(2099, 1, 1, tzinfo=UTC),
            )
            s.add(future)
        async with sm() as s, s.begin():
            await s.execute(update(Tariff).where(Tariff.id == future.id).values(unlock_fee=800))
        async with sm() as s:
            changed = (
                await s.execute(select(Tariff.unlock_fee).where(Tariff.id == future.id))
            ).scalar_one()
        return str(info.value), changed

    message, changed = run_db(body)
    assert "immutable" in message
    assert changed == 800


def test_if_empty_tren_csdl_da_co_du_lieu_khong_doi_khoa(run_db) -> None:
    def no_key() -> str:
        raise RuntimeError("không được đòi khóa khi không nạp")

    async def body(sm):
        await seed_all(sm, KEY)
        return await seed_all(sm, no_key, if_empty=True)

    assert run_db(body) is None


def test_khoa_mau_bi_tu_choi(monkeypatch) -> None:
    for bad in ("doi-khoa-nay", "a" * 63, "Z" * 64):
        monkeypatch.setenv("SIM_PROVISION_KEY", bad)
        get_settings.cache_clear()
        with pytest.raises(RuntimeError):
            get_settings().require_sim_provision_key()
    monkeypatch.setenv("SIM_PROVISION_KEY", "0123456789abcdef" * 4)
    get_settings.cache_clear()
    assert get_settings().require_sim_provision_key() == "0123456789abcdef" * 4
    monkeypatch.delenv("SIM_PROVISION_KEY")
    get_settings.cache_clear()


def test_toa_do_hong_va_bai_khong_co(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            with pytest.raises(AppError) as bad:
                await repo.nearest_station(s, float("nan"), 10.7)
            sid = (await s.execute(select(Station.id).limit(1))).scalar_one()
            import uuid

            with pytest.raises(AppError) as missing:
                await repo.within_station(s, uuid.uuid4(), 106.64, 10.70)
            ok = await repo.within_station(s, sid, 106.64, 10.70)
        return bad.value.code, missing.value.code, ok

    bad, missing, ok = run_db(body)
    assert (bad, missing) == ("BAD_COORDINATES", "STATION_NOT_FOUND")
    assert ok in (True, False)
