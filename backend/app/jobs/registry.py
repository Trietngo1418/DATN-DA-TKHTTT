"""Danh sách job định kỳ trên một `AsyncIOScheduler` (AD-23): `max_instances=1`, `coalesce=True`,
job chạy lại cùng chu kỳ không đổi kết quả. Mỗi job tự mở một giao dịch và gọi service.

Bật bằng `SCHEDULER_ENABLED` (compose bật cho api; kiểm thử và CLI không chạy job).
"""

import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import UTC

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.core.config import get_settings
from app.core.db import get_sessionmaker
from app.modules.fleet import commands, status
from app.modules.fleet import mqtt as fleet_mqtt
from app.modules.simcontrol import service as simcontrol

log = logging.getLogger(__name__)


@dataclass(frozen=True, slots=True)
class JobSpec:
    id: str
    fn: Callable[[], Awaitable[object]]
    seconds: float


async def fleet_status_scan() -> None:
    # Không nối broker thì không nghe được Xe nào: không kết luận mất kết nối.
    if not fleet_mqtt.connected():
        return
    async with get_sessionmaker()() as s, s.begin():
        changed = await status.scan_offline(s)
    if changed:
        log.info("fleet status scan", extra={"changed": changed})


async def commands_expire() -> None:
    # Chạy cả khi mất broker: lệnh không tới được Xe vẫn phải thành thất bại sau 30 giây (FR-40).
    async with get_sessionmaker()() as s, s.begin():
        await commands.expire_overdue(s)


async def sim_publish_fleet() -> None:
    # Làm mới tin giữ lại `sim/control/fleet`: Xe thêm lúc chạy (kể cả qua lệnh CLI) cũng tới
    # Trình giả lập trong tối đa một phút.
    if fleet_mqtt.connected():
        await simcontrol.publish_fleet(get_sessionmaker())


def jobs() -> list[JobSpec]:
    st = get_settings()
    return [
        JobSpec("fleet.status_scan", fleet_status_scan, st.status_scan_seconds),
        JobSpec("commands.expire", commands_expire, 1),
        JobSpec("sim.publish_fleet", sim_publish_fleet, 60),
    ]


def build_scheduler() -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler(
        timezone=UTC,
        job_defaults={"max_instances": 1, "coalesce": True, "misfire_grace_time": 30},
    )
    for spec in jobs():
        scheduler.add_job(spec.fn, "interval", seconds=spec.seconds, id=spec.id, name=spec.id)
    return scheduler


@asynccontextmanager
async def run() -> AsyncIterator[AsyncIOScheduler | None]:
    if not get_settings().scheduler_enabled:
        yield None
        return
    # Job mỗi giây (`commands.expire`): bỏ log INFO "Running job…" của APScheduler.
    logging.getLogger("apscheduler.executors.default").setLevel(logging.WARNING)
    scheduler = build_scheduler()
    scheduler.start()
    log.info("scheduler started", extra={"jobs": [j.id for j in scheduler.get_jobs()]})
    try:
        yield scheduler
    finally:
        scheduler.shutdown(wait=False)
