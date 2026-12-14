"""scripts/trace.py (AD-32): đọc 79 yêu cầu từ PRD, tìm kiểm tra gắn mã, báo yêu cầu còn thiếu."""

import importlib.util
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "trace.py"


@pytest.fixture(scope="module")
def trace():
    spec = importlib.util.spec_from_file_location("trace_script", SCRIPT)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    sys.modules["trace_script"] = module
    spec.loader.exec_module(module)
    yield module
    sys.modules.pop("trace_script", None)


def test_prd_co_55_fr_va_24_nfr(trace) -> None:
    reqs = trace.read_requirements()
    assert sum(r.startswith("FR-") for r in reqs) == 55
    assert sum(r.startswith("NFR-") for r in reqs) == 24
    assert reqs["FR-13"].text.startswith("Kết thúc Chuyến")


def test_quet_marker_describe_va_checklist(trace, tmp_path) -> None:
    tests = tmp_path / "backend" / "tests"
    tests.mkdir(parents=True)
    (tests / "test_a.py").write_text(
        "import pytest\n\n"
        '@pytest.mark.req("FR-13", "NFR-04")\n'
        "def test_tra_xe(api):\n    pass\n\n"
        "@pytest.mark.req('FR-99')\n"
        "async def test_ma_la():\n    pass\n",
        encoding="utf-8",
    )
    (tests / "test_b.py").write_text(
        'import pytest\n\npytestmark = pytest.mark.req("FR-55")\n', encoding="utf-8"
    )
    e2e = tmp_path / "web" / "e2e"
    e2e.mkdir(parents=True)
    (e2e / "x.spec.ts").write_text(
        'test.describe("FR-24, NFR-11 khóa xe đang chạy", () => {});\n'
        'test.describe("không có mã", () => {});\n',
        encoding="utf-8",
    )
    demo = tmp_path / "docs" / "demo"
    demo.mkdir(parents=True)
    (demo / "checklist.md").write_text(
        "| NFR-13 | Mở PUBLIC_BASE_URL trên điện thoại | thấy ổ khóa |\n", encoding="utf-8"
    )

    found = trace.collect(tmp_path)
    assert ("FR-13", "backend/tests/test_a.py::test_tra_xe") in found
    assert ("NFR-04", "backend/tests/test_a.py::test_tra_xe") in found
    assert ("FR-55", "backend/tests/test_b.py") in found
    assert ("FR-24", "web/e2e/x.spec.ts:1") in found
    assert ("NFR-11", "web/e2e/x.spec.ts:1") in found
    assert ("NFR-13", "docs/demo/checklist.md:1 (thủ công)") in found

    rows, unknown = trace.build(trace.read_requirements(), found)
    assert len(rows) == 79
    assert [r.id for r in rows][:2] == ["FR-01", "FR-02"]
    assert rows[-1].id == "NFR-24"
    assert unknown == [("FR-99", "backend/tests/test_a.py::test_ma_la")]
    by_id = {r.id: r for r in rows}
    assert by_id["FR-13"].checks == ["backend/tests/test_a.py::test_tra_xe"]
    assert "**THIẾU**" in trace.render(rows)


def test_repo_du_79_yeu_cau_co_kiem_tra(trace, capsys) -> None:
    """Story 15.3: cả 79 yêu cầu có ít nhất một kiểm tra, mã thoát 0."""
    code = trace.main(["--missing"])
    out = capsys.readouterr().out
    assert "Có kiểm tra: 79/79. Còn thiếu: 0." in out
    assert code == 0


JUNIT_PYTEST = """<?xml version="1.0" encoding="utf-8"?><testsuites><testsuite name="pytest">
<testcase classname="tests.test_a" name="test_tra_xe[e_bike]" />
<testcase classname="tests.test_a" name="test_tra_xe[bike]"><failure message="x" /></testcase>
<testcase classname="tests.test_b" name="test_mot" />
<testcase classname="tests.test_b" name="test_hai"><skipped message="no db" /></testcase>
</testsuite></testsuites>"""

JUNIT_TS = """<?xml version="1.0" encoding="UTF-8" ?><testsuites>
<testsuite name="x.spec.ts"><testcase classname="x.spec.ts" name="FR-24 khóa › hỏi lại" />
<testcase classname="x.spec.ts" name="FR-24 khóa › hủy" /></testsuite></testsuites>"""


def test_cot_lan_chay_tu_junit(trace, tmp_path) -> None:
    (tmp_path / "py.xml").write_text(JUNIT_PYTEST, encoding="utf-8")
    (tmp_path / "e2e.xml").write_text(JUNIT_TS, encoding="utf-8")
    results = trace.read_junit(
        [f"backend={tmp_path / 'py.xml'}", f"web/e2e={tmp_path / 'e2e.xml'}"]
    )
    found = [
        ("FR-13", "backend/tests/test_a.py::test_tra_xe"),
        ("FR-55", "backend/tests/test_b.py"),
        ("FR-24", "web/e2e/x.spec.ts:1"),
        ("NFR-13", "docs/demo/checklist.md:1 (thủ công)"),
        ("NFR-13", "web/e2e/khong-chay.spec.ts:3"),
    ]
    rows, _ = trace.build(trace.read_requirements(), found)
    by_id = {r.id: r for r in rows}
    assert trace.run_status(by_id["FR-13"], results) == ("trượt 1/2", True)
    assert trace.run_status(by_id["FR-55"], results) == ("qua 1, bỏ qua 1", False)
    assert trace.run_status(by_id["FR-24"], results) == ("qua 2", False)
    assert trace.run_status(by_id["NFR-13"], results) == ("chưa chạy 1, thủ công 1", False)
    table = trace.render(rows, results=results)
    assert "| Yêu cầu | Số kiểm tra | Lần chạy | Kiểm tra |" in table
    assert "| FR-13 | 1 | trượt 1/2 | backend/tests/test_a.py::test_tra_xe |" in table
