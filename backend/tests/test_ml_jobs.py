"""seed-history ghi CSDL; lần chạy mô hình ở tiến trình riêng ghi model_run; lịch job (11.1)."""

import asyncio
import time
from collections.abc import Iterator
from datetime import UTC, date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
import pandas as pd
import pytest
from sqlalchemy import func, select

from app.core.config import Settings, get_settings
from app.jobs.registry import build_scheduler, cycle_run_id, start_scheduler
from app.main import create_app
from app.ml import store
from app.ml.data import frames_from_history, load_frames
from app.ml.history_models import HistTrip
from app.ml.runner import run_model, shutdown_executor
from app.ml.runs import ModelRun
from app.seed.catalog import seed_all
from app.seed.history import DEFAULT_SEED, History, generate
from app.seed.history_db import CatalogMissing, write_history

KEY = "k" * 64
TZ = ZoneInfo("Asia/Ho_Chi_Minh")
ML_JOBS = {
    "ml.range.train",
    "ml.anomaly.train",
    "ml.risk.run",
    "ml.forecast.run",
    "ml.cluster.run",
    "ml.riding.train",
}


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


def test_seed_history_ghi_doc_lai_va_chay_lai_khong_nhan_doi(run_db, history: History) -> None:
    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            first = await write_history(s, history)
        async with sm() as s, s.begin():
            second = await write_history(s, history)
        async with sm() as s:
            frames = await load_frames(s)
            trips = await s.scalar(select(func.count()).select_from(HistTrip))
        return first, second, frames, trips

    first, second, frames, trips = run_db(go)
    assert first == second
    assert trips == len(history.trips) == first["hist_trip"]
    mem = frames_from_history(history)
    cols = ["id", "vehicle_code", "start_station", "distance_m", "fare", "started_at", "scenario"]
    db = frames.trips[cols].sort_values("id").reset_index(drop=True)
    expected = mem.trips[cols].sort_values("id").reset_index(drop=True)
    pd.testing.assert_frame_equal(db, expected, check_dtype=False)
    assert len(frames.events) == len(mem.events)
    assert len(frames.damages) == len(mem.damages)
    assert frames.renters.persona.value_counts().to_dict() == (
        mem.renters.persona.value_counts().to_dict()
    )
    assert pd.Timestamp(frames.start) == pd.Timestamp(mem.start)
    assert pd.Timestamp(frames.end) == pd.Timestamp(mem.end)


def test_thieu_danh_muc_thi_bao_loi(run_db, history: History) -> None:
    async def go(sm):
        async with sm() as s, s.begin():
            await write_history(s, history)

    with pytest.raises(CatalogMissing):
        run_db(go)


def test_lan_chay_ghi_model_run_tep_mo_hinh_va_health_khong_bi_chan(
    run_db, history: History, models_dir: Path
) -> None:
    run_id = "ml.risk.run:2026-12-14"

    async def go(sm):
        await seed_all(sm, KEY)
        async with sm() as s, s.begin():
            await write_history(s, history)
        transport = httpx.ASGITransport(app=create_app())
        latencies: list[float] = []
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            await client.get("/api/v1/health")
            task = asyncio.create_task(
                run_model("risk", run_id=run_id, trigger="schedule", sessionmaker=sm)
            )
            while not task.done():
                t0 = time.perf_counter()
                response = await client.get("/api/v1/health")
                latencies.append(time.perf_counter() - t0)
                assert response.status_code == 200
                await asyncio.sleep(0.05)
            record = await task
        again = await run_model("risk", run_id=run_id, trigger="schedule", sessionmaker=sm)
        async with sm() as s:
            rows = (await s.execute(select(ModelRun))).scalars().all()
        return record, again, latencies, rows

    record, again, latencies, rows = run_db(go)
    assert record.status == "succeeded", record.error
    assert len(latencies) >= 5 and max(latencies) <= 0.2, latencies
    assert [r.run_id for r in rows] == [run_id]  # chạy lại cùng chu kỳ: vẫn một dòng
    row = rows[0]
    assert row.status == "succeeded" and row.kind == "score" and row.seed is not None
    assert row.params["job"] == "ml.risk.run"
    assert "top10_hits" in row.metrics and "base_rate" in row.metrics
    assert again.finished_at >= record.finished_at
    artifact = store.load(row.artifact, models_dir)
    assert artifact["model_name"] == "risk" and len(artifact["scores"]) == 50
    assert list(models_dir.glob("risk/*.joblib")) == [models_dir / row.artifact]


def test_lan_chay_loi_ghi_failed(run_db, models_dir: Path) -> None:
    async def go(sm):
        record = await run_model("cluster", run_id="manual:x", trigger="manual", sessionmaker=sm)
        async with sm() as s:
            return record, await s.get(ModelRun, "manual:x")

    record, row = run_db(go)
    assert record.status == row.status == "failed"
    assert "NotEnoughData" in row.error and row.finished_at is not None


def test_lich_job_hoc_may() -> None:
    settings = Settings(_env_file=None, ml_daily_at="03:30", ml_weekly_day="sun")
    scheduler = build_scheduler(settings)
    jobs = {j.id: j for j in scheduler.get_jobs()}
    assert set(jobs) >= ML_JOBS
    for job in jobs.values():
        assert job.max_instances == 1 and job.coalesce is True
    start = datetime(2026, 12, 14, tzinfo=TZ)  # thứ Hai
    daily = jobs["ml.risk.run"].trigger.get_next_fire_time(None, start)
    weekly = jobs["ml.cluster.run"].trigger.get_next_fire_time(None, start)
    assert daily == datetime(2026, 12, 14, 3, 30, tzinfo=TZ)
    assert weekly == datetime(2026, 12, 20, 3, 30, tzinfo=TZ)
    assert start_scheduler(Settings(_env_file=None, scheduler_enabled=False)) is None


def test_run_id_theo_chu_ky_gio_viet_nam() -> None:
    late = datetime(2026, 12, 14, 18, 30, tzinfo=UTC)  # 01:30 ngày 15/12 giờ Việt Nam
    assert cycle_run_id("ml.risk.run", "daily", late) == "ml.risk.run:2026-12-15"
    assert cycle_run_id("ml.cluster.run", "weekly", late) == "ml.cluster.run:2026-W51"
    assert store.relative_path("risk", "ml.risk.run:2026-12-15") == (
        "risk/ml.risk.run_2026-12-15.joblib"
    )


def test_gio_chay_sai_dang_bi_tu_choi() -> None:
    with pytest.raises(ValueError):
        Settings(_env_file=None, ml_daily_at="25:00")


def test_lenh_seed_history_va_danh_gia_tren_csdl(migrated_db, monkeypatch, capsys) -> None:
    from app import cli
    from app.core import db
    from app.ml.eval.__main__ import main as eval_main

    monkeypatch.setenv("DATABASE_URL", migrated_db.render_as_string(hide_password=False))
    monkeypatch.setenv("SIM_PROVISION_KEY", "0123456789abcdef" * 4)
    get_settings.cache_clear()
    db.get_engine.cache_clear()
    db.get_sessionmaker.cache_clear()
    try:
        assert cli.main(["seed-catalog"]) == 0
        args = ["seed-history", "--profile", "report", "--end", "2026-12-14"]
        assert cli.main(args) == 0
        out = capsys.readouterr().out
        assert "seed-history: hồ sơ report, seed 20261214, 23/11/2026 – 14/12/2026" in out
        assert "hist_trip" in out
        assert eval_main(["range", "--source", "db"]) == 0
        out = capsys.readouterr().out
        assert "bảng hist_* trong CSDL, hết 14/12/2026" in out
        assert "Đã ghi model_run eval:range:db:2026-12-14" in out

        async def runs() -> list[str]:
            try:
                async with db.get_sessionmaker()() as s:
                    return list((await s.execute(select(ModelRun.run_id))).scalars())
            finally:
                await db.dispose_engine()

        assert asyncio.run(runs()) == ["eval:range:db:2026-12-14"]
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()
        db.get_engine.cache_clear()
        db.get_sessionmaker.cache_clear()
