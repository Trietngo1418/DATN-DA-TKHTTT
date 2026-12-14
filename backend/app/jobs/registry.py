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
from app.modules.fleet import mqtt as fleet_mqtt
from app.modules.fleet import status
from app.modules.simcontrol import service as simcontrol
from app.modules.trips import service as trips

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


async def reservations_expire() -> None:
    async with get_sessionmaker()() as s, s.begin():
        expired = await trips.expire_due(s)
    if expired:
        log.info("reservations expired", extra={"count": expired})


async def sim_publish_fleet() -> None:
    # Làm mới tin giữ lại `sim/control/fleet`: Xe thêm lúc chạy (kể cả qua lệnh CLI) cũng tới
    # Trình giả lập trong tối đa một phút.
    if fleet_mqtt.connected():
        await simcontrol.publish_fleet(get_sessionmaker())


def jobs() -> list[JobSpec]:
    st = get_settings()
    return [
        JobSpec("fleet.status_scan", fleet_status_scan, st.status_scan_seconds),
        JobSpec("reservations.expire", reservations_expire, st.reservation_expire_seconds),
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
    scheduler = build_scheduler()
    scheduler.start()
    log.info("scheduler started", extra={"jobs": [j.id for j in scheduler.get_jobs()]})
    try:
        yield scheduler
    finally:
        scheduler.shutdown(wait=False)
