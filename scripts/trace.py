#!/usr/bin/env python3
"""Bảng truy vết yêu cầu → kiểm tra (AD-32, SM-1). Chỉ dùng thư viện chuẩn.

Đọc 55 FR + 24 NFR từ bảng trong PRD, rồi tìm kiểm tra gắn mã ở:
- pytest: `@pytest.mark.req("FR-13", ...)` trên hàm hoặc lớp, `pytestmark = pytest.mark.req(...)`
  cho cả tệp (`backend/tests`, `simulator/tests`);
- Playwright và Vitest: `test.describe("FR-24 …")`, `describe("NFR-01, NFR-11 …")` — mã đứng
  đầu tên (`web/e2e/*.spec.ts`, `web/src/**/*.test.ts`);
- kịch bản demo thủ công: dòng có mã trong `docs/demo/checklist.md` (việc máy không kiểm được,
  như NFR-01 trên điện thoại thật, NFR-13 biểu tượng ổ khóa).

In bảng 79 dòng, mỗi dòng một yêu cầu kèm các kiểm tra. Thoát mã 1 khi còn yêu cầu chưa có kiểm
tra hoặc có mã lạ (không có trong PRD); 0 khi đủ.

`--junit THƯ_MỤC=TỆP.xml` (lặp được) đọc kết quả JUnit của lần chạy gần nhất và thêm cột "Lần chạy":
số kiểm tra qua, trượt, bỏ qua, chưa chạy, thủ công. `THƯ_MỤC` là gốc của lần chạy so với repo
(`backend`, `simulator`, `web`, `web/e2e`). Pytest khớp theo hàm; Vitest, Playwright và
`pytestmark` khớp theo cả tệp. Có kiểm tra trượt thì cũng thoát mã 1.

Dùng: python scripts/trace.py [--missing] [--markdown OUT.md] [--junit backend=pytest.xml ...]
"""

import argparse
import re
import sys
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRD = ROOT / "_bmad-output/planning-artifacts/prds/prd-ueh-escooter-sharing-2026-11-03/prd.md"
EXPECTED = {"FR": 55, "NFR": 24}

ID = r"N?FR-\d{2}"
_ROW = re.compile(rf"^\|\s*({ID})\b[^|]*\|([^|]*)\|")
# Chỉ dòng mã thật: decorator hoặc `pytestmark =`, không khớp chuỗi trong test của chính script.
_MARK_LINE = re.compile(r"^\s*(?:@pytest\.mark\.req\(|pytestmark\s*=.*\bmark\.req\()")
_MARK = re.compile(r"mark\.req\(([^)]*)\)")
_DEF = re.compile(r"^\s*(?:async\s+)?(?:def|class)\s+(\w+)")
_DESCRIBE = re.compile(r"""\bdescribe\(\s*(["'`])((?:N?FR-\d{2}[\s,+/·]*)+)""")
_ANY_ID = re.compile(ID)
_LINE = re.compile(r":\d+$")
MANUAL = " (thủ công)"


@dataclass
class Requirement:
    id: str
    text: str
    checks: list[str] = field(default_factory=list)


@dataclass
class Outcome:
    passed: int = 0
    failed: int = 0
    skipped: int = 0

    def add(self, other: "Outcome") -> None:
        self.passed += other.passed
        self.failed += other.failed
        self.skipped += other.skipped


def _sort_key(req_id: str) -> tuple[int, int]:
    kind, num = req_id.split("-")
    return (0 if kind == "FR" else 1, int(num))


def read_requirements(prd: Path = PRD) -> dict[str, Requirement]:
    reqs: dict[str, Requirement] = {}
    for line in prd.read_text(encoding="utf-8").splitlines():
        m = _ROW.match(line)
        if m and m.group(1) not in reqs:
            reqs[m.group(1)] = Requirement(m.group(1), m.group(2).strip())
    return reqs


def scan_pytest(path: Path, root: Path = ROOT) -> list[tuple[str, str]]:
    """(mã, tên kiểm tra) cho mọi marker req trong một tệp test Python."""
    out: list[tuple[str, str]] = []
    lines = path.read_text(encoding="utf-8").splitlines()
    rel = path.relative_to(root).as_posix()
    for i, line in enumerate(lines):
        m = _MARK.search(line) if _MARK_LINE.match(line) else None
        if not m:
            continue
        ids = _ANY_ID.findall(m.group(1))
        if line.lstrip().startswith("pytestmark"):
            target = rel
        else:
            name = next((d.group(1) for ln in lines[i + 1 :] if (d := _DEF.match(ln))), "?")
            target = f"{rel}::{name}"
        out += [(i_, target) for i_ in ids]
    return out


def scan_describe(path: Path, root: Path = ROOT) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    rel = path.relative_to(root).as_posix()
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        for m in _DESCRIBE.finditer(line):
            out += [(i, f"{rel}:{n}") for i in _ANY_ID.findall(m.group(2))]
    return out


def scan_checklist(path: Path, root: Path = ROOT) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    if not path.exists():
        return out
    rel = path.relative_to(root).as_posix()
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        out += [(i, f"{rel}:{n}{MANUAL}") for i in dict.fromkeys(_ANY_ID.findall(line))]
    return out


def collect(root: Path = ROOT) -> list[tuple[str, str]]:
    found: list[tuple[str, str]] = []
    for tests in ("backend/tests", "simulator/tests"):
        for p in sorted((root / tests).rglob("test_*.py")):
            found += scan_pytest(p, root)
    for pattern in ("web/e2e/**/*.spec.ts", "web/src/**/*.test.ts"):
        for p in sorted(root.glob(pattern)):
            if "node_modules" not in p.parts:
                found += scan_describe(p, root)
    found += scan_checklist(root / "docs/demo/checklist.md", root)
    return found


def read_junit(specs: list[str]) -> dict[str, Outcome]:
    """Kết quả JUnit theo khóa `<tệp>::<hàm>` (pytest, bỏ tham số) và `<tệp>` (mọi testcase)."""
    out: dict[str, Outcome] = {}
    for spec in specs:
        base, _, path = spec.partition("=")
        if not path:
            raise SystemExit(f"--junit cần dạng THƯ_MỤC=TỆP.xml: {spec}")
        for case in ET.parse(path).iter("testcase"):
            cls = case.get("classname", "")
            if cls.endswith((".ts", ".tsx", ".js", ".mjs")):
                file, func = f"{base}/{cls}", None
            else:
                file = f"{base}/{cls.replace('.', '/')}.py"
                func = case.get("name", "").split("[")[0]
            if case.find("failure") is not None or case.find("error") is not None:
                one = Outcome(failed=1)
            elif case.find("skipped") is not None:
                one = Outcome(skipped=1)
            else:
                one = Outcome(passed=1)
            for key in [file] + ([f"{file}::{func}"] if func else []):
                out.setdefault(key, Outcome()).add(one)
    return out


def run_status(req: Requirement, results: dict[str, Outcome]) -> tuple[str, bool]:
    """Chữ cho cột "Lần chạy" và có kiểm tra nào trượt không."""
    total, manual, not_run = Outcome(), 0, 0
    for check in req.checks:
        if check.endswith(MANUAL):
            manual += 1
        elif (got := results.get(_LINE.sub("", check))) is None:
            not_run += 1
        else:
            total.add(got)
    parts = []
    if total.failed:
        parts.append(f"trượt {total.failed}/{total.passed + total.failed}")
    elif total.passed:
        parts.append(f"qua {total.passed}")
    if total.skipped:
        parts.append(f"bỏ qua {total.skipped}")
    if not_run:
        parts.append(f"chưa chạy {not_run}")
    if manual:
        parts.append(f"thủ công {manual}")
    return (", ".join(parts) or "—"), total.failed > 0


def build(
    reqs: dict[str, Requirement], found: list[tuple[str, str]]
) -> tuple[list[Requirement], list[tuple[str, str]]]:
    unknown: list[tuple[str, str]] = []
    for req_id, where in found:
        if req_id in reqs:
            if where not in reqs[req_id].checks:
                reqs[req_id].checks.append(where)
        else:
            unknown.append((req_id, where))
    return sorted(reqs.values(), key=lambda r: _sort_key(r.id)), unknown


def render(
    rows: list[Requirement],
    *,
    only_missing: bool = False,
    results: dict[str, Outcome] | None = None,
) -> str:
    if results is None:
        lines = ["| Yêu cầu | Số kiểm tra | Kiểm tra |", "| --- | --- | --- |"]
    else:
        lines = ["| Yêu cầu | Số kiểm tra | Lần chạy | Kiểm tra |", "| --- | --- | --- | --- |"]
    for r in rows:
        if only_missing and r.checks:
            continue
        checks = "<br>".join(r.checks) if r.checks else "**THIẾU**"
        run = "" if results is None else f" {run_status(r, results)[0]} |"
        lines.append(f"| {r.id} | {len(r.checks)} |{run} {checks} |")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Bảng truy vết FR/NFR → kiểm tra (AD-32)")
    parser.add_argument("--missing", action="store_true", help="chỉ in yêu cầu chưa có kiểm tra")
    parser.add_argument("--markdown", help="ghi bảng đầy đủ ra tệp Markdown")
    parser.add_argument(
        "--junit",
        action="append",
        default=[],
        metavar="THƯ_MỤC=TỆP.xml",
        help="kết quả JUnit của lần chạy gần nhất, ví dụ backend=pytest.xml; lặp được",
    )
    args = parser.parse_args(argv)

    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")

    reqs = read_requirements()
    counts = {k: sum(1 for r in reqs if r.split("-")[0] == k) for k in EXPECTED}
    if counts != EXPECTED:
        print(f"PRD có {counts}, cần {EXPECTED}: bảng yêu cầu đổi dạng?", file=sys.stderr)
        return 2
    rows, unknown = build(reqs, collect())
    results = read_junit(args.junit) if args.junit else None
    table = render(rows, only_missing=args.missing, results=results)
    print(table)
    if args.markdown:
        full = render(rows, results=results)
        Path(args.markdown).write_text(full + "\n", encoding="utf-8", newline="\n")

    missing = [r.id for r in rows if not r.checks]
    covered = len(rows) - len(missing)
    print(f"\nCó kiểm tra: {covered}/{len(rows)}. Còn thiếu: {len(missing)}.")
    if missing:
        print("Thiếu: " + ", ".join(missing))
    failing = [r.id for r in rows if results is not None and run_status(r, results)[1]]
    if failing:
        print("Có kiểm tra trượt ở lần chạy gần nhất: " + ", ".join(failing))
    for req_id, where in unknown:
        print(f"Mã lạ {req_id} ở {where}: không có trong PRD", file=sys.stderr)
    return 1 if missing or unknown or failing else 0


if __name__ == "__main__":
    raise SystemExit(main())
