"""PUBLIC_BASE_URL là gốc duy nhất của mọi URL tuyệt đối (story 1.11, NFR-13, AD-29).

Đổi sang tên miền tunnel thì QR trên nhãn xe, return URL VNPay (cổng thật và cổng giả) và link đặt
lại mật khẩu đều theo, không cần sửa mã.
"""

from collections.abc import Iterator

import pytest

from app.core.config import Settings, get_settings
from app.integrations import vnpay
from app.modules.accounts.service import reset_link
from app.modules.fleet.vehicles import qr_url
from app.modules.wallet import payments

BASE = "https://ten-demo.ngrok-free.app"


@pytest.fixture
def tunnel(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("PUBLIC_BASE_URL", BASE + "/")
    monkeypatch.setenv("VNPAY_ADAPTER", "fake")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.mark.req("NFR-13")
def test_url_tuyet_doi_theo_ten_mien_tunnel(tunnel: None) -> None:
    assert get_settings().public_base_url == BASE
    assert qr_url("dev-abc123") == f"{BASE}/app/x/dev-abc123"
    assert payments.return_url() == f"{BASE}/api/v1/payments/vnpay/return"
    assert vnpay.gateway().pay_url == f"{BASE}/api/v1/payments/vnpay/fake-pay"
    assert reset_link("t0k") == f"{BASE}/app/dat-mat-khau?token=t0k"


@pytest.mark.req("NFR-13")
def test_return_url_vnpay_that_nam_trong_url_da_ky(tunnel: None) -> None:
    from datetime import UTC, datetime

    gw = vnpay.Gateway("TMNTHU01", "khoa-thu", "https://sandbox.vnpayment.vn/x", fake=False)
    params = vnpay.pay_params(
        gw,
        txn_ref="R1",
        amount=50_000,
        order_info="Nap vi",
        return_url=payments.return_url(),
        ip_addr="127.0.0.1",
        now=datetime(2026, 12, 15, tzinfo=UTC),
    )
    url = vnpay.signed_url(gw.pay_url, params, gw.hash_secret)
    assert (
        "vnp_ReturnUrl=https%3A%2F%2Ften-demo.ngrok-free.app%2Fapi%2Fv1%2Fpayments%2Fvnpay%2Freturn"
        in url
    )


@pytest.mark.parametrize(
    "bad",
    ["ten-demo.ngrok-free.app", "ftp://ten-demo.ngrok-free.app", f"{BASE}/app", f"{BASE}?a=1"],
)
def test_public_base_url_sai_bao_loi_ro(monkeypatch: pytest.MonkeyPatch, bad: str) -> None:
    monkeypatch.setenv("PUBLIC_BASE_URL", bad)
    with pytest.raises(ValueError, match="PUBLIC_BASE_URL"):
        Settings(_env_file=None)
