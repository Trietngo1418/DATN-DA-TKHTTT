"""Bảng kết quả AI và học máy cho báo cáo (story 15.3, phần 15.4): cột khớp tài liệu, số khớp
`python -m app.ml.eval`, ngưỡng không nới, AI giả không được điền như số đo."""

import asyncio
import shutil
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from app.integrations.ai.fake import FakeLlm
from app.ml.eval import __main__ as eval_cli
from app.ml.eval import report
from app.ml.models import MODELS
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED

END = date(2026, 12, 14)
DOC = Path(__file__).resolve().parents[2] / "docs" / "demo" / "ket-qua-ai-ml.md"
FIXTURES = Path(__file__).parent / "fixtures" / "ai"


@pytest.fixture(scope="module")
def run() -> report.MlRun:
    # Cỡ nhỏ: 2 seed × 1 tuần thử cho phần kiểm lùi; năm mô hình vẫn chạy đủ trên seed chính.
    return report.measure_ml(DEFAULT_SEED, END, seeds=2, folds=1)


def _doc_table(heading: str) -> list[list[str]]:
    lines = DOC.read_text(encoding="utf-8").splitlines()
    start = lines.index(heading)
    rows = []
    for line in lines[start + 1 :]:
        if line.startswith("## "):
            break
        if line.startswith("|"):
            rows.append([c.strip() for c in line.strip().strip("|").split("|")])
    return rows


def test_cot_va_dong_khop_tai_lieu() -> None:
    if not DOC.is_file():
        pytest.skip("không có docs/ (chạy trong image)")
    ml = _doc_table("## Học máy")
    assert ml[0] == list(report.ML_HEADER)
    specs = list(report.ML_SPECS.values())
    specs[1] = (specs[1][0].format(seeds=10, folds=3), *specs[1][1:])
    assert [r[:4] for r in ml[2:]] == [list(s) for s in specs]
    ai = _doc_table("## AI tạo sinh")
    assert ai[0] == list(report.AI_HEADER)
    assert [r[0] for r in ai[2:]] == [s[2] for s in report.AI_SPECS]
    latency = _doc_table("## Thời gian phản hồi")
    assert latency[0] == list(report.LATENCY_HEADER)
    assert [r[0] for r in latency[2:]] == [s[1] for s in report.LATENCY_SPECS]


def test_so_va_run_id_trung_lenh_danh_gia(
    run: report.MlRun, monkeypatch: pytest.MonkeyPatch
) -> None:
    rows = report.ml_rows(run)
    assert len(rows) == len(report.ML_SPECS)
    forecast = rows[0]
    assert (forecast.result, forecast.baseline, forecast.verdict) == ("17,8%", "22,2%", "Đạt")
    # `python -m app.ml.eval forecast` ghi model_run đúng run_id cột cuối của bảng.
    seen: list[str] = []

    async def fake_record(ev, run_id, seed):
        seen.append(run_id)

    monkeypatch.setattr(eval_cli, "record", fake_record)
    assert eval_cli.main(["forecast"]) == 0
    assert seen == [run.run_id("forecast")] == ["eval:forecast:seed20261214:2026-12-14"]
    assert forecast.run_id == seen[0]
    assert rows[1].run_id == "backtest:forecast:seed20261214-20261215:folds1:2026-12-14"
    assert rows[1].spec[0] == "MAPE dự báo qua 2 seed × 1 tuần, khoảng tin cậy 95%"
    by_name = {r.spec[0]: r for r in rows}
    assert by_name["Tình huống bất thường gài sẵn bắt được"].result == "10/10"
    for name in ("Tỉ lệ báo nhầm trên Chuyến bình thường", "AUC Nguy cơ hỏng"):
        assert by_name[name].verdict == "Không xét"
    assert {r.verdict for r in rows} <= {"Đạt", "Không đạt", "Không xét"}


def test_do_phu_cham_theo_80_phan_tram_khong_noi(run: report.MlRun) -> None:
    def coverage_row(real: float, poisson: float) -> report.MlRow:
        folds = [{**r, "coverage": real, "coverage_poisson": poisson} for r in run.folds]
        return report.ml_rows(replace(run, folds=folds))[2]

    ok = coverage_row(0.817, 0.966)
    assert (ok.result, ok.baseline, ok.verdict) == ("81,7% (2 tuần thử)", "96,6%", "Đạt")
    assert coverage_row(0.775, 0.966).verdict == "Đạt"
    wide = coverage_row(0.966, 0.966)
    assert wide.verdict == "Không đạt"
    assert "lệch 16,6 điểm" in wide.why and "chưa hiệu chỉnh phủ 96,6%" in wide.why
    assert coverage_row(0.765, 0.966).verdict == "Không đạt"
    # Độ phủ thật của lần đo nhỏ (2 seed × 1 tuần) vẫn là khoảng đã hiệu chỉnh, không phải Poisson.
    measured = report.ml_rows(run)[2]
    assert measured.spec[3] == "Khoảng Poisson 80% chưa hiệu chỉnh"
    assert measured.verdict == "Đạt"


def test_lenh_report_khong_khoa_thi_cho_khoa_api(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(report, "resolve_provider", lambda settings: "fake")

    async def must_not_run(*args, **kwargs):
        raise AssertionError("không được chấm AI bằng FakeLlm")

    monkeypatch.setattr(report.eval_llm, "run_eval", must_not_run)
    out = tmp_path / "ket-qua.md"
    argv = ["report", "--seeds", "2", "--folds", "1", "--no-db", "--llm", "--out", str(out)]
    assert eval_cli.main(argv) == 0
    text = out.read_text(encoding="utf-8")
    assert "| " + " | ".join(report.ML_HEADER) + " |" in text
    assert "`eval:risk:seed20261214:2026-12-14`" in text
    assert "Chờ khóa API, chạy lệnh `uv run python -m app.ml.eval.llm --task complaint`" in text
    assert "Chờ khóa API và ảnh chụp" in text  # Báo hỏng chưa có ảnh chụp nào
    ai = text.split("## AI tạo sinh")[1].split("## Thông tin lần chạy")[0]
    # Năm dòng AI và năm dòng thời gian phản hồi đều "Chưa đo", không có số của FakeLlm.
    assert ai.count("| Chưa đo |") == 10 and "100,0%" not in ai
    assert "FakeLlm không đo được AI" in capsys.readouterr().err
    assert str(ML_SEED) in text and "`triage_complaint` v2" in text
    assert eval_cli.main(["report", "--seeds", "1"]) == 1


def test_ghi_model_run_dung_run_id_lenh_all(
    run: report.MlRun, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(report, "measure_ml", lambda *args: run)
    monkeypatch.setattr(report, "resolve_provider", lambda settings: "fake")
    seen: list[str] = []

    async def fake_record(ev, run_id, seed):
        seen.append(run_id)

    monkeypatch.setattr(report, "record", fake_record)
    assert report.main([]) == 0
    assert seen == [f"eval:{name}:seed{DEFAULT_SEED}:{END}" for name in MODELS]
    assert "Đã ghi 5 dòng" in capsys.readouterr().out

    async def broken(ev, run_id, seed):
        raise RuntimeError("Thiếu DATABASE_URL")

    monkeypatch.setattr(report, "record", broken)
    assert report.main([]) == 1  # vẫn in bảng, báo mã lỗi
    captured = capsys.readouterr()
    assert "Không ghi được (RuntimeError)" in captured.out
    assert "## Học máy" in captured.out


class StubLlm(FakeLlm):
    """Đóng vai model thật để kiểm phần điền số (FakeLlm thì bị từ chối)."""

    provider = "stub"
    model = "stub-1"


def test_co_khoa_thi_dien_so_ai(tmp_path: Path) -> None:
    for name in ("damage.csv", "return.csv", "helmet.csv", "complaints.json"):
        shutil.copy(FIXTURES / name, tmp_path / name)
    for task in ("return", "helmet"):  # đủ ảnh chụp (byte giả), không cần vẽ ảnh tổng hợp
        folder = tmp_path / "images" / task
        folder.mkdir(parents=True)
        for s in report.eval_llm.load_photo_samples(task, tmp_path):
            (folder / s.file).write_bytes(b"\xff\xd8\xff")
    with pytest.raises(ValueError, match="FakeLlm"):
        asyncio.run(report.measure_ai(FakeLlm(), tmp_path))
    results = asyncio.run(report.measure_ai(StubLlm(), tmp_path))
    ai = report.AiRun("anthropic", "stub-1", "low", data_dir=tmp_path, results=results)
    ai.run_ids = {"return": "eval:llm.return:x"}
    rows = {r[0]: r for r in report.ai_rows(ai)}
    ret = rows["Chấm Ảnh trả xe đúng đạt/không đạt"]
    assert ret[3:] == (
        "30 ảnh chụp",
        "30/30 = 100,0%",
        "Đạt",
        "stub-1, prompt `check_return_photo` v1",
        "`eval:llm.return:x`",
    )
    damage = rows["Phân loại ảnh Báo hỏng đúng loại lỗi"]
    assert damage[3:6] == ("0 ảnh chụp, thiếu 30", "Chưa có mẫu nào để chấm", "Chưa đo")
    summary = rows["Tóm tắt khiếu nại không bịa số"]
    assert summary[4:6] == ("30/30 tóm tắt khớp số liệu", "Đạt")
    latency = {r[0]: r for r in report.latency_rows(ai)}
    assert latency["Chấm Ảnh trả xe"][3].endswith("giây")
    assert latency["Chatbot trả lời"][5] == "Chưa đo"
    assert latency["Phân loại ảnh Báo hỏng"][3:] == ("Chưa có mẫu nào để chấm", "—", "Chưa đo")


def test_khong_co_bo_mau_thi_van_in_bang(tmp_path: Path) -> None:
    """Trong image không có tests/fixtures: bảng AI vẫn in, báo thiếu ảnh thay vì lỗi."""
    ai = report.AiRun("fake", "m", "low", data_dir=tmp_path)
    assert report.photo_count("damage", tmp_path) == (0, 30)
    rows = {r[0]: r for r in report.ai_rows(ai)}
    assert rows["Phân loại ảnh Báo hỏng đúng loại lỗi"][3] == "30 ảnh chụp (đang có 0/30)"
    assert "--synthetic" in rows["Chấm Ảnh đội mũ đúng có/không mũ"][4]
