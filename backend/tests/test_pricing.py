"""Một hàm Cước (AD-13, FR-35): làm tròn phút lên, km tới đồng nửa lên, không làm tròn tổng."""

import pytest

from app.modules.catalog.pricing import TariffRates, billed_minutes, compute_fare, distance_fee

SCOOTER_SV = TariffRates(unlock_fee=2000, per_minute=500, per_km=1000)


def test_vi_du_trong_story_ra_3500() -> None:
    fare = compute_fare(SCOOTER_SV, seconds=90, billed_m=500)
    assert (fare.unlock_fee, fare.minutes, fare.minute_fee, fare.distance_fee) == (
        2000,
        2,
        1000,
        500,
    )
    assert fare.total == 3500
    assert all(isinstance(v, int) for v in (fare.total, fare.minute_fee, fare.distance_fee))


@pytest.mark.parametrize(("seconds", "minutes"), [(0, 0), (1, 1), (60, 1), (61, 2), (3600, 60)])
def test_so_phut_lam_tron_len(seconds: int, minutes: int) -> None:
    assert billed_minutes(seconds) == minutes


@pytest.mark.parametrize(
    ("per_km", "meters", "fee"),
    [
        (1000, 2550, 2550),
        (1000, 2549, 2549),
        (250, 2, 1),
        (250, 1, 0),
        (500, 1001, 501),
        (0, 999, 0),
    ],
)
def test_km_lam_tron_toi_dong_nua_len(per_km: int, meters: int, fee: int) -> None:
    # 250 × 2 / 1000 = 0,5 → 1 (nửa lên); 250 × 1 / 1000 = 0,25 → 0.
    assert distance_fee(per_km, meters) == fee


def test_khong_lam_tron_tong_khop_20550_cua_ux() -> None:
    # 2.000 + 500 × 21 phút + 1.000 × 8,05 km = 20.550đ (UX Flow 3).
    assert compute_fare(SCOOTER_SV, seconds=21 * 60, billed_m=8050).total == 20550


def test_am_bao_loi() -> None:
    with pytest.raises(ValueError):
        compute_fare(SCOOTER_SV, seconds=-1, billed_m=0)
    with pytest.raises(ValueError):
        compute_fare(SCOOTER_SV, seconds=0, billed_m=-5)
