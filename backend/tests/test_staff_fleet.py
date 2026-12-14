"""Story 5.1 phần 5.2 (FR-22, NFR-07, NFR-09): ảnh chụp toàn đội cho bản đồ đội xe 2D."""

import time

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, update

from app.core.enums import UserRole
from app.modules.fleet.models import Vehicle
from app.seed.catalog import seed_all

FLEET = "/api/v1/staff/fleet"
KEY = "k" * 64
SECRET_FIELDS = ("device_code", "qr_token", "device_secret_hash")


@pytest.mark.req("FR-22", "NFR-09")
def test_anh_chup_toan_doi_moi_trang_thai_va_quyen(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        renter = await make_user(sm, "sv@st.ueh.edu.vn", UserRole.RENTER)
        async with sm() as s, s.begin():
            # Một xe đang chạy rời bãi: không tính vào số đang đỗ.
            await s.execute(update(Vehicle).where(Vehicle.code == "N-01").values(status="in_trip"))
            await s.execute(update(Vehicle).where(Vehicle.code == "N-02").values(status="offline"))
        async with client_for(sm) as c:
            as_ops = await c.get(FLEET, headers=bearer(ops))
            as_admin = await c.get(FLEET, headers=bearer(admin))
            as_renter = await c.get(FLEET, headers=bearer(renter))
            anon = await c.get(FLEET)
        return as_ops, as_admin, as_renter, anon

    as_ops, as_admin, as_renter, anon = run_db(body)
    assert as_ops.status_code == 200 and as_admin.status_code == 200
    assert as_renter.status_code == 403 and anon.status_code == 401
    data = as_ops.json()
    # Mọi Xe, kể cả không cho thuê được (pin yếu, bảo trì, đang chạy, mất kết nối).
    assert len(data["vehicles"]) == 50
    statuses = {v["status"] for v in data["vehicles"]}
    assert {"available", "in_trip", "offline", "low_battery", "maintenance"} <= statuses
    n01 = next(v for v in data["vehicles"] if v["code"] == "N-01")
    assert n01["campus"] == "N" and n01["lon"] is not None and n01["vehicle_type"] == "e_scooter"
    for field in SECRET_FIELDS:
        assert field not in as_ops.text
    ktx = next(s for s in data["stations"] if s["name"] == "Bãi ký túc xá")
    # 8 xe nạp sẵn ở Bãi ký túc xá, N-01 đang chạy nên còn 7 đang đỗ.
    assert (ktx["parked"], ktx["capacity"]) == (7, 16)
    assert sum(s["parked"] for s in data["stations"]) == 49


@pytest.mark.req("FR-22", "NFR-07")
def test_doi_trang_thai_va_vi_tri_hien_ngay_o_lan_hoi_ke_tiep(run_db) -> None:
    """Bản đồ hỏi lại mỗi 5 giây: dữ liệu mới phải có ngay ở lần hỏi kế tiếp (độ trễ ghi lại)."""

    async def body(sm):
        await seed_all(sm, KEY)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            before = await c.get(FLEET, headers=bearer(ops))
            code = next(v["code"] for v in before.json()["vehicles"] if v["status"] == "available")
            async with sm() as s, s.begin():
                await s.execute(
                    update(Vehicle)
                    .where(Vehicle.code == code)
                    .values(
                        status="low_battery",
                        last_location=func.ST_GeogFromText("POINT(106.6401 10.7051)"),
                    )
                )
            started = time.perf_counter()
            after = await c.get(FLEET, headers=bearer(ops))
            latency = time.perf_counter() - started
        return code, before, after, latency

    code, before, after, latency = run_db(body)
    old = next(v for v in before.json()["vehicles"] if v["code"] == code)
    new = next(v for v in after.json()["vehicles"] if v["code"] == code)
    assert old["status"] == "available" and new["status"] == "low_battery"
    assert (round(new["lon"], 4), round(new["lat"], 4)) == (106.6401, 10.7051)
    # Hỏi lại 5 giây một lần + thời gian trả lời: dưới 10 giây (NFR-07).
    print(f"do tre tra loi /staff/fleet: {latency * 1000:.0f} ms")
    assert 5 + latency < 10
