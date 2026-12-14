"""Chạy lại một mô hình theo yêu cầu (nút "Chạy lại", `trigger=manual`).

Request ghi ngay dòng `model_run` trạng thái `running` rồi trả `run_id`; việc học chạy nền trong
tiến trình học máy (như job theo lịch), màn hình hỏi `GET /staff/ml/runs/{run_id}` tới khi xong.
Mỗi mô hình chỉ một lần chạy tay cùng lúc trong tiến trình `api`; bấm lần hai khi chưa xong
thì nhận 409.
"""

import asyncio
import logging
import secrets

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.core.errors import AppError
from app.ml.runs import RunRecord, upsert_run

_log = logging.getLogger(__name__)

# Mô hình → (run_id, việc nền). Việc nền là None trong lúc đang ghi dòng `running` (đã giữ chỗ).
_tasks: dict[str, tuple[str, asyncio.Task | None]] = {}


def running(name: str) -> str | None:
    """`run_id` của lần chạy tay đang chạy của mô hình, nếu có."""
    entry = _tasks.get(name)
    if entry is None or (entry[1] is not None and entry[1].done()):
        return None
    return entry[0]


def manual_run_id(name: str) -> str:
    from app.ml.models import MODELS

    return f"{MODELS[name].job_id}:manual:{clock.now():%Y%m%dT%H%M%S}-{secrets.token_hex(3)}"


async def start(session: AsyncSession, name: str) -> RunRecord:
    """Ghi dòng `running` rồi chạy nền; trả bản ghi để router trả `run_id`."""
    from app.ml.models import MODELS
    from app.ml.runner import ML_SEED, run_model

    if (current := running(name)) is not None:
        raise AppError(
            "ML_RUN_IN_PROGRESS",
            "model run already in progress",
            status_code=409,
            details={"run_id": current},
        )
    spec = MODELS[name]
    record = RunRecord(
        run_id=manual_run_id(name),
        model=name,
        kind=spec.kind,
        trigger="manual",
        seed=ML_SEED,
        params={"job": spec.job_id},
        started_at=clock.now(),
    )
    # Giữ chỗ trước mọi `await`: hai request cùng lúc thì request sau nhận 409.
    _tasks[name] = (record.run_id, None)
    try:
        async with session.begin():
            await upsert_run(session, record)
    except BaseException:
        _tasks.pop(name, None)
        raise
    # Phiên của request đóng khi trả lời: việc nền mở phiên mới trên cùng engine.
    sessionmaker = async_sessionmaker(session.bind, expire_on_commit=False)

    async def go() -> RunRecord | None:
        try:
            return await run_model(
                name, run_id=record.run_id, trigger="manual", sessionmaker=sessionmaker
            )
        except Exception:
            _log.exception("ml_manual_run_crashed", extra={"run_id": record.run_id})
            return None

    _tasks[name] = (record.run_id, asyncio.create_task(go(), name=record.run_id))
    return record


async def wait(name: str) -> None:
    """Đợi lần chạy tay đang chạy của mô hình (dùng trong kiểm thử)."""
    entry = _tasks.get(name)
    if entry is not None and entry[1] is not None:
        await asyncio.gather(entry[1], return_exceptions=True)


async def shutdown() -> None:
    """Lúc tắt app: hủy các lần chạy tay chưa xong (runner ghi `failed`), đợi chúng dừng."""
    tasks = [t for _, t in _tasks.values() if t is not None and not t.done()]
    for t in tasks:
        t.cancel()
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)
    _tasks.clear()
