"""Mọi việc định kỳ đăng ký ở đây (AD-23): một `AsyncIOScheduler` (APScheduler 3.11) trong tiến
trình `api`, mỗi job `max_instances=1`, `coalesce=True`.

Job phải idempotent: job học máy đặt `run_id` theo chu kỳ (`ml.risk.run:2026-12-14`,
`ml.cluster.run:2026-W51`), chạy lại cùng chu kỳ chỉ ghi đè đúng dòng `model_run` và tệp mô hình cũ.
Giờ chạy lấy từ `.env` (`ML_DAILY_AT`, `ML_WEEKLY_DAY`). Story sau thêm job của mình vào `jobs()`.
"""

import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from datetime import datetime
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core import clock
from app.core.config import Settings, get_settings
from app.ml.models import MODELS, Cadence

_log = logging.getLogger(__name__)
TZ = ZoneInfo("Asia/Ho_Chi_Minh")
JOB_DEFAULTS = {"max_instances": 1, "coalesce": True, "misfire_grace_time": 3600}


@dataclass(frozen=True)
class JobSpec:
    id: str
    func: Callable[[], Awaitable[object]]
    trigger: CronTrigger


def cycle_run_id(job_id: str, cadence: Cadence, at: datetime) -> str:
    """`run_id` của chu kỳ chứa `at` (theo giờ Việt Nam): ngày với job hằng ngày, tuần ISO với job
    hằng tuần."""
    local = at.astimezone(TZ)
    if cadence == "weekly":
        year, week, _ = local.isocalendar()
        return f"{job_id}:{year}-W{week:02d}"
    return f"{job_id}:{local:%Y-%m-%d}"


def ml_job(name: str) -> Callable[[], Awaitable[object]]:
    spec = MODELS[name]

    async def run() -> object:
        from app.core.db import get_sessionmaker
        from app.ml.runner import run_model

        run_id = cycle_run_id(spec.job_id, spec.cadence, clock.now())
        record = await run_model(
            name, run_id=run_id, trigger="schedule", sessionmaker=get_sessionmaker()
        )
        _log.info("ml_job_done", extra={"run_id": run_id, "status": record.status})
        return record

    run.__name__ = spec.job_id.replace(".", "_")
    return run


def jobs(settings: Settings) -> list[JobSpec]:
    hour, minute = (int(x) for x in settings.ml_daily_at.split(":"))
    out = []
    for name, spec in MODELS.items():
        if spec.cadence == "weekly":
            trigger = CronTrigger(
                day_of_week=settings.ml_weekly_day, hour=hour, minute=minute, timezone=TZ
            )
        else:
            trigger = CronTrigger(hour=hour, minute=minute, timezone=TZ)
        out.append(JobSpec(spec.job_id, ml_job(name), trigger))
    return out


def build_scheduler(settings: Settings) -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler(timezone=TZ, job_defaults=JOB_DEFAULTS)
    for job in jobs(settings):
        scheduler.add_job(
            job.func,
            job.trigger,
            id=job.id,
            name=job.id,
            replace_existing=True,
            max_instances=1,
            coalesce=True,
        )
    return scheduler


def start_scheduler(settings: Settings | None = None) -> AsyncIOScheduler | None:
    """Khởi động lịch trong lifespan của `api`; `SCHEDULER_ENABLED=false` (mặc định) thì bỏ qua."""
    settings = settings or get_settings()
    if not settings.scheduler_enabled:
        return None
    scheduler = build_scheduler(settings)
    scheduler.start()
    _log.info("scheduler_started", extra={"jobs": [j.id for j in scheduler.get_jobs()]})
    return scheduler


def stop_scheduler(scheduler: AsyncIOScheduler | None) -> None:
    from app.ml.runner import shutdown_executor

    if scheduler is not None and scheduler.running:
        scheduler.shutdown(wait=False)
    shutdown_executor()
