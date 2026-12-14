"""Đánh giá mô hình học máy bằng một lệnh, seed cố định (AD-22; NFR-21, NFR-22).

    uv run python -m app.ml.eval <range|anomaly|risk|forecast|cluster|all>
        [--source seed|db] [--seed N] [--end YYYY-MM-DD] [--no-db]
    uv run python -m app.ml.eval report [-h]   # bảng gộp cho báo cáo (`report.py`)

- `--source seed` (mặc định): sinh lại lịch sử hồ sơ "ml" trong bộ nhớ với seed và ngày kết thúc cố
  định, nên số in ra lần nào cũng như nhau, không cần CSDL. Đây là số đưa vào báo cáo.
- `--source db`: chấm trên dữ liệu đang có trong `hist_*` (cái màn hình đang dùng).
Bảng có cột mốc đơn giản bắt buộc. Mỗi lần chạy ghi một dòng `model_run` (kind `eval`), trừ khi
`--no-db`; `run_id` cố định theo mô hình, nguồn, seed và ngày, chạy lại chỉ ghi đè.
"""

import argparse
import asyncio
import sys
from datetime import date

from app.core import clock
from app.ml.data import HistoryFrames, frames_from_history
from app.ml.models import MODELS
from app.ml.models.base import Evaluation, Metric, NotEnoughData
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate

# Ngày kết thúc cố định của bộ số trong báo cáo.
EVAL_END = date(2026, 12, 14)


def _value(m: Metric, v: float | None) -> str:
    if v is None:
        return "—"
    if m.unit == "bool":
        return "có" if v else "không"
    if m.unit == "%":
        return f"{v * 100:.1f}%"
    return f"{v:.0f}" if float(v).is_integer() else f"{v:.2f}"


def format_table(ev: Evaluation, source: str) -> str:
    lines = [
        f"Mô hình {ev.model}: {ev.title}",
        f"Nguồn: {source}; seed mô hình {ML_SEED}",
        f"Tập kiểm thử: {ev.test_start:%d/%m/%Y %H:%M} – {ev.test_end:%d/%m/%Y %H:%M}",
        f"Thuật toán: {ev.params.get('algorithm', '')}; mốc: {ev.baseline}",
        "",
        "| Chỉ số | Mô hình | Mốc | Mục tiêu | Đạt |",
        "|---|---|---|---|---|",
    ]
    for m in ev.metrics:
        passed = "" if m.passed is None else ("có" if m.passed else "không")
        lines.append(
            f"| {m.label} | {_value(m, m.model)} | {_value(m, m.baseline)} "
            f"| {m.target} | {passed} |"
        )
    lines += ["", *ev.notes, f"Đạt mọi mục tiêu: {'có' if ev.passed else 'không'}"]
    return "\n".join(lines)


async def record(ev: Evaluation, run_id: str, seed: int) -> None:
    from app.core.db import dispose_engine, get_sessionmaker
    from app.ml.runs import RunRecord, upsert_run

    now = clock.now()
    try:
        async with get_sessionmaker()() as session, session.begin():
            await upsert_run(
                session,
                RunRecord(
                    run_id=run_id,
                    model=ev.model,
                    kind="eval",
                    trigger="cli",
                    status="succeeded",
                    params=ev.params,
                    seed=seed,
                    metrics=ev.metrics_dict(),
                    started_at=now,
                    finished_at=now,
                ),
            )
    finally:
        await dispose_engine()


async def _db_frames() -> HistoryFrames:
    from app.core.db import dispose_engine, get_sessionmaker
    from app.ml.data import load_frames

    try:
        async with get_sessionmaker()() as session:
            return await load_frames(session)
    finally:
        await dispose_engine()


def main(argv: list[str] | None = None) -> int:
    args_in = sys.argv[1:] if argv is None else argv
    if args_in[:1] == ["report"]:
        from app.ml.eval.report import main as report_main

        return report_main(args_in[1:])
    parser = argparse.ArgumentParser(
        prog="app.ml.eval", epilog="Bảng gộp cho báo cáo: python -m app.ml.eval report -h"
    )
    parser.add_argument("model", choices=[*MODELS, "all"])
    parser.add_argument("--source", choices=["seed", "db"], default="seed")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED, help="seed sinh dữ liệu")
    parser.add_argument("--end", type=date.fromisoformat, default=EVAL_END)
    parser.add_argument("--no-db", action="store_true", help="không ghi model_run")
    args = parser.parse_args(args_in)
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")

    if args.source == "seed":
        frames = frames_from_history(generate("ml", seed=args.seed, end=args.end))
        source = f"lịch sử sinh lại, hồ sơ ml, seed dữ liệu {args.seed}, hết ngày {args.end}"
        tag = f"seed{args.seed}:{args.end}"
    else:
        frames = asyncio.run(_db_frames())
        source = f"bảng hist_* trong CSDL, hết {frames.end:%d/%m/%Y}"
        tag = f"db:{frames.end:%Y-%m-%d}"

    names = list(MODELS) if args.model == "all" else [args.model]
    for i, name in enumerate(names):
        try:
            ev = MODELS[name].evaluate(frames, ML_SEED)
        except NotEnoughData as e:
            print(f"{name}: chưa đủ dữ liệu: {e}", file=sys.stderr)
            return 2
        if i:
            print()
        print(format_table(ev, source))
        if args.no_db:
            continue
        run_id = f"eval:{name}:{tag}"
        try:
            asyncio.run(record(ev, run_id, ML_SEED))
        except Exception as e:  # thiếu CSDL vẫn in được bảng
            print(f"Không ghi được model_run: {type(e).__name__}: {e}", file=sys.stderr)
            return 1
        print(f"Đã ghi model_run {run_id}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
