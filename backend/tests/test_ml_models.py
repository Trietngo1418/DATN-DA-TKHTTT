"""Khung học máy (story 11.1): năm mô hình đạt mục tiêu trên dữ liệu gài sẵn, script đánh giá."""

from datetime import date, timedelta

import pytest

from app.ml.data import HistoryFrames, frames_from_history
from app.ml.eval.__main__ import main as eval_main
from app.ml.features import RISK_FEATURE_LABELS, RISK_FEATURES
from app.ml.models import MODELS
from app.ml.models.remaining_range import predict_range_km
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, generate


@pytest.fixture(scope="module")
def frames() -> HistoryFrames:
    return frames_from_history(generate("ml", DEFAULT_SEED, date(2026, 12, 14)))


@pytest.mark.parametrize("name", list(MODELS))
def test_mo_hinh_dat_muc_tieu_tren_tap_kiem_thu(frames: HistoryFrames, name: str) -> None:
    ev = MODELS[name].evaluate(frames, ML_SEED)
    failed = [m.key for m in ev.metrics if m.passed is False]
    assert ev.passed, failed
    assert ev.baseline  # bảng luôn có mốc so sánh (hoặc ghi rõ không có)
    again = MODELS[name].evaluate(frames, ML_SEED)
    assert again.metrics_dict() == ev.metrics_dict()  # seed cố định: chạy lại ra cùng số


def test_nguy_co_hong_du_xe_va_mot_toi_ba_yeu_to(frames: HistoryFrames) -> None:
    scores = MODELS["risk"].fit(frames, ML_SEED).artifact["scores"]
    assert len(scores) == 50
    assert scores.risk.is_monotonic_decreasing
    for factors in scores.top_factors:
        assert 1 <= len(factors) <= 3
        assert set(factors) <= set(RISK_FEATURES)
    assert set(RISK_FEATURE_LABELS) == set(RISK_FEATURES)


def test_du_bao_7_ngay_moi_bai_moi_khung(frames: HistoryFrames) -> None:
    forecast = MODELS["forecast"].fit(frames, ML_SEED).artifact["forecast"]
    assert len(forecast) == 7 * 6 * 6
    assert forecast.slot_start.min() >= frames.end
    assert forecast.slot_start.max() < frames.end + timedelta(days=7)
    assert (forecast.predicted >= 0).all()


def test_quang_duong_con_di_duoc_hop_ly(frames: HistoryFrames) -> None:
    artifact = MODELS["range"].fit(frames, ML_SEED).artifact
    scooter = predict_range_km(artifact, "N-01", "e_scooter", 100)
    ebike = predict_range_km(artifact, "N-22", "e_bike", 100)
    assert 15 < scooter < 35
    assert 25 < ebike < 50
    assert predict_range_km(artifact, "N-01", "e_scooter", 50) < scooter


def test_nhom_hanh_vi_co_ten_va_thanh_vien(frames: HistoryFrames) -> None:
    artifact = MODELS["cluster"].fit(frames, ML_SEED).artifact
    centers = artifact["centers"]
    assert set(artifact["members"].cluster) == set(centers.index)
    assert {"Đi liên cơ sở giờ cao điểm", "Đi ngắn trong khuôn viên", "Dùng cuối tuần"} <= set(
        centers.name
    )
    assert (centers["size"] < 5).any()  # kiểu 3 người rơi vào nhóm "Khác"


def test_lenh_danh_gia_in_bang_kem_moc(capsys: pytest.CaptureFixture[str]) -> None:
    assert eval_main(["forecast", "--no-db"]) == 0
    out = capsys.readouterr().out
    assert "| Chỉ số | Mô hình | Mốc | Mục tiêu | Đạt |" in out
    assert "cùng khung giờ tuần trước" in out
    assert "Đạt mọi mục tiêu: có" in out
