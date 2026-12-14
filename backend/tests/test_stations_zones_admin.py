"""Story 6.2 (FR-29, FR-30, FR-13, FR-27, NFR-09, NFR-10): Bãi xe và vùng bên quản trị."""

import uuid

import pytest
from authutil import bearer, client_for, make_user

from app.core.enums import UserRole, VehicleType
from app.modules.catalog import repo, service
from app.seed.catalog import seed_all

STATIONS = "/api/v1/staff/stations"
ZONES = "/api/v1/staff/zones"
LOGS = "/api/v1/staff/audit-logs"
KEY = "k" * 64


def _square(lon: float, lat: float, d: float) -> list[list[float]]:
    return [
        [lon - d, lat - d],
        [lon + d, lat - d],
        [lon + d, lat + d],
        [lon - d, lat + d],
        [lon - d, lat - d],
    ]


def _fields(resp) -> dict[str, str]:
    return {f["loc"][-1]: f["type"] for f in resp.json()["error"]["details"]["fields"]}


@pytest.mark.req("FR-29", "NFR-09", "NFR-10")
def test_bai_xe_them_sua_xoa_bao_tai_o_chan_xoa_khi_con_xe(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "thao@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "hung@ueh.edu.vn", UserRole.OPERATOR)
        r: dict[str, object] = {}
        async with client_for(sm) as c:
            h, ho = bearer(admin), bearer(ops)
            r["ops_list"] = await c.get(STATIONS, headers=ho)
            ktx = next(s for s in r["ops_list"].json() if s["name"] == "Bãi ký túc xá")
            new = {
                "campus": "N",
                "name": "Bãi thư viện",
                "lon": ktx["lon"] + 0.0002,
                "lat": ktx["lat"],
                "radius_m": 20,
                "capacity": 12,
            }
            r["ops_post"] = await c.post(STATIONS, json=new, headers=ho)
            r["bad_range"] = await c.post(
                STATIONS, json={**new, "radius_m": 500, "capacity": 0}, headers=h
            )
            r["outside"] = await c.post(
                STATIONS, json={**new, "lon": 100.0, "lat": 10.0}, headers=h
            )
            r["created"] = await c.post(STATIONS, json=new, headers=h)
            r["dup"] = await c.post(STATIONS, json=new, headers=h)
            sid = r["created"].json()["id"]
            r["public"] = await c.get("/api/v1/public/map")
            r["patched"] = await c.patch(f"{STATIONS}/{sid}", json={"capacity": 14}, headers=h)
            r["del_busy"] = await c.delete(f"{STATIONS}/{ktx['id']}", headers=h)
            r["ops_del"] = await c.delete(f"{STATIONS}/{sid}", headers=ho)
            async with sm() as s:
                r["inside"] = await repo.within_station(
                    s, uuid.UUID(sid), new["lon"] + 0.0001, new["lat"]
                )
            r["deleted"] = await c.delete(f"{STATIONS}/{sid}", headers=h)
            r["after"] = await c.get(STATIONS, headers=h)
            r["logs"] = await c.get(LOGS, params={"entity": "station"}, headers=h)
        return r, ktx

    r, ktx = run_db(body)
    assert r["ops_list"].status_code == 200 and len(r["ops_list"].json()) >= 6
    assert ktx["docks"] >= 1 and ktx["campus"] == "N"
    assert r["ops_post"].status_code == 403 and r["ops_del"].status_code == 403
    assert r["bad_range"].status_code == 422
    assert _fields(r["bad_range"]) == {
        "radius_m": "less_than_equal",
        "capacity": "greater_than_equal",
    }
    assert r["outside"].status_code == 422 and _fields(r["outside"]) == {
        "location": "outside_campus"
    }
    assert r["created"].status_code == 201 and r["created"].json()["docks"] == 0
    assert r["dup"].status_code == 409 and r["dup"].json()["error"]["code"] == "STATION_NAME_TAKEN"
    assert _fields(r["dup"]) == {"name": "taken"}
    # Bãi mới có ngay trên bản đồ của app người thuê và dùng được để kết thúc Chuyến.
    assert "Bãi thư viện" in {s["name"] for s in r["public"].json()["stations"]}
    assert r["inside"] is True
    assert r["patched"].status_code == 200 and r["patched"].json()["capacity"] == 14
    # Bãi còn Xe đỗ thì không xóa được, kèm lý do.
    assert r["del_busy"].status_code == 409
    assert r["del_busy"].json()["error"]["code"] == "STATION_HAS_VEHICLES"
    assert ktx["id"] in {s["id"] for s in r["after"].json()}
    assert r["deleted"].status_code == 200
    assert "Bãi thư viện" not in {s["name"] for s in r["after"].json()}
    actions = [(x["action"], x["actor_email"]) for x in r["logs"].json()["items"]]
    assert actions == [
        ("station.delete", "thao@ueh.edu.vn"),
        ("station.update", "thao@ueh.edu.vn"),
        ("station.create", "thao@ueh.edu.vn"),
    ]
    upd = r["logs"].json()["items"][1]
    assert (upd["old_value"]["capacity"], upd["new_value"]["capacity"]) == (12, 14)


@pytest.mark.req("FR-30", "FR-13", "FR-27", "NFR-09")
def test_ve_vung_kiem_khep_kin_tu_cat_va_dung_cho_tra_xe_ra_khoi_vung(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "thao@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "hung@ueh.edu.vn", UserRole.OPERATOR)
        r: dict[str, object] = {}
        async with client_for(sm) as c:
            h, ho = bearer(admin), bearer(ops)
            stations = (await c.get(STATIONS, headers=h)).json()
            ktx = next(s for s in stations if s["name"] == "Bãi ký túc xá")
            gate_b = next(s for s in stations if s["campus"] == "B")
            r["ops_zones"] = await c.get(ZONES, headers=ho)
            no_park = {
                "name": "Cấm đỗ trước sảnh",
                "kind": "no_parking",
                "ring": _square(ktx["lon"], ktx["lat"], 0.0001),
            }
            r["ops_post"] = await c.post(ZONES, json=no_park, headers=ho)
            r["open"] = await c.post(
                ZONES, json={**no_park, "ring": no_park["ring"][:-1]}, headers=h
            )
            bowtie = [[0.0, 0.0], [1.0, 1.0], [1.0, 0.0], [0.0, 1.0], [0.0, 0.0]]
            r["bowtie"] = await c.post(ZONES, json={**no_park, "ring": bowtie}, headers=h)
            r["created"] = await c.post(ZONES, json=no_park, headers=h)
            r["no_type"] = await c.post(
                ZONES, json={**no_park, "name": "Vùng mới", "kind": "operating"}, headers=h
            )
            r["second_op"] = await c.post(
                ZONES,
                json={
                    **no_park,
                    "name": "Vùng mới",
                    "kind": "operating",
                    "vehicle_type": "e_scooter",
                },
                headers=h,
            )
            op = next(z for z in r["ops_zones"].json() if z["vehicle_type"] == "e_scooter")
            r["del_op"] = await c.delete(f"{ZONES}/{op['id']}", headers=h)
            # Vẽ lại vùng scooter điện chỉ quanh Cơ sở N.
            r["redrawn"] = await c.patch(
                f"{ZONES}/{op['id']}",
                json={"ring": _square(ktx["lon"], ktx["lat"], 0.01)},
                headers=h,
            )
            async with sm() as s:
                r["in_no_park"] = await service.in_no_parking_zone(s, ktx["lon"], ktx["lat"])
                r["nearest"] = await service.nearest_parkable_station(s, ktx["lon"], ktx["lat"])
                r["scooter_b"] = await service.in_operating_zone(
                    s, VehicleType.E_SCOOTER, gate_b["lon"], gate_b["lat"]
                )
                r["bike_b"] = await service.in_operating_zone(
                    s, VehicleType.BIKE, gate_b["lon"], gate_b["lat"]
                )
            zid = r["created"].json()["id"]
            r["renamed"] = await c.patch(f"{ZONES}/{zid}", json={"name": "Cấm đỗ sảnh"}, headers=h)
            r["deleted"] = await c.delete(f"{ZONES}/{zid}", headers=h)
            r["logs"] = await c.get(LOGS, params={"entity": "zone"}, headers=h)
        return r, ktx

    r, ktx = run_db(body)
    zones = r["ops_zones"].json()
    assert r["ops_zones"].status_code == 200
    assert {z["vehicle_type"] for z in zones if z["kind"] == "operating"} == {
        "e_scooter",
        "e_bike",
        "bike",
    }
    assert zones[0]["area"]["type"] == "MultiPolygon"
    assert r["ops_post"].status_code == 403
    assert r["open"].status_code == 422 and _fields(r["open"]) == {"ring": "not_closed"}
    assert r["bowtie"].status_code == 422 and _fields(r["bowtie"]) == {"ring": "self_intersects"}
    created = r["created"].json()
    assert r["created"].status_code == 201 and created["points"] == 5
    assert created["vehicle_type"] is None and created["area"]["type"] == "MultiPolygon"
    assert r["no_type"].status_code == 422 and _fields(r["no_type"]) == {"vehicle_type": "required"}
    assert r["second_op"].status_code == 409
    assert r["second_op"].json()["error"]["code"] == "ZONE_OPERATING_EXISTS"
    assert r["del_op"].status_code == 409
    assert r["redrawn"].status_code == 200 and r["redrawn"].json()["points"] == 5
    # Trả xe trong Vùng cấm đỗ bị từ chối; bãi gợi ý là bãi gần nhất ngoài vùng cấm.
    assert r["in_no_park"] is True
    assert r["nearest"] is not None and r["nearest"].name != "Bãi ký túc xá"
    # Vùng scooter điện vẽ lại chỉ quanh Cơ sở N: ở Cơ sở B là ra khỏi vùng; xe đạp thì không.
    assert r["scooter_b"] is False and r["bike_b"] is True
    assert r["renamed"].json()["name"] == "Cấm đỗ sảnh"
    assert r["deleted"].status_code == 200
    actions = [x["action"] for x in r["logs"].json()["items"]]
    assert actions == ["zone.delete", "zone.update", "zone.update", "zone.create"]
