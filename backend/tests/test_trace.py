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


def test_repo_hien_tai_bao_thieu_va_tra_ma_loi(trace, capsys) -> None:
    code = trace.main(["--missing"])
    out = capsys.readouterr().out
    assert code == 1
    assert "NFR-17" not in out.split("Thiếu:")[-1]
    covered = int(out.split("Có kiểm tra: ")[1].split("/")[0])
    missing = int(out.split("Còn thiếu: ")[1].split(".")[0])
    assert covered + missing == 79
    assert covered >= 3  # NFR-17 (pytest), NFR-01 (Playwright), NFR-16 (thủ công)
