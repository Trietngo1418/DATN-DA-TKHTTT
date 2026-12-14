"""Kiểm tĩnh luật gợi ý thêm/bớt xe trên tuần kiểm thử (C5, bản rút gọn)."""

from datetime import date
from pathlib import Path

import pytest

from app.ml.data import frames_from_history
from app.ml.eval import rule_check as rc
from app.ml.results import suggest
from app.seed.history import DEFAULT_SEED, generate

END = date(2026, 12, 14)


@pytest.fixture(scope="module")
def results() -> list:
    return rc.run([DEFAULT_SEED], END)


def test_dem_dung_va_khop_luat_goi_y(results: list) -> None:
    for _, r, test in results:
        assert r.add + r.keep + r.remove == r.cells == 6 * 7 * 6
        assert r.missed <= r.short_cells and r.missed_lost <= r.lost
        assert all(
            t == suggest(p, v)
            for t, p, v in zip(test.tip, test.predicted, test.vehicles, strict=True)
        )
        assert (test.served >= 0).all() and (test.lost >= 0).all()
        assert r.busy_remove <= r.busy_cells and r.rotated <= r.false_alarms
    # Hai nguồn dự báo cùng một tuần thật: số Chuyến phục vụ và lượt mất trùng từng ô.
    served, demand = (t for _, _, t in results)
    assert (served.served.to_numpy() == demand.served.to_numpy()).all()
    assert (served.lost.to_numpy() == demand.lost.to_numpy()).all()


def test_du_bao_hoc_tu_nhu_cau_that_bo_sot_it_hon(results: list) -> None:
    by = {r.source: r for _, r, _ in results}
    now, fixed = by["served"], by["demand"]
    assert now.short_cells == fixed.short_cells and now.lost == fixed.lost > 0
    assert fixed.missed_lost < now.missed_lost
    # Seed 20261214: luật hôm nay bỏ sót gần hết lượt mất (35/35 lúc viết); học từ nhu cầu thật
    # thì bắt lại các sáng ngày thường ở cổng B (còn 14).
    assert now.missed_lost >= 0.8 * now.lost
    assert fixed.missed_lost <= 0.5 * now.missed_lost
    assert 0.6 < now.remove_share < 0.9
    far = rc.outskirts(results)
    assert far.lost <= fixed.missed_lost and 0 < far.scooters < far.vehicles


def test_cong_cac_seed(results: list) -> None:
    total = rc.total(results + results, "served")
    one = next(r for _, r, _ in results if r.source == "served")
    assert (total.cells, total.lost, total.false_alarms) == (
        2 * one.cells,
        2 * one.lost,
        2 * one.false_alarms,
    )


def test_can_luot_mat_de_kiem(results: list) -> None:
    frames = frames_from_history(generate("ml", DEFAULT_SEED, END))
    frames.lost = frames.lost.iloc[0:0]
    with pytest.raises(ValueError):
        rc.cells(frames, "served")


def test_lenh_ghi_bao_cao(tmp_path: Path) -> None:
    out = tmp_path / "c5.md"
    assert rc.main(["--out", str(out)]) == 0
    text = out.read_text(encoding="utf-8")
    assert "## Kết luận" in text and "Bãi cổng chính B" in text
