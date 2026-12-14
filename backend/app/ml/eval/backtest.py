"""Kiểm thử cuốn chiếu cho dự báo lượt thuê (C2): nhiều seed dữ liệu × nhiều tuần thử.

    uv run python -m app.ml.eval.backtest forecast [--seeds 10] [--folds 3] [--first-seed N]
        [--end YYYY-MM-DD] [--out tệp.md]

Mỗi seed sinh lại lịch sử hồ sơ "ml" trong bộ nhớ, không cần CSDL. Trong một seed, `folds` tuần
cuối lần lượt làm tuần thử; mô hình chỉ học các ngày trước tuần thử (cửa sổ mở rộng). Tuần cuối
cùng trùng số của `python -m app.ml.eval forecast`. Ba tuần trong một seed dùng chung một lịch sử
nên không độc lập: khoảng tin cậy t và kiểm định t ghép cặp tính trên trung bình mỗi seed.
"""

import argparse
import math
import sys
import time
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from scipy import stats

from app.ml.data import frames_from_history
from app.ml.eval.__main__ import EVAL_END
from app.ml.models import forecast
from app.ml.models.base import NotEnoughData
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate

CONFIDENCE = 0.95
HALF_WIDTH = 0.5  # điểm phần trăm: độ chính xác muốn có cho chênh MAPE
# Khoảng dự báo "phủ đúng như hứa" khi độ phủ lệch mức hứa (80%) không quá 3 điểm.
COVERAGE_TOL = 0.03


@dataclass(frozen=True)
class Summary:
    seeds: int
    folds: int
    wins: int
    diff_mean: float  # điểm %: MAPE mốc − MAPE mô hình, trung bình các seed
    diff_sd: float
    ci: tuple[float, float]
    t_stat: float
    p_value: float
    seeds_needed: int  # số seed để nửa độ rộng khoảng tin cậy còn HALF_WIDTH
    model_mape: float
    base_mape: float
    model_dev: float
    base_dev: float


def _points(v: float) -> float:
    return 100.0 * v


def seeds_for(sd: float, half_width: float = HALF_WIDTH, confidence: float = CONFIDENCE) -> int:
    """Số seed nhỏ nhất để t·s/√n ≤ nửa độ rộng muốn có (lặp vì t phụ thuộc n).

    Giả định mỗi seed có cùng số tuần thử như lần đo cho ra `sd`.
    """
    if not sd > 0:
        return 2
    n = 2
    while stats.t.ppf((1 + confidence) / 2, n - 1) * sd / math.sqrt(n) > half_width:
        n += 1
    return n


def per_seed(rows: list[dict]) -> dict[int, tuple[float, float]]:
    """MAPE trung bình (điểm %) của mô hình và của mốc trong từng seed."""
    by_seed: dict[int, list[dict]] = {}
    for r in rows:
        by_seed.setdefault(r["seed"], []).append(r)
    return {
        s: (
            float(np.mean([_points(r["mape"]) for r in g])),
            float(np.mean([_points(r["base_mape"]) for r in g])),
        )
        for s, g in by_seed.items()
    }


def summarize(rows: list[dict]) -> Summary:
    """Gộp các tuần thử. Chênh tính bằng điểm phần trăm, dương là mô hình sai ít hơn mốc.

    Một seed, hoặc chênh như nhau ở mọi seed, thì không có khoảng tin cậy: trả NaN.
    """
    means = per_seed(rows)
    model = np.array([m for m, _ in means.values()])
    base = np.array([b for _, b in means.values()])
    diff = base - model
    n = len(diff)
    sd = float(diff.std(ddof=1)) if n > 1 else math.nan
    lo = hi = t_stat = p_value = math.nan
    # So tương đối: chênh giống hệt nhau vẫn có thể cho sd cỡ 1e-15 do làm tròn số thực.
    if n > 1 and sd > 1e-9 * max(1.0, abs(float(diff.mean()))):
        lo, hi = stats.t.interval(CONFIDENCE, n - 1, loc=diff.mean(), scale=sd / math.sqrt(n))
        test = stats.ttest_rel(base, model)
        t_stat, p_value = float(test.statistic), float(test.pvalue)
    return Summary(
        seeds=n,
        folds=len(rows) // max(1, n),
        wins=sum(r["mape"] < r["base_mape"] for r in rows),
        diff_mean=float(diff.mean()),
        diff_sd=sd,
        ci=(float(lo), float(hi)),
        t_stat=t_stat,
        p_value=p_value,
        seeds_needed=seeds_for(sd),
        model_mape=float(model.mean()),
        base_mape=float(base.mean()),
        model_dev=float(np.mean([r["deviance"] for r in rows])),
        base_dev=float(np.mean([r["base_deviance"] for r in rows])),
    )


def run(seeds: list[int], folds: int, end: date, *, rain_p: float = 0.0) -> list[dict]:
    rows = []
    for s in seeds:
        frames = frames_from_history(generate("ml", s, end, rain_p=rain_p))
        for r in forecast.backtest(frames, ML_SEED, folds):
            rows.append({"seed": s, **r})
    return rows


def _num(v: float, digits: int = 2) -> str:
    if math.isnan(v):
        return "—"
    return f"{v:.{digits}f}".replace(".", ",").replace("-", "−")


def _pct(v: float | None, digits: int = 1) -> str:
    return "—" if v is None else _num(_points(v), digits) + "%"


def _p(v: float) -> str:
    if math.isnan(v):
        return "—"
    return "< 0,001" if v < 0.001 else _num(v, 3)


def _verdict(s: Summary) -> list[str]:
    lo, hi = s.ci
    gap = abs(s.diff_mean)
    if s.diff_mean > 0:
        head = f"- Mô hình sai ít hơn mốc {_num(gap, 1)} điểm MAPE."
    elif s.diff_mean < 0:
        head = f"- Mô hình sai nhiều hơn mốc {_num(gap, 1)} điểm MAPE."
        lo, hi = -hi, -lo
    else:
        return ["- Mô hình và mốc sai như nhau."]
    if math.isnan(lo):
        return [head + " Không tính được khoảng tin cậy."]
    return [
        head,
        f"- Khoảng tin cậy {CONFIDENCE:.0%} của chênh này là {_num(lo, 1)} đến {_num(hi, 1)} "
        f"điểm, tính trên {s.seeds} seed.",
    ]


_INTERVAL_KEYS = {
    "coverage",
    "coverage_nominal",
    "coverage_poisson",
    "interval_level",
    "actual",
    "pred",
}


def _interval_lines(rows: list[dict]) -> list[str]:
    """Độ phủ khoảng 80% đã hiệu chỉnh, so với khoảng Poisson chưa hiệu chỉnh, và PIT (C4)."""
    real = float(np.mean([r["coverage"] for r in rows]))
    poisson = float(np.mean([r["coverage_poisson"] for r in rows]))
    nominal = float(np.mean([r["coverage_nominal"] for r in rows]))
    levels = np.array([r["interval_level"] for r in rows])
    actual = np.concatenate([r["actual"] for r in rows])
    pred = np.concatenate([r["pred"] for r in rows])
    u = forecast.pit(actual, pred, np.random.default_rng(0))
    shares = np.histogram(u, bins=10, range=(0, 1))[0] / len(u)
    level = f"{forecast.INTERVAL:.0%}"
    tol = _num(_points(COVERAGE_TOL), 0)
    gap = _num(_points(abs(real - forecast.INTERVAL)), 1)
    if abs(real - forecast.INTERVAL) <= COVERAGE_TOL:
        verdict = f"Lệch {gap} điểm, trong dung sai {tol} điểm: khoảng phủ đúng như hứa."
    else:
        verdict = f"Lệch {gap} điểm khỏi {level}, ngoài dung sai {tol} điểm."
    if real > nominal + COVERAGE_TOL:
        spread = "Số lượt thật dao động ít hơn Poisson."
    elif real < nominal - COVERAGE_TOL:
        spread = "Số lượt thật dao động nhiều hơn Poisson."
    else:
        spread = "Số lượt thật dao động gần như Poisson."
    cells = f"{len(u):,}".replace(",", ".")
    return [
        "",
        f"## Khoảng dự báo {level}",
        "",
        "Khoảng là khoảng Poisson quanh lượt dự báo. Mức Poisson chọn bằng conformal tách đôi: "
        f"học lại trên các ngày trước {forecast.CALIBRATION_DAYS} ngày ngay trước tuần thử, dự báo "
        f"{forecast.CALIBRATION_DAYS} ngày đó, rồi lấy mức để ít nhất {level} số ô của chúng nằm "
        "trong khoảng.",
        "",
        f"- Trung bình {len(rows)} tuần thử: {_pct(real)} số ô có số thật nằm trong khoảng. "
        f"{verdict}",
        f"- Khoảng Poisson {level} chưa hiệu chỉnh phủ {_pct(poisson)}.",
        f"- Mức Poisson sau hiệu chỉnh: trung bình {_num(float(levels.mean()))}, từ "
        f"{_num(float(levels.min()))} đến {_num(float(levels.max()))}.",
        f"- Nếu số lượt đúng là Poisson thì khoảng đã hiệu chỉnh phủ {_pct(nominal)}. {spread}",
        "",
        f"PIT ngẫu nhiên hóa trên {cells} ô, chia 10 khoảng đều. Nếu Poisson đúng thì mỗi khoảng "
        "chứa 10%. Dồn ở giữa nghĩa là số lượt dao động ít hơn Poisson.",
        "",
        "| "
        + " | ".join(f"{i / 10:.1f}–{(i + 1) / 10:.1f}".replace(".", ",") for i in range(10))
        + " |",
        "|" + "---|" * 10,
        "| " + " | ".join(_pct(v, 0) for v in shares) + " |",
    ]


def report(rows: list[dict], s: Summary, *, command: str, end: date, seconds: float) -> str:
    seeds = sorted({r["seed"] for r in rows})
    has_lost = all(r.get("lost_share") is not None for r in rows)
    last_day = end - timedelta(days=1)
    lines = [
        "# Kiểm thử cuốn chiếu dự báo lượt thuê (C2)",
        "",
        f"Lệnh: `{command}` (chạy {seconds:.0f} giây).",
        "",
        f"Hồ sơ `ml`, seed dữ liệu {seeds[0]}–{seeds[-1]} ({s.seeds} seed). Lịch sử đến hết ngày "
        f"{last_day:%d/%m/%Y}. Mỗi seed lấy {s.folds} tuần cuối làm tuần thử. Seed mô hình là "
        f"{ML_SEED}.",
        "",
        "Mô hình chỉ học các ngày trước tuần thử. Mốc là cùng khung giờ tuần trước. MAPE tính "
        f"trên ô có từ {forecast.MIN_ACTUAL} lượt thật.",
        "",
        "## Kết luận",
        "",
        *_verdict(s),
        f"- Mô hình thắng mốc {s.wins}/{len(rows)} tuần thử.",
        f"- Kiểm định t ghép cặp trên trung bình mỗi seed: t = {_num(s.t_stat)}, "
        f"p {_p(s.p_value)}.",
        f"- MAPE trung bình: mô hình {_num(s.model_mape, 1)}%, mốc {_num(s.base_mape, 1)}%.",
        f"- Độ lệch Poisson trung bình mỗi ô: mô hình {_num(s.model_dev)}, mốc "
        f"{_num(s.base_dev)}. Dự báo dưới {_num(forecast.DEVIANCE_FLOOR, 1)} được tính là "
        f"{_num(forecast.DEVIANCE_FLOOR, 1)}.",
        f"- Chênh giữa các seed có độ lệch chuẩn {_num(s.diff_sd)} điểm. Muốn khoảng tin cậy "
        f"hẹp còn ±{_num(HALF_WIDTH, 1)} điểm thì cần khoảng {s.seeds_needed} seed, mỗi seed "
        f"{s.folds} tuần.",
        *(_interval_lines(rows) if all(r.keys() >= _INTERVAL_KEYS for r in rows) else []),
        "",
        "## Từng seed",
        "",
        "Khoảng tin cậy và kiểm định tính trên các dòng này. Ba tuần trong một seed dùng chung "
        "một lịch sử nên không độc lập.",
        "",
        "| Seed | MAPE mô hình | MAPE mốc | Mô hình hơn mốc (điểm) |",
        "|---|---|---|---|",
    ]
    for seed, (m, b) in per_seed(rows).items():
        lines.append(f"| {seed} | {_num(m, 1)}% | {_num(b, 1)}% | {_num(b - m, 1)} |")
    lines += [
        "",
        "## Từng tuần thử",
        "",
        'Cột "Mô hình hơn mốc": số dương là mô hình sai ít hơn mốc. Cột này tính từ số chưa '
        "làm tròn nên có thể lệch 0,1 so với hiệu của hai cột MAPE.",
        "",
    ]
    head = (
        "| Seed | Tuần thử | Ngày học cuối | MAPE mô hình | MAPE mốc | Mô hình hơn mốc (điểm) "
        "| Độ lệch Poisson: mô hình | Độ lệch Poisson: mốc |"
    )
    sep = "|---|---|---|---|---|---|---|---|"
    if has_lost:
        head += " Tỉ lệ lượt mất | MAPE nhu cầu thật: mô hình | MAPE nhu cầu thật: mốc |"
        sep += "---|---|---|"
    lines += [head, sep]
    for r in rows:
        line = (
            f"| {r['seed']} | {r['test_start']:%d/%m}–{r['test_last']:%d/%m} "
            f"| {r['train_last']:%d/%m} | {_pct(r['mape'])} | {_pct(r['base_mape'])} "
            f"| {_num(_points(r['base_mape'] - r['mape']), 1)} "
            f"| {_num(r['deviance'])} | {_num(r['base_deviance'])} |"
        )
        if has_lost:
            line += (
                f" {_pct(r['lost_share'])} | {_pct(r['mape_demand'])} "
                f"| {_pct(r['base_mape_demand'])} |"
            )
        lines.append(line)
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.ml.eval.backtest")
    parser.add_argument("model", choices=["forecast"])
    parser.add_argument("--seeds", type=int, default=10)
    parser.add_argument("--folds", type=int, default=3)
    parser.add_argument("--first-seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--end", type=date.fromisoformat, default=EVAL_END)
    parser.add_argument("--out", type=Path, help="ghi bảng markdown ra tệp")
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
        rows = run(list(range(args.first_seed, args.first_seed + args.seeds)), args.folds, args.end)
    except NotEnoughData as e:
        print(f"forecast: chưa đủ dữ liệu: {e}", file=sys.stderr)
        return 2
    command = "uv run python -m app.ml.eval.backtest " + " ".join(argv or sys.argv[1:])
    text = report(
        rows,
        summarize(rows),
        command=command.strip(),
        end=args.end,
        seconds=time.perf_counter() - began,
    )
    if args.out:
        args.out.write_text(text, encoding="utf-8", newline="\n")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
