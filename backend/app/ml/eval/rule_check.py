"""Kiểm tĩnh luật gợi ý thêm/bớt Xe trên tuần kiểm thử (C5, bản rút gọn).

    uv run python -m app.ml.eval.rule_check [--seeds 1] [--first-seed N] [--end YYYY-MM-DD]
        [--out tệp.md]

Luật FR-43 (`app.ml.results.suggest`) so lượt dự báo một khung 3 giờ với số Xe đang đỗ ở bãi. Ở đây
số Xe lấy bằng số Xe có bãi nhà là bãi đó, vì trình sinh đưa Xe về bãi nhà mỗi đêm. Số này đúng cho
khung đầu ngày; các khung sau nó cao hơn thật vì Xe đã đi nơi khác, và nó gồm cả Xe đang bảo trì.
Đối chiếu gợi ý với điều trình sinh ghi được ở cùng ô:
- ô thiếu xe: có lượt thuê bị mất vì hết xe (C1);
- bỏ sót: ô thiếu xe mà luật không gợi ý thêm;
- báo động thừa: luật gợi ý thêm mà ô không mất lượt nào.
So hai nguồn dự báo cho cùng một luật. Nguồn thứ nhất học từ Chuyến đã phục vụ, như màn hình hôm
nay. Nguồn thứ hai học từ nhu cầu thật (đã phục vụ + bị mất), thứ hệ thống thật chỉ có khi ghi được
lượt mất. Đây là kiểm tĩnh, không chạy lại mô phỏng với số xe đã chỉnh; thí nghiệm đầy đủ với cờ
`strict_station` đã hoãn (xem spec C5).
"""

import argparse
import sys
from collections import Counter
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from app.core.enums import CampusCode
from app.ml.data import HistoryFrames, frames_from_history
from app.ml.eval.__main__ import EVAL_END
from app.ml.models import forecast
from app.ml.models.base import NotEnoughData, split_point
from app.ml.results import SUGGESTION_LABELS, suggest
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate, stations

SOURCES = {
    "served": "Học từ Chuyến đã phục vụ (hiện tại)",
    "demand": "Học từ nhu cầu thật (phục vụ + mất)",
}
WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]


@dataclass(frozen=True)
class RuleCheck:
    source: str
    cells: int
    add: int
    keep: int
    remove: int
    short_cells: int  # ô có lượt mất
    lost: int  # tổng lượt mất ở các ô đó
    missed: int  # ô thiếu xe mà luật không gợi ý thêm
    missed_lost: int  # lượt mất nằm ở các ô bỏ sót
    false_alarms: int  # gợi ý thêm mà ô không mất lượt nào
    rotated: int  # báo động thừa mà số Chuyến phục vụ vượt số Xe: Xe quay vòng hoặc từ bãi khác
    busy_cells: int  # ô có lượt dự báo làm tròn từ 1 trở lên
    busy_remove: int  # trong đó, ô luật gợi ý bớt xe

    @property
    def remove_share(self) -> float:
        return self.remove / max(1, self.cells)


def cells(frames: HistoryFrames, source: str, seed: int = ML_SEED) -> pd.DataFrame:
    """Tuần kiểm thử, mỗi ô một dòng: lượt dự báo, phục vụ, mất, số Xe, gợi ý của luật."""
    if frames.lost.empty:
        raise ValueError("Cần lịch sử sinh trong bộ nhớ (có lượt mất) để kiểm luật")
    grid = forecast.counts(frames)
    if source == "demand":
        grid = grid.assign(n=grid.n + forecast.lost_counts(frames, grid).astype(int))
    grid = forecast.add_lags(grid)
    _, test, pred = forecast._score(grid, split_point(frames), pd.Timestamp(frames.end), seed)
    test = test.assign(predicted=pred)
    test["lost"] = forecast.lost_counts(frames, test).astype(int)
    test["served"] = test.n - (test.lost if source == "demand" else 0)
    fleet = frames.vehicles.home_station.value_counts()
    test["vehicles"] = test.station.map(fleet).fillna(0).astype(int)
    scooters = frames.vehicles[frames.vehicles.vehicle_type == "e_scooter"].home_station
    test["scooters"] = test.station.map(scooters.value_counts()).fillna(0).astype(int)
    test["tip"] = [suggest(p, v) for p, v in zip(test.predicted, test.vehicles, strict=True)]
    return test


def check(test: pd.DataFrame, source: str) -> RuleCheck:
    tips = Counter(test.tip)
    short = (test.lost > 0).to_numpy()
    add = (test.tip == "add").to_numpy()
    missed = short & ~add
    false_alarm = add & ~short
    busy = (np.floor(test.predicted + 0.5) >= 1).to_numpy()
    return RuleCheck(
        source=source,
        cells=len(test),
        add=tips["add"],
        keep=tips["keep"],
        remove=tips["remove"],
        short_cells=int(short.sum()),
        lost=int(test.lost.sum()),
        missed=int(missed.sum()),
        missed_lost=int(test.lost.to_numpy()[missed].sum()),
        false_alarms=int(false_alarm.sum()),
        rotated=int((false_alarm & (test.served > test.vehicles).to_numpy()).sum()),
        busy_cells=int(busy.sum()),
        busy_remove=int((busy & (test.tip == "remove").to_numpy()).sum()),
    )


def run(seeds: list[int], end: date) -> list[tuple[int, RuleCheck, pd.DataFrame]]:
    out = []
    for s in seeds:
        frames = frames_from_history(generate("ml", s, end))
        for source in SOURCES:
            test = cells(frames, source)
            out.append((s, check(test, source), test))
    return out


def total(results: list[tuple[int, RuleCheck, pd.DataFrame]], source: str) -> RuleCheck:
    """Cộng các seed của một nguồn dự báo."""
    picked = [r for _, r, _ in results if r.source == source]
    counts = {
        f: sum(getattr(r, f) for r in picked)
        for f in RuleCheck.__dataclass_fields__
        if f != "source"
    }
    return RuleCheck(source=source, **counts)


@dataclass(frozen=True)
class Outskirts:
    """Phần bỏ sót (dự báo học từ nhu cầu thật) ở các bãi ngoài Cơ sở N.

    Cơ sở A, B mỗi nơi một bãi; người thuê ở đó chủ yếu đi liên cơ sở, việc scooter điện không làm
    được. Luật vẫn đếm scooter điện vào số Xe.
    """

    lost: int  # lượt mất ở các ô bỏ sót thuộc bãi ngoài Cơ sở N
    scooters: int
    vehicles: int


def outskirts(results: list[tuple[int, RuleCheck, pd.DataFrame]]) -> Outskirts:
    campus = {name: st.campus for name, st in stations().items()}
    fleet: dict[str, tuple[int, int]] = {}
    lost = 0
    for _, r, test in results:
        if r.source != "demand":
            continue
        missed = test[(test.lost > 0) & (test.tip != "add")]
        for row in missed.itertuples():
            if campus[row.station] != CampusCode.N:
                fleet[row.station] = (row.scooters, row.vehicles)
                lost += row.lost
    return Outskirts(lost, sum(a for a, _ in fleet.values()), sum(b for _, b in fleet.values()))


def _pct(v: float) -> str:
    return f"{100 * v:.0f}%"


def _num(v: float) -> str:
    return f"{v:.1f}".replace(".", ",")


def _verdict(now: RuleCheck, fixed: RuleCheck, seeds: int, far: Outskirts) -> list[str]:
    caught = now.lost - now.missed_lost
    caught_fixed = fixed.lost - fixed.missed_lost
    busy_share = now.busy_remove / max(1, now.busy_cells)
    lines = [
        f"- Trên {seeds} seed có {now.short_cells} ô thiếu xe, chứa {now.lost} lượt thuê bị mất.",
        f"- Luật hôm nay chỉ gợi ý thêm xe đúng chỗ cho {caught}/{now.lost} lượt mất. Dự báo học "
        "từ Chuyến đã bị cắt bởi số xe, nên thấp đúng ở nơi thiếu xe.",
        f"- Cùng luật đó, dự báo học từ nhu cầu thật bắt được {caught_fixed}/{fixed.lost} lượt "
        "mất. Muốn vậy, hệ thống thật phải ghi được lượt mở ứng dụng mà không có xe.",
        f"- Luật gợi ý bớt xe ở {_pct(now.remove_share)} số ô. Phần lớn là ô dự báo làm tròn về "
        f"0 lượt. Tính riêng ô dự báo từ 1 lượt, tỉ lệ bớt xe là {_pct(busy_share)}: ngưỡng "
        '"số Xe từ gấp đôi dự báo" vẫn dễ đạt với khung 3 giờ ít lượt.',
        f"- {now.false_alarms} ô được gợi ý thêm mà không mất lượt nào. Ở {now.rotated} ô trong số "
        "đó, số Chuyến phục vụ vượt số Xe của bãi: Xe quay vòng trong khung, hoặc người thuê lấy "
        "Xe ở bãi khác cùng Cơ sở.",
        f"- Dự báo học từ nhu cầu thật đổi lại thêm báo động thừa: {fixed.false_alarms} ô so với "
        f"{now.false_alarms}.",
    ]
    if fixed.missed:
        lines.append(
            f"- Vẫn còn {fixed.missed} ô bỏ sót ({fixed.missed_lost} lượt mất) dù học từ nhu cầu "
            "thật. Ở các ô này dự báo không vượt số Xe của bãi."
        )
    if far.lost:
        lines.append(
            f"- {far.lost}/{fixed.missed_lost} lượt trong số đó ở Cơ sở A và B, nơi người thuê chủ "
            "yếu đi liên cơ sở. Scooter điện không được đi liên cơ sở, nhưng luật vẫn đếm chúng: "
            f"{far.scooters}/{far.vehicles} Xe ở các bãi đó là scooter điện. Luật nên chỉ đếm Xe "
            "đi được chuyến cần đi."
        )
    return lines


def report(results: list[tuple[int, RuleCheck, pd.DataFrame]], *, command: str, end: date) -> str:
    seeds = sorted({s for s, _, _ in results})
    lines = [
        "# Kiểm tĩnh luật gợi ý thêm/bớt xe (C5, bản rút gọn)",
        "",
        f"Lệnh: `{command}`.",
        "",
        f"Hồ sơ `ml`, seed dữ liệu {', '.join(map(str, seeds))}. Tuần thử là 7 ngày cuối trước "
        f"{end:%d/%m/%Y}. Số Xe mỗi bãi lấy bằng số Xe có bãi nhà ở đó. Số này đúng cho khung "
        "đầu ngày vì trình sinh đưa Xe về bãi nhà mỗi đêm; các khung sau nó cao hơn thật, và nó "
        "gồm cả Xe đang bảo trì.",
        "",
        "Ô thiếu xe là ô có lượt thuê bị mất vì hết xe. Bỏ sót là ô thiếu xe mà luật không gợi ý "
        "thêm. Báo động thừa là ô luật gợi ý thêm mà không mất lượt nào.",
        "",
        "## Kết luận",
        "",
        *_verdict(
            total(results, "served"),
            total(results, "demand"),
            len(seeds),
            outskirts(results),
        ),
        "",
        "## Từng seed",
        "",
        "| Seed | Nguồn dự báo | Ô | Thêm | Giữ | Bớt | Tỉ lệ bớt | Ô thiếu xe (lượt mất) "
        "| Bỏ sót (lượt mất ở đó) | Báo động thừa |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    rows = [(str(s), r) for s, r, _ in results]
    if len(seeds) > 1:
        rows += [(f"Cộng {len(seeds)} seed", total(results, source)) for source in SOURCES]
    for label, r in rows:
        lines.append(
            f"| {label} | {SOURCES[r.source]} | {r.cells} | {r.add} | {r.keep} | {r.remove} "
            f"| {_pct(r.remove_share)} | {r.short_cells} ({r.lost}) "
            f"| {r.missed} ({r.missed_lost}) | {r.false_alarms} |"
        )
    by = {(s, r.source): t for s, r, t in results}
    served, demand = by[(seeds[0], "served")], by[(seeds[0], "demand")]
    short = served[served.lost > 0].sort_values(
        ["lost", "day", "slot"], ascending=[False, True, True]
    )
    lines += [
        "",
        f"## Các ô thiếu xe, seed {seeds[0]}",
        "",
        "| Bãi xe | Ngày | Khung | Số Xe | Phục vụ | Mất | Dự báo (Chuyến) | Gợi ý "
        "| Dự báo (nhu cầu thật) | Gợi ý |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    keyed = demand.set_index(["station", "day", "slot"])
    for row in short.itertuples():
        h = forecast.FIRST_HOUR + forecast.SLOT_HOURS * row.slot
        other = keyed.loc[(row.station, row.day, row.slot)]
        lines.append(
            f"| {row.station} | {WEEKDAYS[row.day.weekday()]} {row.day:%d/%m} "
            f"| {h}–{h + forecast.SLOT_HOURS} giờ | {row.vehicles} | {row.served} | {row.lost} "
            f"| {_num(row.predicted)} | {SUGGESTION_LABELS[row.tip]} "
            f"| {_num(other.predicted)} | {SUGGESTION_LABELS[other.tip]} |"
        )
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.ml.eval.rule_check")
    parser.add_argument("--seeds", type=int, default=1)
    parser.add_argument("--first-seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--end", type=date.fromisoformat, default=EVAL_END)
    parser.add_argument("--out", type=Path, help="ghi bảng markdown ra tệp")
    args = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    if args.seeds < 1:
        print("Cần --seeds ≥ 1", file=sys.stderr)
        return 1
    try:
        results = run(list(range(args.first_seed, args.first_seed + args.seeds)), args.end)
    except NotEnoughData as e:
        print(f"forecast: chưa đủ dữ liệu: {e}", file=sys.stderr)
        return 2
    command = "uv run python -m app.ml.eval.rule_check " + " ".join(argv or sys.argv[1:])
    text = report(results, command=command.strip(), end=args.end)
    if args.out:
        args.out.write_text(text, encoding="utf-8", newline="\n")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
