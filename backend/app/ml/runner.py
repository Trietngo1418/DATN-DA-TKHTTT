"""Chạy một mô hình (AD-22, AD-23): đọc lịch sử, huấn luyện ở tiến trình riêng, ghi `model_run`.

Huấn luyện chạy trong `ProcessPoolExecutor` (một tiến trình con, khởi bằng "spawn" cho giống nhau
trên Windows và Linux), nên vòng asyncio của `api` vẫn trả request trong lúc học. Mỗi lần chạy:
ghi dòng `running`, học xong ghi `succeeded` kèm chỉ số đánh giá trên tập kiểm thử và đường dẫn tệp
mô hình, lỗi thì ghi `failed` kèm lý do. `run_id` do người gọi đặt (job theo lịch dùng một
`run_id` cho mỗi chu kỳ), nên chạy lại cùng chu kỳ chỉ ghi đè đúng dòng cũ và tệp cũ.
"""

import asyncio
import logging
import multiprocessing
from concurrent.futures import Executor, ProcessPoolExecutor
from concurrent.futures.process import BrokenProcessPool
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.ml import store
from app.ml.data import HistoryFrames, load_frames
from app.ml.models import MODELS
from app.ml.runs import RunRecord, RunTrigger, upsert_run

_log = logging.getLogger(__name__)

# Seed cố định của mọi mô hình (random_state), ghi vào model_run.seed.
ML_SEED = 20261214

_executor: ProcessPoolExecutor | None = None


def executor() -> ProcessPoolExecutor:
    global _executor
    if _executor is None:
        _executor = ProcessPoolExecutor(
            max_workers=1, mp_context=multiprocessing.get_context("spawn")
        )
    return _executor


def shutdown_executor() -> None:
    global _executor
    if _executor is not None:
        _executor.shutdown(wait=False, cancel_futures=True)
        _executor = None


def train_job(
    name: str, frames: HistoryFrames, seed: int, relative: str, root: str
) -> dict[str, Any]:
    """Chạy trong tiến trình con: đánh giá trên tập kiểm thử, học trên toàn bộ, lưu joblib."""
    spec = MODELS[name]
    evaluation = spec.evaluate(frames, seed)
    fitted = spec.fit(frames, seed)
    store.save(
        {"model_name": name, "seed": seed, "data_end": frames.end, **fitted.artifact},
        relative,
        Path(root),
    )
    return {
        "params": {**evaluation.params, **fitted.params, "data_end": frames.end.isoformat()},
        "metrics": {**evaluation.metrics_dict(), "_fit": fitted.summary},
        "outputs": fitted.outputs,
    }


async def run_model(
    name: str,
    *,
    run_id: str,
    trigger: RunTrigger,
    sessionmaker: async_sessionmaker[AsyncSession],
    seed: int = ML_SEED,
    pool: Executor | None = None,
) -> RunRecord:
    spec = MODELS[name]
    record = RunRecord(
        run_id=run_id,
        model=name,
        kind=spec.kind,
        trigger=trigger,
        seed=seed,
        params={"job": spec.job_id},
        started_at=clock.now(),
    )
    async with sessionmaker() as session, session.begin():
        await upsert_run(session, record)
    outputs = None
    try:
        async with sessionmaker() as session:
            frames = await load_frames(session)
        frames.as_of = clock.now()
        relative = store.relative_path(name, run_id)
        out = await asyncio.get_running_loop().run_in_executor(
            pool or executor(),
            train_job,
            name,
            frames,
            seed,
            relative,
            str(store.models_dir()),
        )
        record.status = "succeeded"
        record.params = {"job": spec.job_id, **out["params"]}
        record.metrics = out["metrics"]
        record.artifact = relative
        outputs = out["outputs"]
    except asyncio.CancelledError:
        # Tắt app giữa lúc học: không để dòng `running` treo mãi.
        record.status = "failed"
        record.error = "cancelled: tiến trình api dừng giữa lúc học"
        record.finished_at = clock.now()
        await asyncio.shield(_save(sessionmaker, record))
        raise
    except Exception as e:
        if isinstance(e, BrokenProcessPool):
            shutdown_executor()  # tiến trình con chết: lần chạy sau tạo pool mới
        record.status = "failed"
        record.error = f"{type(e).__name__}: {e}"
        _log.warning(
            "ml_run_failed", extra={"run_id": run_id, "model": name, "error": record.error}
        )
    record.finished_at = clock.now()
    # Bảng kết quả (D15–D17) ghi cùng giao dịch với trạng thái `succeeded`: màn hình đọc lần chạy
    # thành công mới nhất không bao giờ thấy danh sách dở dang.
    from app.ml.results import PUBLISHERS

    publish = PUBLISHERS.get(name) if record.status == "succeeded" else None
    try:
        async with sessionmaker() as session, session.begin():
            await upsert_run(session, record)
            if publish is not None:
                await publish(session, run_id, outputs)
        if record.status == "succeeded":
            from app.ml import live

            live.forget(name)  # mô hình nạp sẵn (quãng đường, bất thường) đổi sang bản mới
    except Exception as e:
        # Học xong nhưng không ghi được kết quả (bảng D15–D17 hoặc chỉ số): lần chạy coi như thất
        # bại, màn hình giữ kết quả của lần thành công trước.
        record.status = "failed"
        record.metrics = {}
        # Lỗi CSDL chứa cả câu SQL và tham số: chỉ ghi tên lỗi; lỗi tự viết (ValueError) ghi lời.
        detail = f": {e}" if isinstance(e, ValueError) else ""
        record.error = f"{'publish' if publish else 'save'} {type(e).__name__}{detail}"
        _log.warning(
            "ml_publish_failed", extra={"run_id": run_id, "model": name, "error": record.error}
        )
        await _save(sessionmaker, record)
    return record


async def _save(sessionmaker: async_sessionmaker[AsyncSession], record: RunRecord) -> None:
    async with sessionmaker() as session, session.begin():
        await upsert_run(session, record)
