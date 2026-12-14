"""Thẩm định đầu vào của trình sinh lịch sử và độ nhạy của dự báo (C3).

    uv run python -m app.ml.eval.input_check [--seed N] [--end YYYY-MM-DD]
        [--sensitivity] [--seeds 10] [--folds 3] [--out tệp.md]

(a) Phân tán: với mỗi ô Bãi xe × khung 3 giờ × thứ có trung bình nhu cầu từ 5 trở lên, chỉ số phân
    tán Σ(x − x̄)²/x̄ theo χ² với n − 1 bậc tự do nếu số lượt là Poisson; cộng gộp mọi ô để đủ lực
    kiểm định (mỗi ô chỉ có 9 tuần). Nhu cầu = Chuyến đã phục vụ + lượt bị mất (C1).
(b) Giờ đến trong khung 6–9 giờ ngày thường: kiểm định Kolmogorov–Smirnov so với phân phối đều. Bác
    bỏ nghĩa là lượt thuê dồn vào một phần của khung, không rải đều.
(c) Độ nhạy (`--sensitivity`): chạy lại kiểm thử cuốn chiếu C2 với `rain_p` = 0; 0,3; 0,5. Ngày mưa
    giữ mỗi yêu cầu với xác suất 0,6 (làm mỏng quá trình đến), rút từ luồng số riêng.
"""

import argparse
import math
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

from app.ml.data import HistoryFrames, frames_from_history
from app.ml.eval import backtest
from app.ml.eval.__main__ import EVAL_END
from app.ml.features import local
from app.ml.models import forecast
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, RAIN_KEEP, generate

MIN_MEAN = 5.0
RUSH = (6.0, 9.0)
RAIN_LEVELS = (0.0, 0.3, 0.5)


@dataclass(frozen=True)
class Dispersion:
    cells: int
    median_ratio: float  # trung vị phương sai/trung bình của các ô bận
    statistic: float  # Σ chỉ số phân tán
    df: int
    p_under: float  # P(χ² ≤ thống kê): nhỏ là phân tán dưới mức Poisson
    p_over: float  # P(χ² ≥ thống kê): nhỏ là phân tán quá mức


@dataclass(frozen=True)
class Sensitivity:
    summary: backtest.Summary
    coverage: float  # tỉ lệ ô có số thật nằm trong khoảng 80% (C4), trung bình các tuần thử
    coverage_wet: float | None  # chỉ ô của ngày mưa; None khi không có ngày mưa
    coverage_dry: float
    model_ci: tuple[float, float]  # khoảng tin cậy 95% của MAPE mô hình (điểm %), theo seed


def sensitivity(seeds: list[int], folds: int, end: date, rain_p: float) -> Sensitivity:
    """Chạy lại C2 với ngày mưa. Mỗi mức rain_p là một lần sinh mới, không dùng chung số ngẫu
    nhiên với mức khác (luồng chính lệch đi từ ngày mưa đầu tiên)."""
    rows, inside, wet_mask = [], [], []
    for s in seeds:
        h = generate("ml", s, end, rain_p=rain_p)
        wet = set(h.rain_days)
        for r in forecast.backtest(frames_from_history(h), ML_SEED, folds):
            rows.append({"seed": s, **r})
            low, high = forecast.interval(r["pred"], r["interval_level"])
            inside.append((r["actual"] >= low) & (r["actual"] <= high))
            wet_mask.append(np.isin(r["days"], list(wet)))
    hit, is_wet = np.concatenate(inside), np.concatenate(wet_mask)
    means = np.array([m for m, _ in backtest.per_seed(rows).values()])
    sem = means.std(ddof=1) / math.sqrt(len(means))
    lo, hi = stats.t.interval(0.95, len(means) - 1, loc=means.mean(), scale=sem)
    return Sensitivity(
        summary=backtest.summarize(rows),
        coverage=float(np.mean([r["coverage"] for r in rows])),
        coverage_wet=float(hit[is_wet].mean()) if is_wet.any() else None,
        coverage_dry=float(hit[~is_wet].mean()),
        model_ci=(float(lo), float(hi)),
    )


@dataclass(frozen=True)
class Uniformity:
    n: int
    d: float
    p: float
    early_share: float  # tỉ lệ đến trong 6:30–7:40
    early_expected: float


def demand_grid(frames: HistoryFrames) -> pd.DataFrame:
    grid = forecast.counts(frames)
    if not frames.lost.empty:
        grid["n"] = grid.n + forecast.lost_counts(frames, grid).astype(int)
    return grid


def dispersion(frames: HistoryFrames) -> Dispersion:
    grid = demand_grid(frames)
    g = grid.groupby(["station", "slot", "weekday"]).n
    summary = pd.DataFrame({"mean": g.mean(), "var": g.var(ddof=1), "k": g.size()})
    busy = summary[summary["mean"] >= MIN_MEAN]
    index = busy["var"] * (busy.k - 1) / busy["mean"]  # Σ(x − x̄)²/x̄
    statistic = float(index.sum())
    df = int((busy.k - 1).sum())
    return Dispersion(
        cells=len(busy),
        median_ratio=float((busy["var"] / busy["mean"]).median()),
        statistic=statistic,
        df=df,
        p_under=float(stats.chi2.cdf(statistic, df)),
        p_over=float(stats.chi2.sf(statistic, df)),
    )


def rush_uniformity(frames: HistoryFrames) -> Uniformity:
    times = pd.concat([frames.trips.started_at, frames.lost["at"]], ignore_index=True)
    t = local(times)
    hours = (t - t.dt.normalize()).dt.total_seconds() / 3600
    lo, hi = RUSH
    rush = hours[(t.dt.day_of_week < 5) & (hours >= lo) & (hours < hi)]
    u = ((rush - lo) / (hi - lo)).to_numpy()
    res = stats.kstest(u, "uniform")
    early = (6.5, 7 + 40 / 60)
    return Uniformity(
        n=len(u),
        d=float(res.statistic),
        p=float(res.pvalue),
        early_share=float(((rush >= early[0]) & (rush < early[1])).mean()),
        early_expected=(early[1] - early[0]) / (hi - lo),
    )


def _num(v: float, digits: int = 2) -> str:
    if math.isnan(v):
        return "—"
    return f"{v:.{digits}f}".replace(".", ",").replace("-", "−")


def _p(v: float) -> str:
    if v < 0.001:
        return "< 0,001"
    if v > 0.999:
        return "> 0,999"
    return "= " + _num(v, 3)


def _count(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def _spread(d: Dispersion) -> str:
    """Cách số lượt dao động so với Poisson, theo kiểm định gộp (mức 5%)."""
    if d.p_under < 0.05:
        return "ít hơn"
    if d.p_over < 0.05:
        return "nhiều hơn"
    return "gần như"


def _conclusions(d0: Dispersion, unif: Uniformity, sens: dict[float, Sensitivity]) -> list[str]:
    spread = _spread(d0)
    if spread == "ít hơn":
        first = (
            f"- Số lượt mỗi ô dao động ít hơn Poisson: phương sai chỉ bằng "
            f"{_num(d0.median_ratio)} lần trung bình (trung vị các ô bận). Vì vậy khoảng Poisson "
            "80% chưa hiệu chỉnh rộng hơn mức cần. Dữ liệu thật thường dao động nhiều hơn "
            "Poisson, nên trình sinh đang lạc quan về độ đều của nhu cầu."
        )
    elif spread == "nhiều hơn":
        first = (
            f"- Số lượt mỗi ô dao động nhiều hơn Poisson: phương sai bằng "
            f"{_num(d0.median_ratio)} lần trung bình. Khoảng Poisson 80% chưa hiệu chỉnh sẽ hẹp "
            "hơn mức cần."
        )
    else:
        first = "- Không bác bỏ được giả thuyết số lượt mỗi ô là Poisson."
    lines = [
        first,
        f"- Trong dữ liệu sinh, {_num(100 * unif.early_share, 0)}% lượt thuê buổi sáng ngày thường "
        "rơi vào 6:30–7:40, vì lịch người thuê được gài quanh giờ vào học. Nếu dữ liệu thật cũng "
        "vậy, Xe phải có mặt ở bãi trước 6:30. Cần kiểm lại khi có dữ liệu thật.",
    ]
    if not sens:
        return lines
    calm_p, worst_p = min(sens), max(sens)
    calm, worst = sens[calm_p].summary, sens[worst_p].summary
    trend = "tăng" if worst.model_mape > calm.model_mape else "giảm"
    lines.append(
        f"- Thêm ngày mưa (rain_p đến {_num(worst_p, 1)}) làm MAPE của mô hình {trend} từ "
        f"{_num(calm.model_mape, 1)}% lên {_num(worst.model_mape, 1)}%."
        if trend == "tăng"
        else f"- Thêm ngày mưa làm MAPE của mô hình giảm từ {_num(calm.model_mape, 1)}% xuống "
        f"{_num(worst.model_mape, 1)}%."
    )
    robust = all(s.summary.ci[0] > 0 for s in sens.values())
    lines.append(
        "- Mô hình vẫn sai ít hơn mốc ở mọi mức mưa: khoảng tin cậy của chênh luôn trên 0."
        if robust
        else "- Có mức mưa mà khoảng tin cậy của chênh chứa 0: chưa chắc mô hình hơn mốc ở đó."
    )
    target = forecast.TARGET_MAPE * 100
    near = [p for p, s in sens.items() if s.model_ci[1] >= target]
    if near:
        mapes = " và ".join(f"{_num(sens[p].summary.model_mape, 1)}%" for p in near)
        levels = " và ".join(_num(p, 1) for p in near)
        lines.append(
            f"- Ở rain_p = {levels}, MAPE ({mapes}) đã sát hoặc quá ngưỡng {target:.0f}% của "
            f"NFR-21: khoảng tin cậy 95% của MAPE chạm tới {target:.0f}%. Mức này còn tùy giả "
            f"định ngày mưa giữ {_num(RAIN_KEEP * 100, 0)}% yêu cầu. Kết quả đạt NFR-21 vì thế "
            "chưa bền; cần chấm lại trên dữ liệu thật."
        )
    w = sens[worst_p]
    if w.coverage_wet is not None:
        if w.coverage_wet < w.coverage_dry - 0.02:
            why = "Ngày mưa nằm ngoài khoảng nhiều hơn."
        elif w.coverage_dry < w.coverage_wet - 0.02:
            why = (
                "Ngày khô lại nằm ngoài khoảng nhiều hơn: mô hình không biết trời mưa nên dự "
                "báo một mức ở giữa, thấp hơn ngày khô."
            )
        else:
            why = "Ngày mưa và ngày khô bị lệch như nhau."
        lines.append(
            f"- Khoảng dự báo 80% phủ {_num(100 * sens[calm_p].coverage, 0)}% ô khi không mưa. Ở "
            f"rain_p = {_num(worst_p, 1)}, nó phủ {_num(100 * w.coverage_wet, 0)}% ô ngày mưa và "
            f"{_num(100 * w.coverage_dry, 0)}% ô ngày khô. {why}"
        )
    return lines


def report(
    seed: int,
    end: date,
    disp: dict[float, Dispersion],
    unif: Uniformity,
    sens: dict[float, Sensitivity],
    *,
    command: str,
) -> str:
    d0 = disp[0.0]
    last_day = end - timedelta(days=1)
    lines = [
        "# Thẩm định đầu vào trình sinh và độ nhạy dự báo (C3)",
        "",
        f"Lệnh: `{command}`.",
        "",
        f"Hồ sơ `ml`, seed {seed}, lịch sử đến hết ngày {last_day:%d/%m/%Y}. Nhu cầu là Chuyến đã "
        "phục vụ cộng lượt bị mất vì hết xe.",
        "",
        "## Kết luận",
        "",
        *_conclusions(d0, unif, sens),
        "",
        "## (a) Số lượt mỗi ô có phải Poisson không",
        "",
        f"- Có {d0.cells} ô Bãi xe × khung × thứ với trung bình từ {_num(MIN_MEAN, 0)} lượt trở "
        "lên. Mỗi ô có 9 tuần.",
        f"- Trung vị của phương sai chia trung bình: {_num(d0.median_ratio)}. Poisson cho 1.",
        f"- Chỉ số phân tán gộp: {_num(d0.statistic, 1)} với {d0.df} bậc tự do.",
        f"- P(χ² ≤ thống kê) {_p(d0.p_under)}, P(χ² ≥ thống kê) {_p(d0.p_over)}. "
        + {
            "ít hơn": "Bác bỏ Poisson theo hướng dao động ít hơn.",
            "nhiều hơn": "Bác bỏ Poisson theo hướng dao động nhiều hơn.",
            "gần như": "Không bác bỏ được Poisson ở mức 5%.",
        }[_spread(d0)],
        "",
        "## (b) Giờ đến trong khung 6–9 giờ ngày thường",
        "",
        f"- {_count(unif.n)} lượt. Kolmogorov–Smirnov so với phân phối đều: D = {_num(unif.d, 3)}, "
        f"p {_p(unif.p)}.",
        f"- {_num(100 * unif.early_share, 0)}% số lượt đến trong 6:30–7:40. Phân phối đều chỉ cho "
        f"{_num(100 * unif.early_expected, 0)}%.",
        "- Cùng người thuê đi gần như mỗi ngày nên các lượt không độc lập; p chỉ để tham khảo, "
        "D lớn mới là điều đáng kể.",
    ]
    if sens:
        seeds = next(iter(sens.values())).summary.seeds
        lines += [
            "",
            "## (c) Độ nhạy theo xác suất ngày mưa",
            "",
            f"Ngày mưa giữ mỗi yêu cầu với xác suất {_num(RAIN_KEEP, 1)}. MAPE và khoảng tin cậy "
            f"lấy từ kiểm thử cuốn chiếu C2 trên {seeds} seed. Cột phương sai chia trung bình đo "
            f"trên seed {seed}. Mỗi mức mưa là một lần sinh mới, không dùng chung số ngẫu nhiên "
            "với mức khác.",
            "",
            "| rain_p | Phương sai / trung bình | MAPE mô hình | MAPE mốc | Mô hình hơn mốc (điểm) "
            "| Khoảng tin cậy 95% | Thắng mốc | Ô trong khoảng 80% |",
            "|---|---|---|---|---|---|---|---|",
        ]
        for p, sv in sens.items():
            s = sv.summary
            lines.append(
                f"| {_num(p, 1)} | {_num(disp[p].median_ratio)} | {_num(s.model_mape, 1)}% "
                f"| {_num(s.base_mape, 1)}% | {_num(s.diff_mean, 1)} "
                f"| {_num(s.ci[0], 1)} đến {_num(s.ci[1], 1)} | {s.wins}/{s.seeds * s.folds} "
                f"| {_num(100 * sv.coverage, 1)}% |"
            )
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.ml.eval.input_check")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--end", type=date.fromisoformat, default=EVAL_END)
    parser.add_argument("--sensitivity", action="store_true", help="chạy lại C2 theo rain_p")
    parser.add_argument("--seeds", type=int, default=10)
    parser.add_argument("--folds", type=int, default=3)
    parser.add_argument("--out", type=Path, help="ghi bảng markdown ra tệp")
    args = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    if args.sensitivity and args.seeds < 2:
        print("Cần --seeds ≥ 2 để tính khoảng tin cậy", file=sys.stderr)
        return 1
    levels = RAIN_LEVELS if args.sensitivity else (0.0,)
    frames = {p: frames_from_history(generate("ml", args.seed, args.end, rain_p=p)) for p in levels}
    disp = {p: dispersion(f) for p, f in frames.items()}
    unif = rush_uniformity(frames[0.0])
    sens: dict[float, Sensitivity] = {}
    if args.sensitivity:
        seeds = list(range(args.seed, args.seed + args.seeds))
        for p in levels:
            sens[p] = sensitivity(seeds, args.folds, args.end, p)
    command = "uv run python -m app.ml.eval.input_check " + " ".join(argv or sys.argv[1:])
    text = report(args.seed, args.end, disp, unif, sens, command=command.strip())
    if args.out:
        args.out.write_text(text, encoding="utf-8", newline="\n")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
