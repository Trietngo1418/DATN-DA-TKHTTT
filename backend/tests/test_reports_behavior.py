"""Story 12.5 (FR-51, K12): số Người thuê, Chuyến, doanh thu theo Nhóm hành vi."""

from collections.abc import Iterator
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import select

from app.core.config import get_settings
from app.core.enums import UserRole
from app.ml.history_models import HistRenter, HistTrip
from app.ml.results import BehaviorCluster, ClusterMember
from app.ml.runner import run_model, shutdown_executor
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import write_history
from tests.authutil import bearer, client_for, make_user

KEY = "k" * 64
URL = "/api/v1/staff/reports/behavior"


@pytest.fixture(scope="module")
def history() -> History:
    return generate("ml", DEFAULT_SEED, date(2026, 12, 14))


@pytest.fixture(scope="module", autouse=True)
def _pool() -> Iterator[None]:
    yield
    shutdown_executor()


@pytest.fixture
def models_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Iterator[Path]:
    monkeypatch.setenv("ML_MODELS_DIR", str(tmp_path))
    get_settings.cache_clear()
    yield tmp_path
    get_settings.cache_clear()


@pytest.mark.req("FR-51")
def test_so_theo_nhom_khop_tinh_tay_loc_loai_xe_va_chi_quan_tri_vien(
    run_db, history: History, models_dir: Path
) -> None:
    async def go(sm):
        await seed_all(sm, KEY)
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            empty = await c.get(URL, headers=bearer(admin))
        async with sm() as s, s.begin():
            await write_history(s, history)
        await run_model("cluster", run_id="ml.cluster.run:t", trigger="schedule", sessionmaker=sm)
        async with client_for(sm) as c:
            res = await c.get(URL, headers=bearer(admin))
            bike = await c.get(URL, params={"vehicle_type": "e_bike"}, headers=bearer(admin))
            staff = await c.get(URL, params={"renter_kind": "staff"}, headers=bearer(admin))
            ops = await c.get(URL, headers=bearer(operator))
        async with sm() as s:
            clusters = list((await s.execute(select(BehaviorCluster))).scalars())
            members = list((await s.execute(select(ClusterMember))).scalars())
            trips = list((await s.execute(select(HistTrip))).scalars())
            kinds = dict((await s.execute(select(HistRenter.id, HistRenter.renter_kind))).all())
        return empty, res, bike, staff, ops, clusters, members, trips, kinds

    empty, res, bike, staff, ops, clusters, members, trips, kinds = run_db(go)
    assert empty.status_code == 200 and empty.json()["groups"] == []
    assert ops.status_code == 403
    r = res.json()
    end = datetime.fromisoformat(r["data_end"])
    start = end - timedelta(days=30)
    assert datetime.fromisoformat(r["data_start"]) == start

    # Tính tay: Chuyến trong cửa sổ của thành viên mỗi nhóm.
    by_renter = {m.renter_id: m.cluster_id for m in members}
    in_window = [t for t in trips if start <= t.started_at < end and t.renter_id in by_renter]
    size = {c.id: c.size for c in clusters}

    def bucket(cid):  # noqa: ANN001, ANN202
        return str(cid) if size[cid] >= 5 else None

    def expect(pred):  # noqa: ANN001, ANN202
        out: dict = {}
        for t in in_window:
            if not pred(t):
                continue
            k = bucket(by_renter[t.renter_id])
            e = out.setdefault(k, {"renters": set(), "trips": 0, "revenue": 0})
            e["renters"].add(t.renter_id)
            e["trips"] += 1
            e["revenue"] += t.fare
        return out

    def check(payload, pred):  # noqa: ANN001, ANN202
        exp = expect(pred)
        got = {g["cluster_id"]: g for g in payload["groups"]}
        for k, e in exp.items():
            assert got[k]["renters"] == len(e["renters"])
            assert got[k]["trips"] == e["trips"] and got[k]["revenue"] == e["revenue"]
        assert payload["trips"] == sum(e["trips"] for e in exp.values())
        assert abs(sum(g["trip_share"] for g in payload["groups"]) - 1) < 0.01
        for g in payload["groups"]:
            assert g["standout"] == (
                g["renter_share"] > 0 and g["trip_share"] >= 2 * g["renter_share"]
            )

    def few(payload, pred):  # noqa: ANN001, ANN202
        rest = [
            t
            for t in trips
            if start <= t.started_at < end and t.renter_id not in by_renter and pred(t)
        ]
        assert payload["unassigned_renters"] == len({t.renter_id for t in rest})
        assert payload["unassigned_trips"] == len(rest)

    check(r, lambda t: True)
    few(r, lambda t: True)
    few(bike.json(), lambda t: t.vehicle_type == "e_bike")
    few(staff.json(), lambda t: kinds[t.renter_id] == "staff")
    assert r["unassigned_renters"] > 0
    check(bike.json(), lambda t: t.vehicle_type == "e_bike")
    check(staff.json(), lambda t: kinds[t.renter_id] == "staff")
    assert bike.json()["trips"] < r["trips"]
    # Không lộ mã hay tên Người thuê; nhóm nhỏ chỉ hiện gộp là "Khác".
    assert all(set(g) >= {"cluster_id", "name"} and "renter_id" not in g for g in r["groups"])
    others = [g for g in r["groups"] if g["cluster_id"] is None]
    assert len(others) <= 1 and all(g["name"] is None for g in others)
