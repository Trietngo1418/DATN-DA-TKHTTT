"""Mọi việc định kỳ đăng ký ở đây (AD-23): một `AsyncIOScheduler` (APScheduler 3.11) trong tiến
trình `api`, mỗi job `max_instances=1`, `coalesce=True`. Bật bằng `SCHEDULER_ENABLED` (compose
bật cho api; kiểm thử và CLI không chạy job).

Hai loại job:
- Job nghiệp vụ theo chu kỳ giây (`interval_jobs`): mỗi job tự mở một giao dịch và gọi service.
- Job học máy theo giờ cố định (`ml_jobs`): `run_id` theo chu kỳ (`ml.risk.run:2026-12-14`,
  `ml.cluster.run:2026-W51`), chạy lại cùng chu kỳ chỉ ghi đè đúng dòng `model_run` và tệp mô hình
  cũ. Giờ chạy lấy từ `.env` (`ML_DAILY_AT`, `ML_WEEKLY_DAY`). Mã học máy nạp chậm (scikit-learn).
  Máy demo hay tắt hay ngủ lúc 02:00: job trễ vẫn chạy khi máy thức (không giới hạn trễ), và lúc
  api khởi động thì chạy bù mô hình nào chưa có lần thành công từ mốc lịch gần nhất
  (`startup.catch_up`), để chữ "Mô hình tự chạy mỗi ngày" luôn đúng.
- Dữ liệu demo: Chuyến mẫu nối tới hết hôm qua (`seed.extend_trips`, 00:20 và lúc khởi động),
  chạy `python -m app.cli seed-trips --extend` ở tiến trình riêng vì lệnh seed đặt đồng hồ giả
  cho cả tiến trình. CSDL không có Chuyến mẫu thì lệnh không làm gì.
"""

import asyncio
import logging
import sys
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from apscheduler.triggers.date import DateTrigger
from apscheduler.triggers.interval import IntervalTrigger
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import Settings, get_settings
from app.core.db import get_sessionmaker
from app.modules.fleet import alerts, commands, status
from app.modules.fleet import mqtt as fleet_mqtt
from app.modules.simcontrol import service as simcontrol
from app.modules.trips import long_trips
from app.modules.trips import service as trips

log = logging.getLogger(__name__)
TZ = ZoneInfo("Asia/Ho_Chi_Minh")
Cadence = Literal["daily", "weekly"]


@dataclass(frozen=True, slots=True)
class JobSpec:
    id: str
    func: Callable[[], Awaitable[object]]
    trigger: IntervalTrigger | CronTrigger | DateTrigger
    # Giây được phép trễ; None là chạy dù trễ bao lâu (máy ngủ qua giờ chạy).
    misfire_grace_time: int | None = 30


# --- Job nghiệp vụ ---------------------------------------------------------------------------


async def fleet_status_scan() -> None:
    # Không nối broker thì không nghe được Xe nào: không kết luận mất kết nối.
    if not fleet_mqtt.connected():
        return
    async with get_sessionmaker()() as s, s.begin():
        changed = await status.scan_offline(s)
    if changed:
        log.info("fleet status scan", extra={"changed": changed})


async def reservations_expire() -> None:
    async with get_sessionmaker()() as s, s.begin():
        expired = await trips.expire_due(s)
    if expired:
        log.info("reservations expired", extra={"count": expired})


async def commands_expire() -> None:
    # Chạy cả khi mất broker: lệnh không tới được Xe vẫn phải thành thất bại sau 30 giây (FR-40).
    async with get_sessionmaker()() as s, s.begin():
        await commands.expire_overdue(s)


async def ml_anomaly_step(session: AsyncSession) -> object:
    # Học máy chấm Isolation Forest trong `alerts.scan` rồi gọi `fleet.open_alert` (AD-10, FR-44).
    from app.ml import live

    return await live.anomaly_scan(session)


alerts.register_scan_step(long_trips.scan)
alerts.register_scan_step(ml_anomaly_step)


async def alerts_scan() -> None:
    # Mất broker thì không nghe được Xe nào: vẫn quét pin, bỏ kết luận mất kết nối.
    await alerts.run_scan(get_sessionmaker(), check_offline=fleet_mqtt.connected())


async def media_retention() -> None:
    from app.modules.trips import photos

    await photos.run_retention(get_sessionmaker())


async def sim_publish_fleet() -> None:
    # Làm mới tin giữ lại `sim/control/fleet`: Xe thêm lúc chạy (kể cả qua lệnh CLI) cũng tới
    # Trình giả lập trong tối đa một phút.
    if fleet_mqtt.connected():
        await simcontrol.publish_fleet(get_sessionmaker())


def interval_jobs(settings: Settings) -> list[JobSpec]:
    def every(seconds: float) -> IntervalTrigger:
        return IntervalTrigger(seconds=seconds, timezone=TZ)

    return [
        JobSpec("fleet.status_scan", fleet_status_scan, every(settings.status_scan_seconds)),
        JobSpec(
            "reservations.expire", reservations_expire, every(settings.reservation_expire_seconds)
        ),
        JobSpec("sim.publish_fleet", sim_publish_fleet, every(60)),
        JobSpec("alerts.scan", alerts_scan, every(settings.alerts_scan_seconds)),
        JobSpec("commands.expire", commands_expire, every(1)),
        # NFR-24: hằng ngày lúc 03:10 giờ Việt Nam.
        JobSpec(
            "media.retention",
            media_retention,
            CronTrigger(hour=3, minute=10, timezone=TZ),
            misfire_grace_time=3600,
        ),
    ]


# --- Job học máy -----------------------------------------------------------------------------


def cycle_run_id(job_id: str, cadence: Cadence, at: datetime) -> str:
    """`run_id` của chu kỳ chứa `at` (theo giờ Việt Nam): ngày với job hằng ngày, tuần ISO với job
    hằng tuần."""
    local = at.astimezone(TZ)
    if cadence == "weekly":
        year, week, _ = local.isocalendar()
        return f"{job_id}:{year}-W{week:02d}"
    return f"{job_id}:{local:%Y-%m-%d}"


def ml_job(name: str) -> Callable[[], Awaitable[object]]:
    from app.ml.models import MODELS

    spec = MODELS[name]

    async def run() -> object:
        from app.ml.runner import run_model

        run_id = cycle_run_id(spec.job_id, spec.cadence, clock.now())
        record = await run_model(
            name, run_id=run_id, trigger="schedule", sessionmaker=get_sessionmaker()
        )
        log.info("ml_job_done", extra={"run_id": run_id, "status": record.status})
        return record

    run.__name__ = spec.job_id.replace(".", "_")
    return run


def ml_jobs(settings: Settings) -> list[JobSpec]:
    from app.ml.models import MODELS

    hour, minute = (int(x) for x in settings.ml_daily_at.split(":"))
    out = []
    for name, spec in MODELS.items():
        if spec.cadence == "weekly":
            trigger = CronTrigger(
                day_of_week=settings.ml_weekly_day, hour=hour, minute=minute, timezone=TZ
            )
        else:
            trigger = CronTrigger(hour=hour, minute=minute, timezone=TZ)
        out.append(JobSpec(spec.job_id, ml_job(name), trigger, misfire_grace_time=None))
    return out


WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def last_due(cadence: Cadence, settings: Settings, now: datetime) -> datetime:
    """Mốc lịch gần nhất không sau `now` (giờ Việt Nam): hằng ngày lúc `ML_DAILY_AT`, hằng tuần
    thêm đúng thứ `ML_WEEKLY_DAY`."""
    hour, minute = (int(x) for x in settings.ml_daily_at.split(":"))
    local = now.astimezone(TZ)
    due = local.replace(hour=hour, minute=minute, second=0, microsecond=0)
    step = timedelta(days=1)
    if cadence == "weekly":
        due -= timedelta(days=(local.weekday() - WEEKDAYS.index(settings.ml_weekly_day)) % 7)
        step = timedelta(days=7)
    return due - step if due > local else due


async def stale_models(session: AsyncSession, settings: Settings, now: datetime) -> list[str]:
    """Mô hình đã từng chạy thành công nhưng lần thành công mới nhất bắt đầu trước mốc lịch gần
    nhất: cần chạy bù. Mô hình chưa từng thành công (CSDL chưa có lịch sử) thì không chạy bù."""
    from app.ml.models import MODELS
    from app.ml.runs import latest_run

    out = []
    for name, spec in MODELS.items():
        latest = await latest_run(session, name)
        if latest is not None and latest.started_at < last_due(spec.cadence, settings, now):
            out.append(name)
    return out


async def ml_catch_up() -> list[str]:
    settings = get_settings()
    async with get_sessionmaker()() as s:
        names = await stale_models(s, settings, clock.now())
    for name in names:
        await ml_job(name)()
    if names:
        log.info("ml_catch_up", extra={"models": names})
    return names


# --- Dữ liệu demo ----------------------------------------------------------------------------

BACKEND = Path(__file__).resolve().parents[2]


async def seed_extend_trips() -> int:
    """Chạy `seed-trips --extend` ở tiến trình con. Trả mã thoát."""
    proc = await asyncio.create_subprocess_exec(
        sys.executable,
        "-m",
        "app.cli",
        "seed-trips",
        "--extend",
        cwd=str(BACKEND),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
    )
    out, _ = await proc.communicate()
    text = out.decode("utf-8", "replace").strip()
    if proc.returncode:
        log.warning("seed_extend_failed", extra={"code": proc.returncode, "output": text[-500:]})
    elif text:
        log.info("seed_extend", extra={"output": text[-500:]})
    return proc.returncode or 0


async def startup_catch_up() -> None:
    """Lúc api khởi động: nối Chuyến mẫu tới hôm qua, rồi chạy bù mô hình đã lỡ lịch."""
    await seed_extend_trips()
    await ml_catch_up()


def demo_jobs(settings: Settings) -> list[JobSpec]:
    return [
        JobSpec(
            "seed.extend_trips",
            seed_extend_trips,
            CronTrigger(hour=0, minute=20, timezone=TZ),
            misfire_grace_time=None,
        ),
        # Chờ một phút sau khởi động: MQTT, SSE lên trước, lần học máy không tranh lúc khởi động.
        JobSpec(
            "startup.catch_up",
            startup_catch_up,
            DateTrigger(run_date=clock.now() + timedelta(seconds=60), timezone=TZ),
            misfire_grace_time=None,
        ),
    ]


# --- Lịch ------------------------------------------------------------------------------------


def jobs(settings: Settings) -> list[JobSpec]:
    return [*interval_jobs(settings), *ml_jobs(settings), *demo_jobs(settings)]


def build_scheduler(settings: Settings | None = None) -> AsyncIOScheduler:
    settings = settings or get_settings()
    scheduler = AsyncIOScheduler(timezone=TZ, job_defaults={"max_instances": 1, "coalesce": True})
    for job in jobs(settings):
        scheduler.add_job(
            job.func,
            job.trigger,
            id=job.id,
            name=job.id,
            replace_existing=True,
            max_instances=1,
            coalesce=True,
            misfire_grace_time=job.misfire_grace_time,
        )
    return scheduler


def start_scheduler(settings: Settings | None = None) -> AsyncIOScheduler | None:
    """Khởi động lịch; `SCHEDULER_ENABLED=false` (mặc định) thì bỏ qua."""
    settings = settings or get_settings()
    if not settings.scheduler_enabled:
        return None
    scheduler = build_scheduler(settings)
    scheduler.start()
    log.info("scheduler started", extra={"jobs": [j.id for j in scheduler.get_jobs()]})
    return scheduler


def stop_scheduler(scheduler: AsyncIOScheduler | None) -> None:
    if scheduler is not None and scheduler.running:
        scheduler.shutdown(wait=False)
    # Lần chạy tay (nút "Chạy lại") dùng tiến trình học máy cả khi lịch tắt: luôn đóng pool.
    from app.ml.runner import shutdown_executor

    shutdown_executor()


@asynccontextmanager
async def run() -> AsyncIterator[AsyncIOScheduler | None]:
    # Job mỗi giây (`commands.expire`): bỏ log INFO "Running job…" của APScheduler.
    logging.getLogger("apscheduler.executors.default").setLevel(logging.WARNING)
    scheduler = start_scheduler()
    try:
        yield scheduler
    finally:
        from app.ml import manual

        await manual.shutdown()  # lần chạy tay dở dang ghi `failed` trước khi đóng engine
        stop_scheduler(scheduler)
