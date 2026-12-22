"""Story 11.5: bảng failure_risk (D15), API danh sách Nguy cơ hỏng và nút "Chạy lại"."""

import asyncio
import sys
from collections.abc import Iterator
from datetime import date, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.core import clock
from app.core.config import get_settings
from app.core.enums import UserRole
from app.ml import manual
from app.ml.factors import RISK_FEATURE_LABELS, RISK_FEATURES
from app.ml.results import FailureRisk, write_failure_risk
from app.ml.runner import shutdown_executor
from app.ml.runs import RunRecord, upsert_run
from app.modules.fleet.models import Vehicle
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import write_history
from tests.authutil import bearer, client_for, make_user

KEY = "k" * 64
BACKEND = Path(__file__).resolve().parents[1]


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


@pytest.mark.req("FR-49")
def test_chay_lai_chi_quan_tri_vien_ket_qua_du_xe_va_khong_tu_doi_trang_thai(
    run_db, history: History, models_dir: Path
) -> None:
    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await write_history(s, history)
            before = dict((await s.execute(select(Vehicle.code, Vehicle.status))).all())
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn", UserRole.RENTER)
        async with client_for(sm) as c:
            empty = (await c.get("/api/v1/staff/failure-risk", headers=bearer(operator))).json()
            denied = await c.post("/api/v1/staff/failure-risk/runs", headers=bearer(operator))
            renter_list = await c.get("/api/v1/staff/failure-risk", headers=bearer(renter))
            # Hai lần bấm cùng lúc: một lần chạy, lần kia nhận 409.
            pair = await asyncio.gather(
                *(c.post("/api/v1/staff/failure-risk/runs", headers=bearer(admin)) for _ in "ab")
            )
            started, busy = sorted(pair, key=lambda r: r.status_code)
            run_id = started.json()["run_id"]
            first = await c.get(f"/api/v1/staff/ml/runs/{run_id}", headers=bearer(operator))
            await manual.wait("risk")
            done = await c.get(f"/api/v1/staff/ml/runs/{run_id}", headers=bearer(operator))
            listed = await c.get("/api/v1/staff/failure-risk", headers=bearer(operator))
            missing = await c.get("/api/v1/staff/ml/runs/khong-co", headers=bearer(operator))
            # Script đánh giá ghi dòng `eval` mới hơn, rồi một lần chạy học xong mà ghi bảng lỗi:
            # màn hình vẫn đọc danh sách của lần chạy tay ở trên.
            async with sm() as s, s.begin():
                await upsert_run(
                    s, RunRecord("eval:risk:seed", "risk", "eval", "cli", status="succeeded")
                )
            broken = await _run_with_broken_publisher(sm)
            await _damage_and_repair(sm, renter)
            still = await c.get("/api/v1/staff/failure-risk", headers=bearer(operator))
        # Trả N-03 về trạng thái cũ: phần dưới kiểm hệ thống không tự đổi trạng thái Xe.
        async with sm() as s, s.begin():
            await s.execute(
                Vehicle.__table__.update()
                .where(Vehicle.code == "N-03")
                .values(status=before["N-03"])
            )
        async with sm() as s:
            after = dict((await s.execute(select(Vehicle.code, Vehicle.status))).all())
        assert broken.status == "failed" and broken.error == "publish RuntimeError", broken.error
        assert still.json()["run_id"] == run_id and len(still.json()["items"]) == 50
        _check_damage_fields(still.json())
        return (
            empty,
            denied,
            renter_list,
            started,
            busy,
            first,
            done,
            listed,
            missing,
            before,
            after,
        )

    empty, denied, renter_list, started, busy, first, done, listed, missing, before, after = run_db(
        go
    )
    assert empty["run_id"] is None and empty["items"] == []
    assert denied.status_code == 403 and renter_list.status_code == 403
    assert started.status_code == 202, started.text
    run_id = started.json()["run_id"]
    assert run_id.startswith("ml.risk.run:manual:") and started.json()["status"] == "running"
    assert busy.status_code == 409 and busy.json()["error"]["code"] == "ML_RUN_IN_PROGRESS"
    assert first.status_code == 200 and first.json()["trigger"] == "manual"
    assert done.json()["status"] == "succeeded", done.json()["error"]
    assert done.json()["data_end"].startswith("2026-12-1")
    assert missing.status_code == 404

    body = listed.json()
    assert body["run_id"] == run_id and body["trigger"] == "manual"
    assert body["running_run_id"] is None
    assert body["evaluation"]["passed"] is True
    assert body["evaluation"]["top10_hits"] > body["evaluation"]["baseline_hits"]
    items = body["items"]
    assert len(items) == 50 and len({i["code"] for i in items}) == 50
    assert [i["rank"] for i in items] == list(range(1, 51))
    assert [i["risk"] for i in items] == sorted((i["risk"] for i in items), reverse=True)
    for item in items:
        assert 1 <= len(item["factors"]) <= 3
        for f in item["factors"]:
            assert f["code"] in RISK_FEATURES and f["label"] == RISK_FEATURE_LABELS[f["code"]]
            assert f["unit"]
    # Hệ thống không tự chuyển bảo trì: trạng thái Xe giữ nguyên sau khi chấm.
    assert after == before
    assert {i["status"] for i in items} == set(before.values())


async def _damage_and_repair(sm, renter) -> None:
    """N-02: hai phiếu phanh (một phiếu chưa ai nhận), một lần bảo trì xong 3 ngày trước."""
    from app.modules.fleet.models import MaintenancePeriod
    from app.modules.maintenance.models import DamageReport

    now = clock.now()
    async with sm() as s, s.begin():
        vid = (await s.execute(select(Vehicle.id).where(Vehicle.code == "N-02"))).scalar_one()
        # Phiếu quá 90 ngày và loại "khác" không đếm; phiếu đã có người nhận không vào `unclaimed`.
        for cat, status, days, claimed in (
            ("brake", "resolved", 10, False),
            ("brake", "new", 1, False),
            ("tire", "resolved", 100, False),
            ("other", "resolved", 5, False),
            ("tire", "new", 2, True),
        ):
            at = now - timedelta(days=days)
            s.add(
                DamageReport(
                    vehicle_id=vid,
                    reporter_id=renter.id,
                    category=cat,
                    reported_category=cat,
                    status=status,
                    created_at=at,
                    updated_at=at,
                    closed_at=at if status == "resolved" else None,
                    assignee_id=renter.id if claimed else None,
                    claimed_at=at if claimed else None,
                )
            )
        # N-03 đang bảo trì (kỳ còn mở) và có phiếu mới: không vào `unclaimed`.
        vid3 = (await s.execute(select(Vehicle.id).where(Vehicle.code == "N-03"))).scalar_one()
        s.add(MaintenancePeriod(vehicle_id=vid3, started_at=now - timedelta(hours=5)))
        await s.execute(
            Vehicle.__table__.update().where(Vehicle.id == vid3).values(status="maintenance")
        )
        s.add(
            DamageReport(
                vehicle_id=vid3,
                reporter_id=renter.id,
                category="brake",
                reported_category="brake",
                status="new",
                created_at=now,
                updated_at=now,
            )
        )
        s.add(
            MaintenancePeriod(
                vehicle_id=vid, started_at=now - timedelta(days=4), ended_at=now - timedelta(days=3)
            )
        )


def _check_damage_fields(body) -> None:
    by_code = {i["code"]: i for i in body["items"]}
    n02 = by_code["N-02"]
    assert n02["damage_kinds"] == [
        {"category": "brake", "count": 2},
        {"category": "tire", "count": 1},
    ]
    assert n02["repairs_90d"] == 1 and n02["last_repair_at"] is not None
    assert n02["maintenance_since"] is None
    assert all("station_name" in i and len(i["damage_kinds"]) <= 5 for i in body["items"])
    unclaimed = [u for u in body["unclaimed"] if u["vehicle_code"] == "N-02"]
    assert len(unclaimed) == 1 and unclaimed[0]["category"] == "brake"
    assert unclaimed[0]["campus"] == "N"
    assert not [u for u in body["unclaimed"] if u["vehicle_code"] == "N-03"]
    assert by_code["N-03"]["maintenance_since"] is not None
    # Lần đang mở chưa tính là đã sửa.
    assert by_code["N-03"]["repairs_90d"] == 0


async def _run_with_broken_publisher(sm):
    from app.ml import results
    from app.ml.runner import run_model

    async def broken(session, run_id, rows):
        raise RuntimeError("INSERT ... bí mật trong tham số")

    original = results.PUBLISHERS["risk"]
    results.PUBLISHERS["risk"] = broken
    try:
        return await run_model("risk", run_id="ml.risk.run:hong", trigger="cli", sessionmaker=sm)
    finally:
        results.PUBLISHERS["risk"] = original


def test_ghi_lai_cung_run_id_khong_nhan_doi(run_db) -> None:
    rows = [
        {
            "vehicle_code": code,
            "risk": risk,
            "top_factors": ["falls", "km_since_maintenance"],
            "features": {"falls": 3, "km_since_maintenance": 210.5},
        }
        for code, risk in (("N-12", 0.81), ("N-31", 0.77), ("KHONG-CO", 0.5))
    ]

    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await upsert_run(s, RunRecord("ml.risk.run:2026-12-14", "risk", "score", "schedule"))
            first = await write_failure_risk(s, "ml.risk.run:2026-12-14", rows)
        async with sm() as s, s.begin():
            second = await write_failure_risk(s, "ml.risk.run:2026-12-14", rows[:1])
        async with sm() as s:
            count = await s.scalar(select(func.count()).select_from(FailureRisk))
            ranks = (await s.execute(select(FailureRisk.rank, FailureRisk.top_factors))).all()
        return first, second, count, ranks

    first, second, count, ranks = run_db(go)
    assert first == 2  # Xe không còn trong danh mục thì bỏ qua
    assert second == count == 1
    assert ranks == [(1, ["falls", "km_since_maintenance"])]


def test_lan_chay_nhom_hanh_vi_can_quyen_behavior_dong_treo_bao_that_bai(run_db) -> None:
    long_ago = clock.now() - timedelta(hours=2)

    async def go(sm):
        async with sm() as s, s.begin():
            await upsert_run(s, RunRecord("ml.cluster.run:2026-W51", "cluster", "score", "manual"))
            await upsert_run(
                s, RunRecord("ml.risk.run:treo", "risk", "score", "manual", started_at=long_ago)
            )
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            url = "/api/v1/staff/ml/runs/ml.cluster.run:2026-W51"
            codes = [(await c.get(url, headers=bearer(u))).status_code for u in (operator, admin)]
            fresh = (await c.get(url, headers=bearer(admin))).json()
            stale = await c.get("/api/v1/staff/ml/runs/ml.risk.run:treo", headers=bearer(admin))
        return codes, fresh, stale.json()

    codes, fresh, stale = run_db(go)
    assert codes == [403, 200]
    assert fresh["status"] == "running"
    assert stale["status"] == "failed" and stale["error"].startswith("interrupted")


def test_khong_tai_thu_vien_hoc_may_khi_khoi_dong() -> None:
    """Router học máy không nạp pandas, scikit-learn khi app khởi động (job nạp chậm)."""
    code = (
        "import sys, app.main; "
        "print(','.join(m for m in ('sklearn', 'pandas', 'scipy') if m in sys.modules))"
    )

    async def run() -> str:
        proc = await asyncio.create_subprocess_exec(
            sys.executable, "-c", code, stdout=asyncio.subprocess.PIPE, cwd=BACKEND
        )
        out, _ = await proc.communicate()
        return out.decode().strip()

    assert asyncio.run(run()) == ""
