"""Story 6.3 (FR-35, AD-13): Bảng giá có ngày hiệu lực, dòng đã hiệu lực bất biến, có nhật ký.

Phần quyền (Nhân viên vận hành bị 403) kiểm ở router sau khi có ma trận quyền (story 2.1).
"""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app.core.audit import AuditLog
from app.core.enums import RenterKind, VehicleType
from app.core.errors import AppError
from app.modules.catalog import tariffs
from app.modules.catalog.pricing import compute_fare, select_tariff
from app.modules.catalog.schemas import TariffIn, TariffPatch

pytestmark = pytest.mark.req("FR-35")

# Trigger của bảng tariff so `effective_from` với giờ thật của CSDL, nên đồng hồ giả phải đứng
# sau giờ thật: dòng "chưa hiệu lực" theo app cũng chưa hiệu lực theo CSDL.
NOW = datetime(2030, 1, 1, tzinfo=UTC)
SV, SCOOTER, BIKE = RenterKind("student"), VehicleType("e_scooter"), VehicleType("bike")


def _row(vt=SCOOTER, *, days=10, unlock=3000, per_minute=600, per_km=1200) -> TariffIn:
    return TariffIn(
        renter_kind=SV,
        vehicle_type=vt,
        unlock_fee=unlock,
        per_minute=per_minute,
        per_km=per_km,
        effective_from=NOW + timedelta(days=days),
    )


@pytest.fixture
def fake_clock(fake_clock):
    fake_clock.advance(NOW - fake_clock())
    return fake_clock


def _fields(err: AppError) -> list[str]:
    return [f["loc"][-1] for f in err.details["fields"]]


def test_gia_am_bi_tu_choi_tai_o() -> None:
    with pytest.raises(ValueError) as exc:
        TariffIn(**{**_row().model_dump(), "per_km": -1})
    assert exc.value.errors()[0]["loc"] == ("per_km",)


def test_them_dong_tuong_lai_ghi_nhat_ky_ngay_qua_khu_bi_tu_choi(run_db, fake_clock) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            row = await tariffs.create_tariff(s, None, _row())
            with pytest.raises(AppError) as past:
                await tariffs.create_tariff(s, None, _row(days=-1))
            logs = (await s.execute(select(AuditLog))).scalars().all()
            return row, past.value, logs

    row, past, logs = run_db(body)
    assert row.per_km == 1200 and tariffs.admin_out(row).locked is False
    assert past.status_code == 422 and _fields(past) == ["effective_from"]
    assert [(log.action, log.old_value, log.new_value["per_km"]) for log in logs] == [
        ("tariff.create", None, 1200)
    ]


def test_trung_moc_hieu_luc_bao_409(run_db, fake_clock) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await tariffs.create_tariff(s, None, _row())
            with pytest.raises(AppError) as dup:
                await tariffs.create_tariff(s, None, _row())
            # Giao dịch vẫn dùng tiếp được sau lỗi trùng.
            return dup.value, len(await tariffs.list_tariffs(s))

    dup, n = run_db(body)
    assert (dup.code, dup.status_code, n) == ("TARIFF_DUPLICATE", 409, 1)


def test_dong_chua_hieu_luc_sua_xoa_duoc_da_hieu_luc_thi_bat_bien(run_db, fake_clock) -> None:
    async def setup(sm):
        async with sm() as s, s.begin():
            a = await tariffs.create_tariff(s, None, _row(days=5))
            b = await tariffs.create_tariff(s, None, _row(BIKE, days=5))
            return a.id, b.id

    a_id, b_id = run_db(setup)

    async def edit(sm):
        async with sm() as s, s.begin():
            row = await tariffs.update_tariff(s, None, a_id, TariffPatch(per_km=1500))
            await tariffs.delete_tariff(s, None, b_id)
            logs = (await s.execute(select(AuditLog).order_by(AuditLog.at))).scalars().all()
            return row.per_km, [(x.action, (x.old_value or {}).get("per_km")) for x in logs]

    per_km, logs = run_db(edit)
    assert per_km == 1500
    assert logs[-2:] == [("tariff.update", 1200), ("tariff.delete", 1200)]

    fake_clock.advance(timedelta(days=6))

    async def locked(sm):
        async with sm() as s, s.begin():
            errs = []
            for call in (
                tariffs.update_tariff(s, None, a_id, TariffPatch(per_km=1)),
                tariffs.delete_tariff(s, None, a_id),
            ):
                with pytest.raises(AppError) as e:
                    await call
                errs.append((e.value.code, e.value.status_code))
            return errs, tariffs.admin_out(await s.get(tariffs.Tariff, a_id)).locked

    errs, is_locked = run_db(locked)
    assert errs == [("TARIFF_IMMUTABLE", 409)] * 2 and is_locked


def test_chuyen_truoc_giu_gia_cu_chuyen_sau_tinh_gia_moi(run_db, fake_clock) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await tariffs.create_tariff(
                s, None, _row(days=1, unlock=2000, per_minute=500, per_km=1000)
            )
            await tariffs.create_tariff(
                s, None, _row(BIKE, days=1, unlock=1000, per_minute=200, per_km=500)
            )
            await tariffs.create_tariff(
                s, None, _row(days=30, unlock=3000, per_minute=600, per_km=1200)
            )
        at_old, at_new = NOW + timedelta(days=2), NOW + timedelta(days=31)
        async with sm() as s:
            old = await select_tariff(s, SV, SCOOTER, at_old)
            new = await select_tariff(s, SV, SCOOTER, at_new)
            bike = await select_tariff(s, SV, BIKE, at_new)
        trip = {"seconds": 10 * 60, "billed_m": 2000}
        return [compute_fare(t, **trip).total for t in (old, new, bike)]

    old, new, bike = run_db(body)
    assert (old, new, bike) == (2000 + 5000 + 2000, 3000 + 6000 + 2400, 1000 + 2000 + 1000)
    assert bike != new


def test_api_quan_tri_vien_them_sua_xoa_van_hanh_chi_xem(run_db) -> None:
    # Giờ thật: JWT ký theo đồng hồ của app, đồng hồ giả năm 2030 làm token "chưa tới hạn".
    from authutil import bearer, client_for, make_user

    from app.core.enums import UserRole

    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole("admin"))
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole("operator"))
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        payload = {
            **_row().model_dump(mode="json"),
            "effective_from": (datetime.now(UTC) + timedelta(days=10)).isoformat(),
        }
        async with client_for(sm) as c:
            denied = await c.post("/api/v1/staff/tariffs", json=payload, headers=bearer(ops))
            created = await c.post("/api/v1/staff/tariffs", json=payload, headers=bearer(admin))
            assert created.status_code == 201, created.text
            tid = created.json()["id"]
            bad = await c.post(
                "/api/v1/staff/tariffs",
                json={**payload, "per_minute": -5},
                headers=bearer(admin),
            )
            patched = await c.patch(
                f"/api/v1/staff/tariffs/{tid}", json={"per_km": 1300}, headers=bearer(admin)
            )
            seen = await c.get("/api/v1/staff/tariffs", headers=bearer(ops))
            renter_view = await c.get("/api/v1/staff/tariffs", headers=bearer(renter))
            gone = await c.delete(f"/api/v1/staff/tariffs/{tid}", headers=bearer(admin))
        return denied, created, bad, patched, seen, renter_view, gone

    denied, created, bad, patched, seen, renter_view, gone = run_db(body)
    assert denied.status_code == 403
    assert created.status_code == 201 and created.json()["locked"] is False
    assert bad.status_code == 422
    assert [f["loc"][-1] for f in bad.json()["error"]["details"]["fields"]] == ["per_minute"]
    assert patched.status_code == 200 and patched.json()["per_km"] == 1300
    assert seen.status_code == 200 and [r["per_km"] for r in seen.json()] == [1300]
    assert renter_view.status_code == 403
    assert gone.status_code == 200 and gone.json()["id"] == created.json()["id"]
