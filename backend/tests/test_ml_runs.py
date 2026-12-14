"""Bảng model_run (AD-22, AD-23): upsert theo run_id, đọc lần chạy mới nhất."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select

from app.ml.runs import ModelRun, RunRecord, get_run, latest_run, upsert_run

T0 = datetime(2026, 12, 14, 1, 0, tzinfo=UTC)


def test_chay_lai_cung_run_id_khong_sinh_dong_doi(run_db) -> None:
    async def go(sm):
        async with sm() as s, s.begin():
            await upsert_run(
                s, RunRecord("ml.risk.run:2026-12-14", "risk", "score", "schedule", started_at=T0)
            )
        async with sm() as s, s.begin():
            await upsert_run(
                s,
                RunRecord(
                    "ml.risk.run:2026-12-14",
                    "risk",
                    "score",
                    "schedule",
                    status="succeeded",
                    seed=42,
                    metrics={"top10_hits": 6},
                    started_at=T0,
                    finished_at=T0 + timedelta(seconds=3),
                ),
            )
        async with sm() as s:
            count = (await s.execute(select(func.count()).select_from(ModelRun))).scalar_one()
            return count, await get_run(s, "ml.risk.run:2026-12-14")

    count, row = run_db(go)
    assert count == 1
    assert row.status == "succeeded" and row.seed == 42 and row.metrics == {"top10_hits": 6}


def test_lan_chay_moi_nhat_chi_tinh_lan_thanh_cong(run_db) -> None:
    async def go(sm):
        async with sm() as s, s.begin():
            for i, status in enumerate(["succeeded", "succeeded", "failed"]):
                await upsert_run(
                    s,
                    RunRecord(
                        f"r{i}",
                        "forecast",
                        "score",
                        "manual",
                        status=status,
                        started_at=T0 + timedelta(hours=i),
                    ),
                )
        async with sm() as s:
            return (await latest_run(s, "forecast")).run_id, await latest_run(s, "cluster")

    run_id, none = run_db(go)
    assert run_id == "r1" and none is None
