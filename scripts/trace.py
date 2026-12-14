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

Dùng: python scripts/trace.py [--missing] [--markdown OUT.md]
"""

import argparse
import re
import sys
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


@dataclass
class Requirement:
    id: str
    text: str
    checks: list[str] = field(default_factory=list)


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
        out += [(i, f"{rel}:{n} (thủ công)") for i in dict.fromkeys(_ANY_ID.findall(line))]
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


def render(rows: list[Requirement], *, only_missing: bool = False) -> str:
    lines = ["| Yêu cầu | Số kiểm tra | Kiểm tra |", "| --- | --- | --- |"]
    for r in rows:
        if only_missing and r.checks:
            continue
        checks = "<br>".join(r.checks) if r.checks else "**THIẾU**"
        lines.append(f"| {r.id} | {len(r.checks)} | {checks} |")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Bảng truy vết FR/NFR → kiểm tra (AD-32)")
    parser.add_argument("--missing", action="store_true", help="chỉ in yêu cầu chưa có kiểm tra")
    parser.add_argument("--markdown", help="ghi bảng đầy đủ ra tệp Markdown")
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
    table = render(rows, only_missing=args.missing)
    print(table)
    if args.markdown:
        Path(args.markdown).write_text(render(rows) + "\n", encoding="utf-8", newline="\n")

    missing = [r.id for r in rows if not r.checks]
    covered = len(rows) - len(missing)
    print(f"\nCó kiểm tra: {covered}/{len(rows)}. Còn thiếu: {len(missing)}.")
    if missing:
        print("Thiếu: " + ", ".join(missing))
    for req_id, where in unknown:
        print(f"Mã lạ {req_id} ở {where}: không có trong PRD", file=sys.stderr)
    return 1 if missing or unknown else 0


if __name__ == "__main__":
    raise SystemExit(main())
