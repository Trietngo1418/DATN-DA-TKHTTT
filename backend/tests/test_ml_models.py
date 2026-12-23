"""Khung học máy (story 11.1): sáu mô hình đạt mục tiêu trên dữ liệu gài sẵn, script đánh giá."""

from datetime import date, timedelta

import pytest

from app.ml import riding
from app.ml.data import HistoryFrames, frames_from_history
from app.ml.eval.__main__ import main as eval_main
from app.ml.factors import RISK_FEATURE_LABELS, RISK_FEATURE_UNITS, RISK_FEATURES
from app.ml.features import risk_snapshot
from app.ml.models import MODELS, risk
from app.ml.models.remaining_range import predict_range_km
from app.ml.runner import ML_SEED
from app.seed.history import DEFAULT_SEED, PROFILES, Generator, generate


@pytest.fixture(scope="module")
def frames() -> HistoryFrames:
    return frames_from_history(generate("ml", DEFAULT_SEED, date(2026, 12, 14)))


# Mỗi mô hình kiểm ở đúng một hàm, để mã yêu cầu chỉ gắn cho mô hình kiểm chứng nó:
# NFR-21 là MAPE dự báo, NFR-22 là bất thường và quãng đường, FR-49 và FR-51 là xếp hạng, nhóm,
# FR-52 là mức lái thường gặp.
_BY_REQ = {"forecast": "NFR-21", "anomaly": "NFR-22", "range": "NFR-22", "riding": "FR-52"}
_RANKED = ["risk", "cluster"]


def _dat_muc_tieu(frames: HistoryFrames, name: str) -> None:
    ev = MODELS[name].evaluate(frames, ML_SEED)
    failed = [m.key for m in ev.metrics if m.passed is False]
    assert ev.passed, failed
    assert ev.baseline  # bảng luôn có mốc so sánh (hoặc ghi rõ không có)
    again = MODELS[name].evaluate(frames, ML_SEED)
    assert again.metrics_dict() == ev.metrics_dict()  # seed cố định: chạy lại ra cùng số


def test_moi_mo_hinh_co_mot_ham_kiem_muc_tieu() -> None:
    assert set(MODELS) == set(_BY_REQ) | set(_RANKED)


@pytest.mark.req("NFR-21")
def test_du_bao_dat_mape_tren_tap_kiem_thu(frames: HistoryFrames) -> None:
    _dat_muc_tieu(frames, "forecast")


@pytest.mark.parametrize("name", ["anomaly", "range"])
@pytest.mark.req("NFR-22")
def test_mo_hinh_dat_muc_tieu_tren_tap_kiem_thu(frames: HistoryFrames, name: str) -> None:
    _dat_muc_tieu(frames, name)


@pytest.mark.parametrize("name", _RANKED)
@pytest.mark.req("FR-49", "FR-51")
def test_xep_hang_va_nhom_dat_muc_tieu(frames: HistoryFrames, name: str) -> None:
    _dat_muc_tieu(frames, name)


@pytest.mark.req("FR-52")
def test_muc_lai_thuong_dat_muc_tieu(frames: HistoryFrames) -> None:
    _dat_muc_tieu(frames, "riding")


@pytest.mark.req("FR-52")
def test_muc_lai_thuong_di_xa_thi_thuong_nhieu_lan_hon(frames: HistoryFrames) -> None:
    coef = MODELS["riding"].fit(frames, ML_SEED).params["coef"]
    for kind in riding.KINDS:
        near = riding.usual(coef[kind], riding.terms(1000, 6, "e_scooter"))
        far = riding.usual(coef[kind], riding.terms(8000, 30, "e_scooter"))
        assert 0 < near < far


@pytest.mark.req("FR-52")
def test_so_muc_thuong_it_chuyen_hoac_it_lan_thi_khong_ket_luan() -> None:
    def one(trips: int, *n: tuple[int, float]) -> riding.RidingCompare:
        kinds = zip(riding.KINDS, n, strict=True)
        return riding.RidingCompare(trips, tuple(riding.KindCompare(k, *v) for k, v in kinds))

    hard = one(20, (23, 9.3), (12, 6.3), (16, 5.4))
    assert hard.rough and hard.worst is not None and hard.worst.kind == "overspeed"
    assert not one(4, (23, 9.3), (12, 6.3), (16, 5.4)).rough  # dưới 5 Chuyến
    assert one(20, (2, 0.6), (1, 0.5), (0, 0.4)).worst is None  # 2 lần có thể chỉ là ngẫu nhiên
    calm = one(40, (10, 11.0), (7, 8.0), (3, 4.0))
    assert not calm.rough and calm.worst is None
    assert riding.chance_at_least(0, 2.0) == 1.0
    assert abs(riding.chance_at_least(3, 2.0) - 0.3233) < 1e-3


@pytest.mark.req("FR-49")
def test_nguy_co_hong_du_xe_va_mot_toi_ba_yeu_to(frames: HistoryFrames) -> None:
    scores = MODELS["risk"].fit(frames, ML_SEED).artifact["scores"]
    assert len(scores) == 50
    assert scores.risk.is_monotonic_decreasing
    for factors in scores.top_factors:
        assert 1 <= len(factors) <= 3
        assert set(factors) <= set(RISK_FEATURES)
    assert set(RISK_FEATURE_LABELS) == set(RISK_FEATURES) == set(RISK_FEATURE_UNITS)


@pytest.mark.req("FR-49")
def test_nguy_co_hong_xe_chay_nhieu_do_nhieu_len_dau(frames: HistoryFrames) -> None:
    """AC 11.5: Xe chạy nhiều km và đổ nhiều nằm trong 10 Xe đầu; yếu tố không ngược chiều."""
    fitted = MODELS["risk"].fit(frames, ML_SEED)
    model = fitted.artifact["model"]
    coef = dict(zip(risk.FEATURES, model.steps[-1][1].coef_[0], strict=True))
    assert min(coef.values()) >= 0  # thêm km, thêm lần đổ không bao giờ làm Nguy cơ giảm
    assert coef["km_since_maintenance"] > 0 and coef["falls"] > 0
    rows = fitted.outputs
    assert [r["risk"] for r in rows] == sorted((r["risk"] for r in rows), reverse=True)
    top = [r["vehicle_code"] for r in rows[:10]]
    feats = {r["vehicle_code"]: r["features"] for r in rows}
    by_km = sorted(feats, key=lambda c: -feats[c]["km_since_maintenance"])[:3]
    assert set(by_km) <= set(top)
    gen = Generator(PROFILES["ml"], DEFAULT_SEED, date(2026, 12, 14))
    abused = {code for code, v in gen.vehicles.items() if v.abuse}
    assert len(abused & set(top)) >= 3, (abused, top)
    # Cùng một Xe, thêm km và thêm lần đổ thì Nguy cơ tăng.
    snap = risk_snapshot(frames, frames.end)
    x = snap.loc[[rows[-1]["vehicle_code"]], risk.FEATURES].copy()
    before = model.predict_proba(x)[0, 1]
    x["km_since_maintenance"] += 100
    x["falls"] += 2
    assert model.predict_proba(x)[0, 1] > before
    # Yếu tố của Xe Nguy cơ cao: hệ số dương và giá trị cao hơn trung bình của dữ liệu học.
    mean = dict(zip(risk.FEATURES, model.steps[0][1].mean_, strict=True))
    for r in rows[:10]:
        assert 1 <= len(r["top_factors"]) <= 3
        for code in r["top_factors"]:
            assert coef[code] > 0 and r["features"][code] > mean[code] - 1e-3


@pytest.mark.req("FR-43")
def test_du_bao_7_ngay_moi_bai_moi_khung(frames: HistoryFrames) -> None:
    forecast = MODELS["forecast"].fit(frames, ML_SEED).artifact["forecast"]
    assert len(forecast) == 7 * 6 * 6
    assert forecast.slot_start.min() >= frames.end
    assert forecast.slot_start.max() < frames.end + timedelta(days=7)
    assert (forecast.predicted >= 0).all()


@pytest.mark.req("FR-45")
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


def test_hoi_quy_he_so_khong_am_khop_scikit_learn_khi_khong_cham_can(tmp_path) -> None:
    """Hệ số thật đều dương thì `NonNegativeLogit` cho cùng kết quả với LogisticRegression."""
    import joblib
    import numpy as np
    from sklearn.linear_model import LogisticRegression

    from app.ml.models.base import NotEnoughData

    rng = np.random.default_rng(0)
    x = rng.normal(size=(2000, 3))
    y = (rng.random(2000) < 1 / (1 + np.exp(-(x @ [1.5, 0.8, 0.4] - 1.2)))).astype(int)
    ours = risk.NonNegativeLogit(C=1.0).fit(x, y)
    ref = LogisticRegression(C=1.0, class_weight="balanced", max_iter=2000).fit(x, y)
    assert ours.converged_
    np.testing.assert_allclose(ours.coef_, ref.coef_, atol=1e-3)
    # Hệ số chặn = của bản cân lớp + log-odds tỉ lệ nền: điểm quay về thang của dữ liệu, thứ hạng
    # giữ nguyên.
    np.testing.assert_allclose(ours.intercept_ - ours.prior_shift_, ref.intercept_, atol=1e-3)
    assert ours.prior_shift_ == pytest.approx(np.log(y.mean() / (1 - y.mean())))
    p = ours.predict_proba(x)[:, 1]
    assert abs(p.mean() - y.mean()) < 0.03 < abs(ref.predict_proba(x)[:, 1].mean() - y.mean())
    unshifted = ours.decision_function(x) - ours.prior_shift_
    np.testing.assert_array_equal(
        np.argsort(p, kind="stable"), np.argsort(unshifted, kind="stable")
    )
    # Đặc trưng làm giảm nguy cơ thì hệ số bị chặn ở 0, không âm.
    flipped = risk.NonNegativeLogit().fit(np.column_stack([x, -x[:, 0]]), y)
    assert flipped.coef_.min() >= 0 and flipped.coef_[0, 3] == 0
    path = tmp_path / "m.joblib"
    joblib.dump(ours, path)
    np.testing.assert_array_equal(joblib.load(path).predict_proba(x), ours.predict_proba(x))
    with pytest.raises(NotEnoughData):
        risk.NonNegativeLogit().fit(x, np.zeros(2000))


def test_yeu_to_du_phong_khi_khong_co_yeu_to_duong(frames: HistoryFrames) -> None:
    import numpy as np

    model = MODELS["risk"].fit(frames, ML_SEED).artifact["model"]
    snap = risk_snapshot(frames, frames.end)[risk.FEATURES]
    quiet = snap.iloc[[0]].copy()
    quiet[:] = 0.0  # Xe vừa bảo trì, chưa chạy: mọi đặc trưng thấp hơn trung bình
    quiet["days_since_added"] = 400.0
    coef = model.steps[-1][1].coef_[0]
    (factors,) = risk.top_factors(model, quiet)
    assert len(factors) == 1 and coef[risk.FEATURES.index(factors[0])] > 0
    model.steps[-1][1].coef_ = np.zeros_like(model.steps[-1][1].coef_)
    assert risk.top_factors(model, quiet) == [["days_since_added"]]
