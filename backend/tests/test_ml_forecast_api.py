"""Story 11.6: bảng demand_forecast (D16) và `GET /staff/forecasts` kèm gợi ý thêm, bớt Xe."""

import math
import uuid
from collections.abc import Iterator
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from sqlalchemy import func, select

from app.core import clock
from app.core.config import get_settings
from app.core.enums import UserRole
from app.ml import manual
from app.ml.results import MIN_INTERVAL_LEVEL, DemandForecast, poisson_interval, suggest
from app.ml.runner import run_model, shutdown_executor
from app.modules.catalog.models import Station
from app.modules.fleet.models import Vehicle
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import write_history
from tests.authutil import bearer, client_for, make_user

KEY = "k" * 64
RUN_ID = "ml.forecast.run:2026-12-23"
VN = ZoneInfo("Asia/Ho_Chi_Minh")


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


@pytest.mark.parametrize(
    ("predicted", "available", "expected"),
    [
        (5.2, 3, "add"),  # lượt dự báo lớn hơn số Xe đang đỗ
        (2.0, 4, "remove"),  # số Xe từ gấp đôi lượt dự báo trở lên
        (0.4, 1, "remove"),
        (2.0, 3, "keep"),
        (3.0, 3, "keep"),
        (0.0, 0, "keep"),  # bãi trống, không ai thuê: không "bớt"
        (0.5, 0, "add"),
        (0.3, 0, "keep"),  # dự báo chưa tới một lượt ở bãi trống: không thêm Xe
    ],
)
def test_luat_goi_y(predicted: float, available: int, expected: str) -> None:
    assert suggest(predicted, available) == expected


@pytest.mark.req("FR-43")
def test_job_du_bao_ghi_bang_va_api_tra_goi_y(
    run_db, history: History, models_dir: Path, fake_clock
) -> None:
    # Job chạy ngày 23/12 trên lịch sử hết 14/12: dự báo vẫn là 7 ngày tới (23–29/12).
    fake_clock.set(datetime(2026, 12, 23, 2, 0, tzinfo=VN))

    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await write_history(s, history)
        record = await run_model("forecast", run_id=RUN_ID, trigger="schedule", sessionmaker=sm)
        again = await run_model("forecast", run_id=RUN_ID, trigger="schedule", sessionmaker=sm)
        clock.reset_clock()  # token đăng nhập ký theo giờ thật
        async with sm() as s:
            rows = await s.scalar(select(func.count()).select_from(DemandForecast))
            one = (await s.execute(select(Station.id).order_by(Station.name).limit(1))).scalar()
            available = dict(
                (
                    await s.execute(
                        select(Vehicle.station_id, func.count())
                        .where(Vehicle.status == "available")
                        .group_by(Vehicle.station_id)
                    )
                ).all()
            )
        admin = await make_user(sm, "admin@ueh.edu.vn", UserRole.ADMIN)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn", UserRole.RENTER)
        async with client_for(sm) as c:
            listed = await c.get("/api/v1/staff/forecasts", headers=bearer(operator))
            only = await c.get(
                "/api/v1/staff/forecasts", params={"station_id": str(one)}, headers=bearer(operator)
            )
            unknown = await c.get(
                "/api/v1/staff/forecasts",
                params={"station_id": "00000000-0000-0000-0000-000000000000"},
                headers=bearer(operator),
            )
            renter_get = await c.get("/api/v1/staff/forecasts", headers=bearer(renter))
            operator_rerun = await c.post("/api/v1/staff/forecasts/runs", headers=bearer(operator))
            admin_rerun = await c.post("/api/v1/staff/forecasts/runs", headers=bearer(admin))
            await manual.wait("forecast")
            rerun = await c.get(
                f"/api/v1/staff/ml/runs/{admin_rerun.json()['run_id']}", headers=bearer(admin)
            )
            latest = await c.get("/api/v1/staff/forecasts", headers=bearer(operator))
        async with sm() as s:
            manual_rows = await s.scalar(
                select(func.count())
                .select_from(DemandForecast)
                .where(DemandForecast.run_id == admin_rerun.json()["run_id"])
            )
        assert manual_rows == 6 * 7 * 6
        return (
            record,
            again,
            rows,
            available,
            listed,
            (one, only, unknown),
            (
                renter_get,
                operator_rerun,
                admin_rerun,
                rerun,
                latest,
            ),
        )

    record, again, rows, available, listed, (one, only, unknown), calls = run_db(go)
    renter_get, operator_rerun, admin_rerun, rerun, latest = calls
    assert record.status == again.status == "succeeded", record.error or again.error
    assert renter_get.status_code == 403 and operator_rerun.status_code == 403
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "STATION_NOT_FOUND"
    assert admin_rerun.status_code == 202 and rerun.json()["status"] == "succeeded"
    # Màn hình đọc lần bắt đầu muộn nhất. Lần theo lịch mang giờ giả 23/12, lần chạy tay mang giờ
    # thật, nên lần nào mới nhất tùy ngày chạy kiểm thử.
    by_hand = admin_rerun.json()["run_id"]
    later = datetime.fromisoformat(rerun.json()["started_at"]) > record.started_at
    assert latest.json()["run_id"] == (by_hand if later else RUN_ID)
    body = listed.json()
    assert body["run_id"] == RUN_ID and body["evaluation"]["passed"] is True
    assert body["evaluation"]["mape"] <= 0.30
    assert body["evaluation"]["mape"] < body["evaluation"]["baseline_mape"]
    ev = body["evaluation"]
    assert 0 < ev["interval_nominal"] <= 1 and 0 < ev["interval_coverage"] <= 1
    # Mức Poisson hiệu chỉnh trên 7 ngày lịch sử cuối (conformal); API tính khoảng theo mức này.
    level = record.params["interval_level"]
    assert MIN_INTERVAL_LEVEL <= level < 0.8
    assert body["forecast_start"] == "2026-12-23"
    stations = body["stations"]
    with_slots = [s for s in stations if s["slots"]]
    assert len(with_slots) == 6
    assert rows == 6 * 7 * 6  # chạy lại cùng run_id không nhân đôi
    for st in with_slots:
        assert st["available"] == available.get(uuid.UUID(st["station_id"]), 0)
        assert len(st["slots"]) == 7 * 6
        starts = [datetime.fromisoformat(x["slot_start"]) for x in st["slots"]]
        assert starts == sorted(starts)
        # Giờ Việt Nam: 06, 09, …, 21 giờ, từ 23/12 tới hết 29/12.
        assert {t.utcoffset() for t in starts} == {timedelta(hours=7)}
        assert sorted({t.hour for t in starts}) == [6, 9, 12, 15, 18, 21]
        assert starts[0].date() == date(2026, 12, 23) and starts[-1].date() == date(2026, 12, 29)
        for slot in st["slots"]:
            end = datetime.fromisoformat(slot["slot_end"])
            assert end - datetime.fromisoformat(slot["slot_start"]) == timedelta(hours=3)
            assert slot["suggestion"] == suggest(slot["predicted_rentals"], st["available"])
            # Khoảng 80% (C4) chứa số lượt làm tròn, như luật gợi ý dùng.
            rounded = math.floor(slot["predicted_rentals"] + 0.5)
            assert 0 <= slot["predicted_low"] <= rounded <= slot["predicted_high"]
            low_high = (slot["predicted_low"], slot["predicted_high"])
            assert low_high == poisson_interval(slot["predicted_rentals"], level)
            assert slot["suggestion_label"] in {"Thêm xe", "Bớt xe", "Giữ"}
    picked = only.json()["stations"]
    assert [s["station_id"] for s in picked] == [str(one)] and len(picked[0]["slots"]) == 42


def test_chua_chay_thi_rong(run_db) -> None:
    async def go(sm):
        await seed_all(sm, KEY)
        operator = await make_user(sm, "ops@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            return (await c.get("/api/v1/staff/forecasts", headers=bearer(operator))).json()

    body = run_db(go)
    assert body["run_id"] is None and body["evaluation"] is None
    assert body["stations"] and all(s["slots"] == [] for s in body["stations"])
