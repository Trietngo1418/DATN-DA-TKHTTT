"""Tuyến chạy của Xe ảo sinh từ dữ liệu nạp (story 3.4): tệp đã commit khớp, scooter điện không
ra khỏi khuôn viên, bãi nào cũng có tuyến xuất phát."""

import json
from pathlib import Path

from app.seed import catalog_data as data
from app.seed.sim_routes import campus_points_inside, distance_m, sim_routes

COMMITTED = Path(__file__).resolve().parents[2] / "simulator" / "sim" / "routes" / "routes.json"


def test_tep_tuyen_da_commit_khop_du_lieu_nap() -> None:
    assert json.loads(COMMITTED.read_text(encoding="utf-8")) == sim_routes()


def test_tuyen_trong_co_so_nam_trong_ranh_gioi_tuyen_lien_co_so_chi_cho_xe_dap() -> None:
    for r in sim_routes()["routes"]:
        if r["campus"] == "*":
            assert "e_scooter" not in r["types"], r["name"]
        else:
            assert campus_points_inside(r), r["name"]


def test_moi_bai_co_tuyen_xuat_phat_va_tuyen_bat_dau_ket_thuc_o_tam_bai() -> None:
    routes = sim_routes()["routes"]
    starts = {r["from"] for r in routes}
    assert starts == {s.name for s in data.STATIONS}
    centers = {s.name: s for s in data.STATIONS}
    names = [r["name"] for r in routes]
    assert len(names) == len(set(names))
    for r in routes:
        assert r["from"] in centers and r["to"] in centers
        assert r["length_m"] > 0
    # Chuyến sáng của UJ-2: ký túc xá → giảng đường qua cầu, vài trăm mét.
    ktx = next(r for r in routes if r["name"] == "n-ktx-giang-duong")
    assert 200 < ktx["length_m"] < 400
    assert distance_m(tuple(ktx["points"][0]), tuple(ktx["points"][-1])) > 150
