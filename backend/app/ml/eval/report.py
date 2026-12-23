"""Bảng kết quả AI và học máy cho báo cáo đồ án (story 15.3, phần 15.4; NFR-21, NFR-22, SM-C2).

    uv run python -m app.ml.eval report [--seed N] [--end YYYY-MM-DD] [--seeds 10] [--folds 3]
        [--out tệp.md] [--no-db] [--llm]

Học máy, không cần CSDL: sinh lại lịch sử hồ sơ "ml" với seed cố định, chạy năm hàm `evaluate`
(như `python -m app.ml.eval all`) và kiểm thử cuốn chiếu dự báo (như `app.ml.eval.backtest`), rồi in
bảng markdown đúng cột của `docs/demo/ket-qua-ai-ml.md`. Năm phép đánh giá ghi `model_run` với đúng
`run_id` lệnh `all` ghi (chạy lại chỉ ghi đè), trừ khi `--no-db`. Kiểm thử cuốn chiếu không ghi
CSDL: cột `run_id` là mã tất định của lần chạy (seed, số tuần thử, ngày).

AI tạo sinh chỉ chấm khi có khóa thật và thêm `--llm` (tốn lượt gọi API). `FakeLlm` đọc nhãn từ tên
tệp nên điểm của nó không đo AI: không có khóa thì bảng ghi "chờ khóa API" kèm lệnh chạy.
"""

import argparse
import asyncio
import math
import statistics
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from scipy import stats

from app.core import clock
from app.core.config import get_settings
from app.integrations.ai import resolve_provider
from app.integrations.ai.port import LlmPort
from app.integrations.ai.prompts import load_prompt
from app.ml.data import frames_from_history
from app.ml.eval import backtest
from app.ml.eval import llm as eval_llm
from app.ml.eval.__main__ import EVAL_END, record
from app.ml.features import TZ
from app.ml.models import MODELS
from app.ml.models import cluster as cluster_model
from app.ml.models import forecast as forecast_model
from app.ml.models import risk as risk_model
from app.ml.models.base import Evaluation, Metric, NotEnoughData, split_point
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate

BACKEND = Path(__file__).resolve().parents[3]

PASS, FAIL, NOTE_ONLY, PENDING = "Đạt", "Không đạt", "Không xét", "Chưa đo"
# "Gần 80%": lệch tối đa 3 điểm, cùng dung sai backtest.py dùng để nói khoảng "phủ đúng như hứa".
COVERAGE_TOL = backtest.COVERAGE_TOL

ML_HEADER = ("Chỉ số", "Yêu cầu", "Ngưỡng", "Mốc so sánh", "Kết quả", "Mốc ra", "Đạt", "`run_id`")
AI_HEADER = (
    "Chỉ số",
    "Yêu cầu",
    "Ngưỡng",
    "Số mẫu",
    "Kết quả",
    "Đạt",
    "Model, phiên bản prompt",
    "`run_id`",
)
LATENCY_HEADER = ("Việc", "Yêu cầu", "Ngưỡng", "Trung vị", "Chậm nhất", "Đạt")

# Bốn cột đầu của bảng "Học máy", chép đúng tài liệu. Dòng kiểm lùi điền số seed, số tuần.
ML_SPECS: dict[str, tuple[str, str, str, str]] = {
    "forecast": (
        "MAPE dự báo lượt thuê theo Bãi và khung giờ, tuần thử",
        "FR-43, NFR-21, SM-C2",
        "≤ 30% và tốt hơn mốc",
        "Cùng khung giờ tuần trước",
    ),
    "backtest": (
        "MAPE dự báo qua {seeds} seed × {folds} tuần, khoảng tin cậy 95%",
        "FR-43, NFR-21",
        "≤ 30%",
        "Cùng khung giờ tuần trước",
    ),
    "coverage": (
        "Độ phủ của khoảng dự báo 80%",
        "FR-43",
        "Gần 80%",
        "Khoảng Poisson 80% chưa hiệu chỉnh",
    ),
    "anomaly": (
        "Tình huống bất thường gài sẵn bắt được",
        "FR-44, NFR-22",
        "≥ 8/10",
        "Ngưỡng cố định góc nghiêng",
    ),
    "false_alarm": (
        "Tỉ lệ báo nhầm trên Chuyến bình thường",
        "FR-44",
        "Ghi số",
        "Ngưỡng cố định góc nghiêng",
    ),
    "range": (
        "Sai số trung bình quãng đường còn đi được",
        "FR-45, NFR-22",
        "≤ 20% và tốt hơn mốc",
        "Hao pin danh định (25 km scooter điện, 40 km xe đạp điện)",
    ),
    "risk": (
        "Xe hỏng thật trong 10 xe Nguy cơ cao nhất",
        "FR-49, SM-C2",
        "≥ 5/10 và hơn mốc",
        "Kiểm sau mỗi N km (10 xe chạy nhiều km nhất từ lần bảo trì); chọn ngẫu nhiên "
        "(tỉ lệ nền × 10)",
    ),
    "auc": ("AUC Nguy cơ hỏng", "FR-49", "Ghi số", ""),
    "cluster": (
        "Ba kiểu người thuê rơi đúng một nhóm (mỗi kiểu)",
        "FR-51",
        "≥ 80%, tên nhóm khớp",
        "Không có mốc, chấm theo kiểu gài sẵn",
    ),
    "riding": (
        "Sai số đoán số lần vi phạm mỗi Chuyến (Poisson deviance)",
        "FR-52",
        "Thấp hơn mốc",
        "Coi mọi Chuyến như trung bình",
    ),
    "riding_bias": (
        "Kết quả so cách lái phụ thuộc quãng đường (tương quan hạng)",
        "FR-52",
        "Thấp hơn mốc",
        "Điểm lái trung bình",
    ),
}

# Bảng "AI tạo sinh": (khóa, tác vụ, chỉ số, yêu cầu, ngưỡng).
# Dòng "summary" lấy từ lần chấm khiếu nại.
AI_SPECS = (
    ("damage", "damage", "Phân loại ảnh Báo hỏng đúng loại lỗi", "FR-42, NFR-21", "≥ 70%"),
    ("return", "return", "Chấm Ảnh trả xe đúng đạt/không đạt", "FR-47, NFR-21", "≥ 70%"),
    ("helmet", "helmet", "Chấm Ảnh đội mũ đúng có/không mũ", "FR-48, NFR-21", "≥ 70%"),
    ("complaint", "complaint", "Phân loại khiếu nại Cước đúng loại", "FR-50", "≥ 70%"),
    ("summary", "complaint", "Tóm tắt khiếu nại không bịa số", "FR-50", "30/30"),
)
# Bảng "Thời gian phản hồi": (tác vụ, việc, yêu cầu, ngưỡng giây).
LATENCY_SPECS = (
    ("chat", "Chatbot trả lời", "NFR-18", 5),
    ("damage", "Phân loại ảnh Báo hỏng", "NFR-18", 10),
    ("return", "Chấm Ảnh trả xe", "NFR-18", 10),
    ("helmet", "Chấm Ảnh đội mũ", "NFR-18", 10),
    ("complaint", "Phân loại và tóm tắt khiếu nại Cước", "FR-50", 10),
)
SYNTH_TASKS = ("return", "helmet")
LATENCY_CMD = "uv run python -m app.integrations.ai.latency"


# ---------- Định dạng ----------


def _num(v: float | None, digits: int = 1) -> str:
    if v is None or math.isnan(v):
        return "—"
    return f"{v:.{digits}f}".replace(".", ",").replace("-", "−")


def _pct(v: float | None, digits: int = 1) -> str:
    return "—" if v is None else _num(100 * v, digits) + "%"


def _verdict(ok: bool | None) -> str:
    return NOTE_ONLY if ok is None else (PASS if ok else FAIL)


def _lower_first(text: str) -> str:
    return text[:1].lower() + text[1:]


def _table(header: tuple[str, ...], rows: list[tuple[str, ...]]) -> list[str]:
    return [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join("---" for _ in header) + " |",
        *("| " + " | ".join(r) + " |" for r in rows),
    ]


# ---------- Học máy ----------


@dataclass
class MlRun:
    """Một lần đo học máy: năm bảng đánh giá trên seed chính và các tuần thử cuốn chiếu."""

    seed: int
    end: date
    evals: dict[str, Evaluation]
    scenarios: int  # số tình huống bất thường gài sẵn trong tuần thử
    folds: list[dict]
    seeds: list[int]
    n_folds: int

    def run_id(self, model: str) -> str:
        # Trùng `run_id` mà `python -m app.ml.eval all` ghi vào model_run.
        return f"eval:{model}:seed{self.seed}:{self.end}"

    @property
    def backtest_id(self) -> str:
        return (
            f"backtest:forecast:seed{self.seeds[0]}-{self.seeds[-1]}:folds{self.n_folds}:{self.end}"
        )


@dataclass(frozen=True)
class MlRow:
    spec: tuple[str, str, str, str]
    result: str
    baseline: str
    verdict: str
    run_id: str
    why: str = ""

    def cells(self) -> tuple[str, ...]:
        return (*self.spec, self.result, self.baseline, self.verdict, f"`{self.run_id}`")


def measure_ml(seed: int, end: date, seeds: int, folds: int) -> MlRun:
    frames = frames_from_history(generate("ml", seed=seed, end=end))
    evals = {name: spec.evaluate(frames, ML_SEED) for name, spec in MODELS.items()}
    test = frames.trips[frames.trips.started_at >= split_point(frames)]
    seed_list = list(range(seed, seed + seeds))
    return MlRun(
        seed=seed,
        end=end,
        evals=evals,
        scenarios=int(test.scenario.notna().sum()),
        folds=backtest.run(seed_list, folds, end),
        seeds=seed_list,
        n_folds=folds,
    )


def _metric(ev: Evaluation, key: str) -> Metric:
    return next(m for m in ev.metrics if m.key == key)


def _backtest_row(run: MlRun) -> MlRow:
    s = backtest.summarize(run.folds)
    model = np.array([m for m, _ in backtest.per_seed(run.folds).values()])  # điểm %
    mean, sd = float(model.mean()), float(model.std(ddof=1))
    lo = hi = mean
    if sd > 0:
        lo, hi = stats.t.interval(
            backtest.CONFIDENCE, len(model) - 1, loc=mean, scale=sd / math.sqrt(len(model))
        )
    name, *rest = ML_SPECS["backtest"]
    spec = (name.format(seeds=len(run.seeds), folds=run.n_folds), *rest)
    target = 100 * forecast_model.TARGET_MAPE
    return MlRow(
        spec,
        f"{_num(mean)}% (KTC 95% {_num(lo)}–{_num(hi)}%), thắng mốc {s.wins}/{len(run.folds)} "
        "tuần thử",
        f"{_num(s.base_mape)}%; mô hình hơn mốc {_num(s.diff_mean)} điểm "
        f"(KTC 95% {_num(s.ci[0])}–{_num(s.ci[1])})",
        _verdict(hi <= target),
        run.backtest_id,
        f"cận trên khoảng tin cậy {_num(hi)}% vượt {_num(target, 0)}%",
    )


def _coverage_row(run: MlRun) -> MlRow:
    """Độ phủ của khoảng đã hiệu chỉnh conformal; mốc là khoảng Poisson 80% chưa hiệu chỉnh."""
    real = float(np.mean([r["coverage"] for r in run.folds]))
    poisson = float(np.mean([r["coverage_poisson"] for r in run.folds]))
    level = forecast_model.INTERVAL
    return MlRow(
        ML_SPECS["coverage"],
        f"{_pct(real)} ({len(run.folds)} tuần thử)",
        _pct(poisson),
        _verdict(abs(real - level) <= COVERAGE_TOL),
        run.backtest_id,
        f"khoảng {_pct(level, 0)} phủ {_pct(real)} số ô, lệch {_num(100 * abs(real - level))} "
        f"điểm khỏi {_pct(level, 0)} (dung sai {_num(100 * COVERAGE_TOL, 0)} điểm). Khoảng "
        f"Poisson {_pct(level, 0)} chưa hiệu chỉnh phủ {_pct(poisson)}.",
    )


def _cluster_row(run: MlRun) -> MlRow:
    ev = run.evals["cluster"]
    parts, ok = [], True
    for persona, name in cluster_model.MAIN_PERSONAS.items():
        m = _metric(ev, f"purity_{persona}")
        ok = ok and bool(m.passed)
        renamed = not m.passed and (m.model or 0) >= cluster_model.TARGET_PURITY
        parts.append(f"{name} {_pct(m.model, 0)}" + (" (tên nhóm lệch)" if renamed else ""))
    distinct = bool(_metric(ev, "distinct_groups").passed)
    tail = "tên khớp, ba nhóm riêng" if ok and distinct else "chưa tách đủ ba nhóm riêng"
    return MlRow(
        ML_SPECS["cluster"],
        "; ".join(parts) + f"; {tail}",
        "Không có mốc",
        _verdict(ok and distinct),
        run.run_id("cluster"),
    )


def ml_rows(run: MlRun) -> list[MlRow]:
    ev = run.evals
    mape = _metric(ev["forecast"], "mape")
    hits = _metric(ev["anomaly"], "scenarios_detected")
    false_alarm = _metric(ev["anomaly"], "false_alarm_rate")
    err = _metric(ev["range"], "mean_abs_pct_error")
    top = _metric(ev["risk"], "top10_hits")
    rand = _metric(ev["risk"], "random_top10")
    auc = _metric(ev["risk"], "auc")
    k = risk_model.TOP_K
    return [
        MlRow(
            ML_SPECS["forecast"],
            _pct(mape.model),
            _pct(mape.baseline),
            _verdict(mape.passed),
            run.run_id("forecast"),
        ),
        _backtest_row(run),
        _coverage_row(run),
        MlRow(
            ML_SPECS["anomaly"],
            f"{_num(hits.model, 0)}/{run.scenarios}",
            f"{_num(hits.baseline, 0)}/{run.scenarios}",
            _verdict(hits.passed),
            run.run_id("anomaly"),
        ),
        MlRow(
            ML_SPECS["false_alarm"],
            _pct(false_alarm.model),
            _pct(false_alarm.baseline),
            NOTE_ONLY,
            run.run_id("anomaly"),
        ),
        MlRow(
            ML_SPECS["range"],
            _pct(err.model),
            _pct(err.baseline),
            _verdict(err.passed),
            run.run_id("range"),
        ),
        MlRow(
            ML_SPECS["risk"],
            f"{_num(top.model, 2)}/{k} (trung bình {risk_model.ORIGINS} mốc chấm)",
            f"Luật N km {_num(top.baseline, 2)}/{k}; ngẫu nhiên {_num(rand.model, 2)}/{k}",
            _verdict(bool(top.passed) and (top.model or 0) > (rand.model or 0)),
            run.run_id("risk"),
        ),
        MlRow(ML_SPECS["auc"], _num(auc.model, 3), "—", NOTE_ONLY, run.run_id("risk")),
        _cluster_row(run),
        *(
            MlRow(
                ML_SPECS[spec],
                _num(m.model, 2),
                _num(m.baseline, 2),
                _verdict(m.passed),
                run.run_id("riding"),
            )
            for spec, m in (
                ("riding", _metric(ev["riding"], "deviance")),
                ("riding_bias", _metric(ev["riding"], "distance_bias")),
            )
        ),
    ]


def record_ml(run: MlRun) -> None:
    for name, ev in run.evals.items():
        asyncio.run(record(ev, run.run_id(name), ML_SEED))


# ---------- AI tạo sinh ----------


@dataclass
class AiRun:
    """Phần AI: kết quả chấm khi có khóa và `--llm`; trống thì bảng ghi lý do chưa đo."""

    provider: str  # "fake" khi không có khóa
    model_cfg: str
    effort: str
    data_dir: Path = eval_llm.FIXTURES
    results: dict[str, eval_llm.EvalResult] = field(default_factory=dict)
    run_ids: dict[str, str] = field(default_factory=dict)
    skipped: str = ""  # lý do không chấm dù có khóa (ví dụ thiếu `--llm`)

    @property
    def pending(self) -> str:
        if self.provider == "fake":
            return "Chờ khóa API"
        return self.skipped or "Chưa chạy (thêm `--llm`)"


def photo_count(task: str, data_dir: Path) -> tuple[int, int]:
    if not (data_dir / f"{task}.csv").is_file():  # trong image không có tests/fixtures
        return 0, eval_llm.SAMPLES_REQUIRED
    samples = eval_llm.load_photo_samples(task, data_dir)
    have = sum((data_dir / "images" / task / s.file).is_file() for s in samples)
    return have, len(samples)


def dataset(task: str, data_dir: Path) -> str:
    """`fixtures` (đủ ảnh chụp hoặc khiếu nại), `synthetic` (ảnh vẽ) hay `missing` (thiếu ảnh)."""
    if task == "complaint":
        return "fixtures"
    have, total = photo_count(task, data_dir)
    if have == total:
        return "fixtures"
    return "synthetic" if task in SYNTH_TASKS else "missing"


def _samples_label(task: str, kind: str) -> str:
    if task == "complaint":
        return "khiếu nại soạn tay"
    return "ảnh tổng hợp" if kind == "synthetic" else "ảnh chụp"


def _llm_cmd(task: str, data_dir: Path) -> str:
    synthetic = " --synthetic" if dataset(task, data_dir) == "synthetic" else ""
    return f"uv run python -m app.ml.eval.llm --task {task}{synthetic}"


async def measure_ai(llm: LlmPort, data_dir: Path = eval_llm.FIXTURES) -> dict:
    """Chấm bốn tác vụ bằng model thật. Ảnh trả xe, đội mũ chưa đủ ảnh chụp thì dùng ảnh vẽ."""
    if llm.provider == "fake":
        raise ValueError("FakeLlm đọc nhãn từ tên tệp, không đo được AI thật")
    out: dict[str, eval_llm.EvalResult] = {}
    for task in eval_llm.TASK_FUNC:
        if dataset(task, data_dir) == "synthetic":
            from app.ml.eval.synth_photos import generate as draw

            with tempfile.TemporaryDirectory(prefix="ai-synth-") as tmp:
                draw(task, Path(tmp), data_dir)
                result = await eval_llm.run_eval(task, llm, Path(tmp))
            result.dataset = "synthetic"
        else:
            result = await eval_llm.run_eval(task, llm, data_dir)
        out[task] = result
    return out


async def record_ai(results: dict[str, eval_llm.EvalResult]) -> dict[str, str]:
    from app.core.db import dispose_engine, get_sessionmaker

    try:
        return {t: await eval_llm.record(get_sessionmaker(), r) for t, r in results.items()}
    finally:
        await dispose_engine()


def _prompt(task: str) -> str:
    func = eval_llm.TASK_FUNC[task]
    return f"prompt `{func}` v{load_prompt(func).version}"


def ai_rows(ai: AiRun) -> list[tuple[str, ...]]:
    rows = []
    for key, task, metric, req, threshold in AI_SPECS:
        result = ai.results.get(task)
        kind = dataset(task, ai.data_dir)
        if result is None:
            samples = f"30 {_samples_label(task, kind)}"
            wait = ai.pending
            if kind == "missing":
                have, total = photo_count(task, ai.data_dir)
                samples += f" (đang có {have}/{total})"
                wait += " và ảnh chụp"
            cmd = _llm_cmd(task, ai.data_dir)
            rows.append(
                (
                    metric,
                    req,
                    threshold,
                    samples,
                    f"{wait}, chạy lệnh `{cmd}`",
                    PENDING,
                    f"Chưa gọi model; {_prompt(task)}",
                    "—",
                )
            )
            continue
        m = result.metrics()
        n = int(m["n"])
        samples = f"{n} {_samples_label(task, result.dataset)}"
        if m["missing"]:
            samples += f", thiếu {m['missing']}"
        if n == 0:
            outcome, verdict = "Chưa có mẫu nào để chấm", PENDING
        elif key == "summary":
            ok = int(m["summary_consistent"])
            outcome = f"{ok}/{n} tóm tắt khớp số liệu"
            verdict = _verdict(n >= eval_llm.SAMPLES_REQUIRED and ok == n and not m["missing"])
        else:
            outcome = f"{m['correct']}/{n} = {_pct(result.accuracy)}"
            verdict = _verdict(result.passed())
        rows.append(
            (
                metric,
                req,
                threshold,
                samples,
                outcome,
                verdict,
                f"{result.model}, {_prompt(task)}",
                f"`{ai.run_ids[task]}`" if task in ai.run_ids else "chưa ghi",
            )
        )
    return rows


def latency_rows(ai: AiRun) -> list[tuple[str, ...]]:
    rows = []
    for task, job, req, limit in LATENCY_SPECS:
        result = ai.results.get(task)
        times = [r.latency_ms / 1000 for r in result.scored] if result else []
        if result is not None and not times:
            rows.append((job, req, f"≤ {limit} giây", "Chưa có mẫu nào để chấm", "—", PENDING))
            continue
        if not times:
            cmd = LATENCY_CMD if task == "chat" else _llm_cmd(task, ai.data_dir)
            wait = ai.pending if ai.provider == "fake" or task != "chat" else "Chưa chạy"
            rows.append((job, req, f"≤ {limit} giây", f"{wait}, chạy lệnh `{cmd}`", "—", PENDING))
            continue
        slowest = max(times)
        rows.append(
            (
                job,
                req,
                f"≤ {limit} giây",
                f"{_num(statistics.median(times))} giây",
                f"{_num(slowest)} giây",
                _verdict(slowest <= limit),
            )
        )
    return rows


# ---------- Ghép báo cáo ----------


def git_commit() -> str:
    try:
        head = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=BACKEND,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
        dirty = subprocess.run(
            ["git", "status", "--porcelain", "--untracked-files=no"],
            cwd=BACKEND,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "—"
    return f"`{head}`" + (" (có sửa chưa commit)" if dirty else "")


def render(run: MlRun, ai: AiRun, *, command: str, seconds: float, db_note: str) -> str:
    ml = ml_rows(run)
    ai_table = ai_rows(ai)
    last_day = run.end - timedelta(days=1)
    measured = next(iter(ai.results.values()), None)
    if measured is not None:
        ai_model = f"{measured.provider} / {measured.model}, mức suy luận {ai.effort}"
    else:
        ai_model = (
            f"Chưa gọi ({_lower_first(ai.pending)}); cấu hình `AI_MODEL` {ai.model_cfg}, "
            f"`AI_EFFORT` {ai.effort}"
        )
    prompts = ", ".join(
        f"`{func}` v{load_prompt(func).version}" for func in (*eval_llm.TASK_FUNC.values(), "chat")
    )
    lines = [
        "# Kết quả AI và học máy",
        "",
        f"Lệnh: `{command}` (chạy {seconds:.0f} giây).",
        "",
        "## Học máy",
        "",
        *_table(ML_HEADER, [r.cells() for r in ml]),
        "",
        "Cách chấm: ngưỡng lấy đúng bảng, không nới. Dòng kiểm lùi đạt khi cận trên khoảng tin cậy "
        f"95% không quá {_num(100 * forecast_model.TARGET_MAPE, 0)}%. Độ phủ đạt khi lệch "
        f"{_pct(forecast_model.INTERVAL, 0)} không quá {_num(100 * COVERAGE_TOL, 0)} điểm. "
        'Dòng "Ghi số" không có ngưỡng nên ghi "Không xét".',
        "",
        "## AI tạo sinh",
        "",
        *_table(AI_HEADER, ai_table),
        "",
        "## Thời gian phản hồi",
        "",
        *_table(LATENCY_HEADER, latency_rows(ai)),
        "",
        "## Thông tin lần chạy",
        "",
        *_table(
            ("Mục", "Giá trị"),
            [
                ("Ngày chạy", f"{clock.now().astimezone(TZ):%d/%m/%Y %H:%M}"),
                (
                    "Seed dữ liệu, ngày kết thúc lịch sử",
                    f"{run.seed}, kiểm lùi seed {run.seeds[0]}–{run.seeds[-1]}; lịch sử hồ sơ "
                    f"`ml` đến hết {last_day:%d/%m/%Y}",
                ),
                ("Seed mô hình", str(ML_SEED)),
                ("Model AI, mức suy luận", ai_model),
                ("Phiên bản prompt từng tác vụ", prompts),
                ("Luật sinh dữ liệu", "`docs/du-lieu-lich-su-hoc-may.md`"),
                ("Commit của mã", git_commit()),
                ("Ghi `model_run`", db_note),
            ],
        ),
        "",
        "## Chỉ số chưa đạt",
        "",
    ]
    failed = [r for r in ml if r.verdict == FAIL]
    lines += [
        f"- {r.spec[0]}: {(r.why or 'trượt ngưỡng ' + r.spec[2]).rstrip('.')}." for r in failed
    ]
    if not failed:
        lines.append("- Học máy: mọi chỉ số có ngưỡng đều đạt.")
    lines += [f"- {r[0]}: {r[4]} ({r[2]})." for r in ai_table if r[5] == FAIL]
    if any(r[5] == PENDING for r in ai_table):
        lines.append(
            f"- AI tạo sinh chưa đo đủ ({_lower_first(ai.pending)}). Có `ANTHROPIC_API_KEY` thì "
            "chạy `uv run python -m app.ml.eval report --llm`, hoặc từng lệnh `app.ml.eval.llm` "
            "ở cột Kết quả."
        )
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.ml.eval report")
    parser.add_argument(
        "--seed", type=int, default=DEFAULT_SEED, help="seed dữ liệu, cũng là seed kiểm lùi đầu"
    )
    parser.add_argument("--end", type=date.fromisoformat, default=EVAL_END)
    parser.add_argument("--seeds", type=int, default=10, help="số seed kiểm lùi")
    parser.add_argument("--folds", type=int, default=3, help="số tuần thử mỗi seed")
    parser.add_argument("--out", type=Path, help="ghi bảng markdown ra tệp")
    parser.add_argument("--no-db", action="store_true", help="không ghi model_run")
    parser.add_argument("--llm", action="store_true", help="chấm AI bằng model thật (cần khóa)")
    args = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    if args.seeds < 2 or args.folds < 1:
        print("Cần --seeds ≥ 2 và --folds ≥ 1", file=sys.stderr)
        return 1
    began = time.perf_counter()
    try:
        run = measure_ml(args.seed, args.end, args.seeds, args.folds)
    except NotEnoughData as e:
        print(f"Chưa đủ dữ liệu: {e}", file=sys.stderr)
        return 2

    code = 0
    if args.no_db:
        db_note = (
            "Chưa ghi (`--no-db`); lệnh `python -m app.ml.eval all` ghi đúng các `run_id` trên"
        )
    else:
        try:
            record_ml(run)
            db_note = f"Đã ghi {len(run.evals)} dòng đánh giá học máy"
        except Exception as e:  # thiếu CSDL vẫn in được bảng
            print(f"Không ghi được model_run: {type(e).__name__}: {e}", file=sys.stderr)
            db_note = f"Không ghi được ({type(e).__name__})"
            code = 1

    settings = get_settings()
    ai = AiRun(resolve_provider(settings), settings.ai_model, settings.ai_effort)
    if ai.provider != "fake" and not args.llm:
        ai.skipped = "Có khóa API, chưa chạy (thêm `--llm`)"
    if ai.provider == "fake" and args.llm:
        print(
            "Không có ANTHROPIC_API_KEY: FakeLlm không đo được AI, bỏ qua phần AI.", file=sys.stderr
        )
    if ai.provider != "fake" and args.llm:
        from app.integrations.ai import get_llm

        try:
            ai.results = asyncio.run(measure_ai(get_llm(), ai.data_dir))
        except Exception as e:  # lỗi cấu hình hay mạng: vẫn in phần học máy
            print(f"Không chấm được AI: {type(e).__name__}: {e}", file=sys.stderr)
            ai.skipped = f"Lỗi khi gọi AI ({type(e).__name__})"
            code = 1
        if ai.results and not args.no_db:
            try:
                ai.run_ids = asyncio.run(record_ai(ai.results))
            except Exception as e:
                print(f"Không ghi được model_run AI: {type(e).__name__}: {e}", file=sys.stderr)
                code = 1

    command = "uv run python -m app.ml.eval report " + " ".join(
        sys.argv[1:] if argv is None else argv
    )
    text = render(
        run,
        ai,
        command=command.strip(),
        seconds=time.perf_counter() - began,
        db_note=db_note,
    )
    if args.out:
        args.out.write_text(text, encoding="utf-8", newline="\n")
    print(text)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
