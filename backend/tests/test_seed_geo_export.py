"""Lệnh export-seed-geo (story 13.4): JSON bãi và Dock khớp đúng CSDL sau khi nạp, và tệp
`tools/models/data/catalog-n.json` đã commit (mô hình campus-n đọc tệp này) khớp dữ liệu nạp."""

import json
import math
from pathlib import Path

from sqlalchemy import text

from app.cli import main
from app.core.enums import CampusCode
from app.seed import catalog_data as data
from app.seed.catalog import catalog_seed, inside
from app.seed.geo_export import seed_geo

KEY = "k" * 64
# 1e-7 độ ~ 1 cm: đủ chặt để bắt mọi lệch giữa JSON và CSDL.
EPS = 1e-7
COMMITTED = Path(__file__).resolve().parents[2] / "tools" / "models" / "data" / "catalog-n.json"


def _n_specs() -> list[data.StationSpec]:
    return [s for s in data.STATIONS if s.campus is CampusCode.N]


def test_xuat_co_so_n_du_ba_bai_dock_va_nam_trong_ranh_gioi() -> None:
    geo = seed_geo(CampusCode.N)
    specs = _n_specs()
    assert [s["name"] for s in geo["stations"]] == [s.name for s in specs]
    for st, spec in zip(geo["stations"], specs, strict=True):
        assert len(st["docks"]) == spec.docks
        assert inside(CampusCode.N, tuple(st["center"]))
        for d in st["docks"]:
            assert inside(CampusCode.N, tuple(d))
    # Ranh giới khép kín (đỉnh đầu trùng đỉnh cuối) và đủ thành đa giác.
    assert geo["boundary"][0] == geo["boundary"][-1]
    assert len(geo["boundary"]) > 3


def test_tep_catalog_n_da_commit_khop_du_lieu_nap() -> None:
    # Sửa catalog_data.py hay osm_data.py mà quên chạy lại export-seed-geo thì cảnh 3D lệch CSDL.
    committed = json.loads(COMMITTED.read_text(encoding="utf-8"))
    assert committed == seed_geo(CampusCode.N), (
        "Chạy lại: uv run python -m app.cli export-seed-geo --campus N "
        "--out ../tools/models/data/catalog-n.json, rồi npm run build:models"
    )


def test_dock_dung_vi_tri_ghi_trong_du_lieu() -> None:
    # place_inside kéo điểm về tâm bãi khi ra ngoài ranh giới mà không báo;
    # Dock ghi tay phải nằm đúng chỗ đã ghi.
    seeded = {s.name: s for s in catalog_seed().stations}
    for spec in data.STATIONS:
        if not spec.dock_offsets:
            continue
        center = data.CAMPUS_CENTERS[spec.campus]
        expected = [data.offset(center, spec.x + dx, spec.z + dz) for dx, dz in spec.dock_offsets]
        got = seeded[spec.name].docks
        assert len(got) == len(expected)
        for (a, b), (c, d) in zip(got, expected, strict=True):
            assert abs(a - c) < EPS and abs(b - d) < EPS, spec.name


def test_cac_bai_cung_co_so_khong_chong_nhau() -> None:
    # Một điểm trả xe nằm trong hai vòng bãi cùng lúc thì không biết thuộc bãi nào.
    for campus in CampusCode:
        specs = [s for s in data.STATIONS if s.campus is campus]
        for i, a in enumerate(specs):
            for b in specs[i + 1 :]:
                gap = math.hypot(a.x - b.x, a.z - b.z)
                assert gap > a.radius_m + b.radius_m, f"{a.name} chồng {b.name}"


def test_lenh_cli_ghi_tep_json(tmp_path) -> None:
    out = tmp_path / "n.json"
    assert main(["export-seed-geo", "--campus", "N", "--out", str(out)]) == 0
    assert json.loads(out.read_text(encoding="utf-8")) == seed_geo(CampusCode.N)


def test_json_khop_csdl_sau_khi_nap(run_db) -> None:
    from app.seed.catalog import seed_all

    async def body(sm):
        await seed_all(sm, KEY)
        async with sm() as s:
            stations = (
                await s.execute(
                    text(
                        "SELECT s.name, ST_X(s.location::geometry), ST_Y(s.location::geometry) "
                        "FROM station s JOIN campus c ON c.id = s.campus_id WHERE c.code = 'N'"
                    )
                )
            ).all()
            docks = (
                await s.execute(
                    text(
                        "SELECT s.name, ST_X(d.location::geometry), ST_Y(d.location::geometry) "
                        "FROM charging_dock d JOIN station s ON s.id = d.station_id "
                        "JOIN campus c ON c.id = s.campus_id WHERE c.code = 'N' ORDER BY d.code"
                    )
                )
            ).all()
            return stations, docks

    stations, docks = run_db(body)
    geo = {s["name"]: s for s in seed_geo(CampusCode.N)["stations"]}
    assert {n for n, _, _ in stations} == set(geo)
    for name, lon, lat in stations:
        assert abs(lon - geo[name]["center"][0]) < EPS
        assert abs(lat - geo[name]["center"][1]) < EPS
    for name in geo:
        db = [(lon, lat) for n, lon, lat in docks if n == name]
        js = [tuple(d) for d in geo[name]["docks"]]
        assert len(db) == len(js)
        for (a, b), (c, d) in zip(sorted(db), sorted(js), strict=True):
            assert abs(a - c) < EPS and abs(b - d) < EPS


def test_ma_xe_trong_tep_xuat_khop_ke_hoach_nap() -> None:
    # Nhãn mã trên mô hình xe (story 14.10) đọc mã ở tệp xuất: phải trùng mã, Loại xe, bãi
    # của 50 Xe nạp vào CSDL.
    from app.seed.catalog import vehicle_codes

    geo = seed_geo(CampusCode.N)
    exported = [
        (st["name"], v["code"], v["type"]) for st in geo["stations"] for v in st["vehicles"]
    ]
    expected = [
        (spec.name, code, vt.value)
        for spec, rows in vehicle_codes()
        if spec.campus is CampusCode.N
        for code, vt in rows
    ]
    assert exported == expected
    assert len({c for _, c, _ in exported}) == len(exported)
    # Xe chính của trang mở đầu (EXPERIENCE.md, "Bộ số mẫu thống nhất").
    by_code = {c: (name, t) for name, c, t in exported}
    assert by_code["N-05"] == ("Bãi ký túc xá", "e_scooter")
    assert by_code["N-08"] == ("Bãi ký túc xá", "bike")
    assert by_code["N-12"] == ("Bãi quảng trường", "e_bike")
