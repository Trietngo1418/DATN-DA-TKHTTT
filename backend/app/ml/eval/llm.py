"""Đánh giá bốn tính năng AI trên bộ mẫu gán nhãn (story 9.1, phần 9.2; NFR-21, FR-50).

Chạy: `uv run python -m app.ml.eval.llm --task damage|return|helmet|complaint`

Ảnh đội mũ và Ảnh trả xe (story 9.4, 9.5) chưa có ảnh chụp thật: thêm `--synthetic` để chấm 30 ảnh
vẽ tổng hợp có nhãn (`app/ml/eval/synth_photos.py`) thay cho `tests/fixtures/ai/images/`. Dòng
`model_run` ghi `params.dataset = "synthetic"` để không lẫn với số đo trên ảnh thật.

Gọi adapter theo `AI_PROVIDER` (có khóa thì là model thật), in bảng đúng/sai từng mẫu và tỉ lệ
đúng, rồi ghi một dòng `model_run` (kind `eval`) kèm phiên bản prompt và model. Với khiếu nại,
script còn kiểm mọi con số trong tóm tắt có trong dữ liệu Chuyến hoặc lời khiếu nại.
Với `AI_PROVIDER=fake` kết quả phải là 100% (kiểm thử khung script).
"""

import argparse
import asyncio
import contextlib
import csv
import json
import re
import sys
import tempfile
import uuid
from collections.abc import Awaitable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock
from app.integrations.ai import get_llm
from app.integrations.ai.port import LlmPort, Photo, TripFacts
from app.integrations.ai.prompts import load_prompt

# backend/app/ml/eval/llm.py -> parents[3] là backend/.
FIXTURES = Path(__file__).resolve().parents[3] / "tests" / "fixtures" / "ai"

EvalTask = Literal["damage", "return", "helmet", "complaint"]
TASK_FUNC = {
    "damage": "classify_damage_photo",
    "return": "check_return_photo",
    "helmet": "check_helmet_photo",
    "complaint": "triage_complaint",
}
MEDIA_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
CONCURRENCY = 4
TARGET = 0.70  # NFR-21: mỗi tính năng AI đúng ít nhất 70% trên 30 mẫu
SAMPLES_REQUIRED = 30
CIRCULAR_NOTE = (
    "FakeLlm đọc nhãn từ tên tệp: tỉ lệ trên chỉ kiểm khung chạy, không đo độ chính xác."
)


@dataclass
class Row:
    sample: str
    expected: str
    got: str = ""
    correct: bool = False
    latency_ms: int = 0
    error: str | None = None
    missing: bool = False
    # Riêng khiếu nại: số trong tóm tắt có khớp dữ liệu không.
    summary_ok: bool | None = None
    note: str = ""


@dataclass
class EvalResult:
    task: EvalTask
    provider: str
    model: str
    prompt_version: int
    rows: list[Row] = field(default_factory=list)
    dataset: str = "fixtures"

    @property
    def scored(self) -> list[Row]:
        return [r for r in self.rows if not r.missing]

    @property
    def accuracy(self) -> float:
        scored = self.scored
        return sum(r.correct for r in scored) / len(scored) if scored else 0.0

    @property
    def circular(self) -> bool:
        """`FakeLlm` đọc nhãn từ tên tệp: điểm của nó chỉ kiểm khung chạy, không đo AI."""
        return self.provider == "fake"

    def passed(self) -> bool | None:
        """Đạt NFR-21: đủ 30 mẫu, không thiếu ảnh, đúng ≥ 70%. None khi chấm bằng `FakeLlm`."""
        if self.circular:
            return None
        n, missing = len(self.scored), len(self.rows) - len(self.scored)
        return missing == 0 and n >= SAMPLES_REQUIRED and self.accuracy >= TARGET

    def metrics(self) -> dict[str, object]:
        scored = self.scored
        out: dict[str, object] = {
            "n": len(scored),
            "correct": sum(r.correct for r in scored),
            "accuracy": round(self.accuracy, 4),
            "missing": len(self.rows) - len(scored),
            "errors": sum(r.error is not None for r in scored),
            "latency_ms_max": max((r.latency_ms for r in scored), default=0),
            "target": TARGET,
            "passed": self.passed(),
        }
        if self.task == "damage":
            out["severity_correct"] = sum("mức đúng" in r.note for r in scored)
        if self.task == "complaint":
            out["summary_consistent"] = sum(bool(r.summary_ok) for r in scored)
        return out


# ---------- Kiểm số liệu trong tóm tắt khiếu nại ----------

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


def _number_values(token: str) -> set[float]:
    """Đọc số kiểu Việt: dấu chấm ngăn nghìn (12.500), dấu phẩy thập phân (2,4)."""
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", token):
        return {float(token.replace(".", ""))}
    with contextlib.suppress(ValueError):
        return {float(token.replace(",", "."))}
    return set()


def allowed_numbers(content: str, trip: TripFacts) -> set[float]:
    """Số được phép xuất hiện: dữ liệu Chuyến (cả dạng km, nghìn đồng, giờ) và số người thuê nói."""
    allowed: set[float] = {trip.minutes, trip.distance_m, trip.fare}
    allowed |= {round(trip.distance_m / 1000, 1), round(trip.distance_m / 1000, 2)}
    allowed |= {round(trip.fare / 1000, 1)}
    if trip.estimated_fare is not None:
        allowed |= {trip.estimated_fare, round(trip.estimated_fare / 1000, 1)}
    for at in (trip.started_at, trip.ended_at, *(d.created_at for d in trip.damage_reports)):
        allowed |= {at.hour, at.minute, at.day, at.month, at.year}
    for token in _NUMBER.findall(content):
        allowed |= _number_values(token)
    for d in trip.damage_reports:
        for token in _NUMBER.findall(d.description):
            allowed |= _number_values(token)
    return allowed


def summary_numbers_ok(summary: str, content: str, trip: TripFacts) -> tuple[bool, list[str]]:
    allowed = allowed_numbers(content, trip)
    wrong = [
        token
        for token in _NUMBER.findall(summary)
        if not any(abs(v - a) < 0.051 for v in _number_values(token) for a in allowed)
    ]
    return not wrong, wrong


# ---------- Nạp bộ mẫu ----------


@dataclass
class PhotoSample:
    file: str
    label: str
    severity: str | None = None


def load_photo_samples(task: EvalTask, data_dir: Path) -> list[PhotoSample]:
    with (data_dir / f"{task}.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    if task == "damage":
        return [PhotoSample(r["file"], r["category"], r["severity"]) for r in rows]
    return [PhotoSample(r["file"], r["label"]) for r in rows]


def load_complaints(data_dir: Path) -> list[dict]:
    return json.loads((data_dir / "complaints.json").read_text(encoding="utf-8"))


# ---------- Chạy ----------


async def _photo_row(llm: LlmPort, task: EvalTask, s: PhotoSample, data_dir: Path) -> Row:
    path = data_dir / "images" / task / s.file
    expected = f"{s.label}/{s.severity}" if s.severity else s.label
    if not path.is_file():
        return Row(sample=s.file, expected=expected, missing=True, note="thiếu ảnh")
    media = MEDIA_TYPES.get(path.suffix.lower())
    if media is None:
        return Row(sample=s.file, expected=expected, missing=True, note="định dạng ảnh lạ")
    photo = Photo(filename=s.file, media_type=media, data=path.read_bytes())
    if task == "damage":
        v = await llm.classify_damage_photo(photo)
        got = f"{v.category or '-'}/{v.severity or '-'}"
        note = "mức đúng" if v.severity == s.severity else ""
        correct = v.category == s.label
        meta = v.meta
    else:
        fn = llm.check_return_photo if task == "return" else llm.check_helmet_photo
        p = await fn(photo)
        got, correct, note, meta = p.verdict, p.verdict == s.label, "", p.meta
    return Row(s.file, expected, got, correct, meta.latency_ms, meta.error, note=note)


async def _complaint_row(llm: LlmPort, sample: dict) -> Row:
    trip = TripFacts.model_validate(sample["trip"])
    t = await llm.triage_complaint(sample["content"], trip)
    row = Row(
        sample=sample["id"],
        expected=sample["label"],
        got=t.category.value,
        correct=t.category.value == sample["label"],
        latency_ms=t.meta.latency_ms,
        error=t.meta.error,
    )
    if t.summary:
        row.summary_ok, wrong = summary_numbers_ok(t.summary, sample["content"], trip)
        if wrong:
            row.note = "số lạ: " + ", ".join(wrong)
    else:
        row.summary_ok = False
        row.note = "không có tóm tắt"
    return row


async def run_eval(
    task: EvalTask, llm: LlmPort, data_dir: Path = FIXTURES, limit: int | None = None
) -> EvalResult:
    prompt = load_prompt(TASK_FUNC[task])
    result = EvalResult(task, llm.provider, llm.model, prompt.version)
    gate = asyncio.Semaphore(CONCURRENCY)

    async def one(coro: Awaitable[Row]) -> Row:
        async with gate:
            return await coro

    if task == "complaint":
        samples = load_complaints(data_dir)[:limit]
        jobs = [one(_complaint_row(llm, s)) for s in samples]
    else:
        photos = load_photo_samples(task, data_dir)[:limit]
        jobs = [one(_photo_row(llm, task, s, data_dir)) for s in photos]
    result.rows = list(await asyncio.gather(*jobs))
    return result


def format_table(result: EvalResult) -> str:
    lines = [
        f"Đánh giá {result.task}: {result.provider} / {result.model}, "
        f"prompt {TASK_FUNC[result.task]} v{result.prompt_version}",
        f"{'mẫu':<28} {'nhãn':<20} {'AI':<20} {'đúng':<5} {'ms':>6}  ghi chú",
    ]
    for r in result.rows:
        mark = "-" if r.missing else ("đúng" if r.correct else "sai")
        note = ", ".join(x for x in (r.note, r.error and f"lỗi {r.error}") if x)
        lines.append(
            f"{r.sample:<28} {r.expected:<20} {r.got:<20} {mark:<5} {r.latency_ms:>6}  {note}"
        )
    m = result.metrics()
    lines.append(
        f"Tỉ lệ đúng: {m['correct']}/{m['n']} = {result.accuracy:.1%} (mốc NFR-21: 70%)"
        + (f"; thiếu {m['missing']} ảnh" if m["missing"] else "")
    )
    if result.task == "complaint":
        lines.append(f"Tóm tắt khớp số liệu Chuyến: {m['summary_consistent']}/{m['n']}")
    if result.task == "damage":
        lines.append(f"Đúng cả mức: {m['severity_correct']}/{m['n']}")
    return "\n".join(lines)


async def record(session_factory: async_sessionmaker[AsyncSession], result: EvalResult) -> str:
    from app.ml.runs import RunRecord, upsert_run

    now = clock.now()
    run_id = f"eval:llm.{result.task}:{now:%Y%m%dT%H%M%S}:{uuid.uuid4().hex[:6]}"
    async with session_factory() as session, session.begin():
        await upsert_run(
            session,
            RunRecord(
                run_id=run_id,
                model=f"llm.{result.task}",
                kind="eval",
                trigger="cli",
                status="succeeded",
                params={
                    "task": TASK_FUNC[result.task],
                    "provider": result.provider,
                    "ai_model": result.model,
                    "prompt_version": result.prompt_version,
                    "dataset": result.dataset,
                    "circular": result.circular,
                },
                metrics=result.metrics(),
                started_at=now,
                finished_at=now,
            ),
        )
    return run_id


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="app.ml.eval.llm")
    parser.add_argument("--task", required=True, choices=list(TASK_FUNC))
    parser.add_argument("--data-dir", type=Path, default=FIXTURES)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--no-db", action="store_true", help="không ghi model_run")
    parser.add_argument(
        "--synthetic",
        action="store_true",
        help="helmet, return: chấm 30 ảnh vẽ tổng hợp có nhãn thay cho ảnh chụp",
    )
    args = parser.parse_args(argv)
    if args.synthetic and args.task not in ("helmet", "return"):
        parser.error("--synthetic chỉ dùng cho --task helmet hoặc return")
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")

    async def evaluate() -> EvalResult:
        if not args.synthetic:
            return await run_eval(args.task, get_llm(), args.data_dir, args.limit)
        from app.ml.eval.synth_photos import generate

        with tempfile.TemporaryDirectory(prefix="ai-synth-") as tmp:
            generate(args.task, Path(tmp), args.data_dir)
            result = await run_eval(args.task, get_llm(), Path(tmp), args.limit)
        result.dataset = "synthetic"
        return result

    async def go() -> int:
        result = await evaluate()
        print(format_table(result))
        if result.dataset == "synthetic":
            print("Bộ ảnh: 30 ảnh vẽ tổng hợp (không phải ảnh chụp), xem synth_photos.py.")
        if not result.scored:
            print("Chưa có mẫu nào để chấm (xem tests/fixtures/ai/CREDITS.md).", file=sys.stderr)
            return 2
        if result.circular:
            print(CIRCULAR_NOTE)
        # Chưa đạt NFR-21 (dưới 70%, thiếu ảnh hay chưa đủ 30 mẫu) thì thoát mã 3.
        gate = 3 if result.passed() is False else 0
        if args.no_db:
            return gate
        from app.core.db import dispose_engine, get_sessionmaker

        try:
            run_id = await record(get_sessionmaker(), result)
        except Exception as e:  # thiếu CSDL vẫn in được bảng
            print(f"Không ghi được model_run: {type(e).__name__}: {e}", file=sys.stderr)
            return 1
        finally:
            await dispose_engine()
        print(f"Đã ghi model_run {run_id}")
        return gate

    return asyncio.run(go())


if __name__ == "__main__":
    raise SystemExit(main())
