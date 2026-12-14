"""Story 5.12 (màn QT-30, AD-30): dữ liệu cho màn điều khiển Trình giả lập — tuyến lưu sẵn cho
kịch bản chạy theo tuyến, lọc Xe ảo; chỉ Quản trị viên (`simulator.control`)."""

from authutil import bearer, client_for, make_user
from sqlalchemy import update

from app.core.enums import UserRole
from app.modules.fleet.models import Vehicle
from app.seed.catalog import seed_all

KEY = "k" * 64


def test_tuyen_luu_san_va_loc_xe_gia_lap_chi_quan_tri_vien(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with sm() as s, s.begin():
            await s.execute(
                update(Vehicle).where(Vehicle.code == "N-01").values(is_simulated=False)
            )
        async with client_for(sm) as c:
            routes = await c.get("/api/v1/staff/sim/routes", headers=bearer(admin))
            ops_routes = await c.get("/api/v1/staff/sim/routes", headers=bearer(ops))
            sims = await c.get(
                "/api/v1/staff/vehicles",
                params={"simulated": "true", "page_size": 50},
                headers=bearer(admin),
            )
            real = await c.get(
                "/api/v1/staff/vehicles", params={"simulated": "false"}, headers=bearer(admin)
            )
        return routes, ops_routes, sims, real

    routes, ops_routes, sims, real = run_db(body)
    assert ops_routes.status_code == 403
    rows = routes.json()
    names = {r["name"] for r in rows}
    assert {"n-n1-giang-duong", "a-b", "b-vong"} <= names
    ab = next(r for r in rows if r["name"] == "a-b")
    assert ab["campus"] == "*" and ab["from_campus"] == "A" and "e_scooter" not in ab["types"]
    assert all(r["length_m"] > 0 and r["from_station"] and r["to_station"] for r in rows)
    assert "points" not in routes.text
    assert [v["code"] for v in real.json()["items"]] == ["N-01"]
    assert all(v["is_simulated"] for v in sims.json()["items"])
    assert "N-01" not in {v["code"] for v in sims.json()["items"]}
