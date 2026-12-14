"""Script đánh giá AI (story 9.1, phần 9.2): với FakeLlm ra 100%, ghi model_run."""

import asyncio
import shutil
from datetime import UTC, datetime
from pathlib import Path

import pytest
from sqlalchemy import select

from app.integrations.ai import set_llm
from app.integrations.ai.fake import FakeLlm
from app.integrations.ai.port import TripFacts
from app.ml.eval import llm as eval_llm
from app.ml.runs import ModelRun

FIXTURES = Path(__file__).parent / "fixtures" / "ai"


def test_bo_mau_du_30_moi_loai() -> None:
    assert len(eval_llm.load_complaints(FIXTURES)) == 30
    for task in ("damage", "return", "helmet"):
        samples = eval_llm.load_photo_samples(task, FIXTURES)
        assert len(samples) == 30
        assert len({s.file for s in samples}) == 30
    labels = [s["label"] for s in eval_llm.load_complaints(FIXTURES)]
    assert {label: labels.count(label) for label in labels} == {
        "gps_route": 5,
        "wrong_time": 5,
        "broken_mid_trip": 5,
        "cannot_end": 5,
        "double_charge": 5,
        "other": 5,
    }


def test_khieu_nai_voi_fake_dat_100_va_tom_tat_khop_so_lieu() -> None:
    result = asyncio.run(eval_llm.run_eval("complaint", FakeLlm(), FIXTURES))
    m = result.metrics()
    assert m["n"] == 30 and m["accuracy"] == 1.0
    assert m["summary_consistent"] == 30
    table = eval_llm.format_table(result)
    assert "100.0%" in table and "kn-11" in table


@pytest.mark.parametrize("task", ["damage", "return", "helmet"])
def test_anh_voi_fake_dat_100(task, tmp_path) -> None:
    shutil.copy(FIXTURES / f"{task}.csv", tmp_path / f"{task}.csv")
    images = tmp_path / "images" / task
    images.mkdir(parents=True)
    samples = eval_llm.load_photo_samples(task, tmp_path)
    for s in samples[:-2]:  # hai ảnh cuối cố ý thiếu
        (images / s.file).write_bytes(b"\xff\xd8\xff")
    result = asyncio.run(eval_llm.run_eval(task, FakeLlm(), tmp_path))
    m = result.metrics()
    assert (m["n"], m["missing"], m["accuracy"]) == (28, 2, 1.0)


def test_chua_co_anh_thi_bao_thieu() -> None:
    result = asyncio.run(eval_llm.run_eval("helmet", FakeLlm(), FIXTURES, limit=3))
    if any(not r.missing for r in result.rows):
        pytest.skip("bộ ảnh mẫu đã có ảnh")
    assert result.metrics()["missing"] == 3


def test_tom_tat_co_so_la_bi_bat() -> None:
    trip = TripFacts(
        vehicle_type="e_bike",
        started_at=datetime(2026, 12, 3, 7, 5, tzinfo=UTC),
        ended_at=datetime(2026, 12, 3, 7, 36, tzinfo=UTC),
        minutes=31,
        distance_m=2600,
        fare=9050,
    )
    ok, wrong = eval_llm.summary_numbers_ok(
        "Chuyến 31 phút, đi 2,6 km, Cước 9.050đ.", "Lốp xẹp, phải dắt 2 lần", trip
    )
    assert ok and wrong == []
    ok, wrong = eval_llm.summary_numbers_ok("Chuyến 45 phút, Cước 12.000đ.", "Lốp xẹp", trip)
    assert not ok and wrong == ["45", "12.000"]


def test_main_in_bang_khong_ghi_csdl(capsys) -> None:
    set_llm(FakeLlm())
    try:
        assert eval_llm.main(["--task", "complaint", "--no-db", "--limit", "5"]) == 0
    finally:
        set_llm(None)
    out = capsys.readouterr().out
    assert "Tỉ lệ đúng: 5/5" in out


def test_ghi_model_run(run_db) -> None:
    result = asyncio.run(eval_llm.run_eval("complaint", FakeLlm(), FIXTURES, limit=4))

    async def go(sm):
        run_id = await eval_llm.record(sm, result)
        async with sm() as s:
            return run_id, (await s.execute(select(ModelRun))).scalars().all()

    run_id, rows = run_db(go)
    assert [r.run_id for r in rows] == [run_id]
    row = rows[0]
    assert (row.model, row.kind, row.trigger, row.status) == (
        "llm.complaint",
        "eval",
        "cli",
        "succeeded",
    )
    assert row.params["prompt_version"] >= 1 and row.params["ai_model"] == "fake"
    assert row.metrics["accuracy"] == 1.0 and row.metrics["n"] == 4


@pytest.mark.parametrize("task", ["helmet", "return"])
def test_bo_anh_tong_hop_du_30_anh_khac_nhau(task, tmp_path) -> None:
    """Story 9.4, 9.5: 30 ảnh vẽ tổng hợp có nhãn, mỗi tệp một cảnh riêng, đúng tên trong CSV."""
    from PIL import Image

    from app.ml.eval.synth_photos import generate

    s = generate(task, tmp_path, FIXTURES)
    names = [p.name for p in s.files]
    assert names == [x.file for x in eval_llm.load_photo_samples(task, FIXTURES)]
    assert len({p.read_bytes() for p in s.files}) == 30
    with Image.open(s.files[0]) as im:
        assert im.format == "JPEG" and max(im.size) == 640
    again = generate(task, tmp_path / "lan2", FIXTURES)
    assert again.files[5].read_bytes() == s.files[5].read_bytes()  # cùng tên tệp, cùng ảnh


@pytest.mark.parametrize("task", ["helmet", "return"])
def test_danh_gia_anh_tong_hop_va_ghi_model_run(task, run_db, capsys) -> None:
    set_llm(FakeLlm())
    try:
        assert eval_llm.main(["--task", task, "--synthetic", "--no-db"]) == 0
    finally:
        set_llm(None)
    out = capsys.readouterr().out
    assert "Tỉ lệ đúng: 30/30" in out and "ảnh vẽ tổng hợp" in out

    import tempfile

    from app.ml.eval.synth_photos import generate

    with tempfile.TemporaryDirectory() as tmp:
        generate(task, Path(tmp), FIXTURES)
        result = asyncio.run(eval_llm.run_eval(task, FakeLlm(), Path(tmp)))
    result.dataset = "synthetic"

    async def go(sm):
        await eval_llm.record(sm, result)
        async with sm() as s:
            return (await s.execute(select(ModelRun))).scalar_one()

    row = run_db(go)
    assert row.model == f"llm.{task}" and row.params["dataset"] == "synthetic"
    # FakeLlm đọc nhãn từ tên tệp: 30/30 chỉ kiểm khung chạy, không ghi là "đạt".
    assert row.metrics["n"] == 30 and row.metrics["passed"] is None
    assert row.params["circular"] is True


def _result(correct: int, *, missing: int = 0, provider: str = "anthropic") -> eval_llm.EvalResult:
    rows = [eval_llm.Row(sample=f"s{i}", expected="pass", correct=i < correct) for i in range(30)]
    for r in rows[:missing]:
        r.missing, r.correct = True, False
    return eval_llm.EvalResult("helmet", provider, "m", 1, rows=rows)


def test_dat_khi_du_30_mau_khong_thieu_anh_va_dung_it_nhat_70_phan_tram() -> None:
    assert _result(21).passed() is True  # 21/30 = 70%
    assert _result(20).passed() is False
    assert _result(30, missing=2).passed() is False  # 28/28 nhưng thiếu 2 ảnh
    assert _result(5).metrics()["passed"] is False
    short = _result(30)
    short.rows = short.rows[:5]  # --limit 5
    assert short.passed() is False
    assert _result(30, provider="fake").passed() is None


def test_canh_ve_lech_nhan_csv_thi_bao_loi(tmp_path) -> None:
    from app.ml.eval.synth_photos import generate

    fixtures = tmp_path / "fx"
    fixtures.mkdir()
    csv_text = (FIXTURES / "return.csv").read_text(encoding="utf-8")
    (fixtures / "return.csv").write_text(
        csv_text.replace("r16-fail.jpg,fail", "r16-fail.jpg,pass"), encoding="utf-8", newline=""
    )
    with pytest.raises(ValueError, match="r16-fail.jpg"):
        generate("return", tmp_path / "out", fixtures)
    assert not (tmp_path / "out").exists()  # báo lỗi trước khi vẽ


def test_synthetic_chi_cho_anh_doi_mu_va_tra_xe() -> None:
    with pytest.raises(SystemExit):
        eval_llm.main(["--task", "complaint", "--synthetic", "--no-db"])
