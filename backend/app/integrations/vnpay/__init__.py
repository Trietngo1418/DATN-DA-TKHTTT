"""Cổng VNPay 2.1.0 (AD-14): ký URL thanh toán và kiểm chữ ký IPN bằng HMAC-SHA512.

Hàm thuần, không gọi mạng: VNPay gọi vào ta (IPN), ta chỉ ký URL để chuyển người dùng đi.
Bản giả (`fake`) dùng cùng cách ký với khóa giả, trang "cổng" là endpoint nội bộ.
"""

import hashlib
import hmac
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from urllib.parse import quote_plus, urlencode

VERSION = "2.1.0"
VN_TZ = timezone(timedelta(hours=7))
FAKE_SECRET = "khoa-gia-cua-cong-vnpay-gia"
FAKE_TMN = "GIA00001"
SKIP = ("vnp_SecureHash", "vnp_SecureHashType")

# Mã trả lời IPN theo tài liệu VNPay.
IPN_OK = ("00", "Confirm Success")
IPN_NOT_FOUND = ("01", "Order not found")
IPN_ALREADY = ("02", "Order already confirmed")
IPN_BAD_AMOUNT = ("04", "Invalid amount")
IPN_BAD_SIGNATURE = ("97", "Invalid Checksum")
IPN_ERROR = ("99", "Unknown error")


@dataclass(frozen=True, slots=True)
class Gateway:
    tmn_code: str
    hash_secret: str
    pay_url: str
    fake: bool


def _hash_data(params: dict[str, str]) -> str:
    return "&".join(
        f"{k}={quote_plus(str(v))}"
        for k, v in sorted(params.items())
        # Chỉ ký tham số vnp_*: tham số khác trên URL (ví dụ của cổng giả) không đổi chữ ký.
        if k.startswith("vnp_") and k not in SKIP and v != ""
    )


def sign(params: dict[str, str], secret: str) -> str:
    return hmac.new(secret.encode(), _hash_data(params).encode(), hashlib.sha512).hexdigest()


def verify(params: dict[str, str], secret: str) -> bool:
    got = params.get("vnp_SecureHash", "")
    return bool(got) and hmac.compare_digest(got.lower(), sign(params, secret))


def vn_time(at: datetime) -> str:
    return at.astimezone(VN_TZ).strftime("%Y%m%d%H%M%S")


def pay_params(
    gw: Gateway,
    *,
    txn_ref: str,
    amount: int,
    order_info: str,
    return_url: str,
    ip_addr: str,
    now: datetime,
) -> dict[str, str]:
    return {
        "vnp_Version": VERSION,
        "vnp_Command": "pay",
        "vnp_TmnCode": gw.tmn_code,
        "vnp_Amount": str(amount * 100),
        "vnp_CurrCode": "VND",
        "vnp_TxnRef": txn_ref,
        "vnp_OrderInfo": order_info,
        "vnp_OrderType": "other",
        "vnp_Locale": "vn",
        "vnp_ReturnUrl": return_url,
        "vnp_IpAddr": ip_addr,
        "vnp_CreateDate": vn_time(now),
        "vnp_ExpireDate": vn_time(now + timedelta(minutes=15)),
    }


def signed_url(base: str, params: dict[str, str], secret: str) -> str:
    return f"{base}?{_hash_data(params)}&{urlencode({'vnp_SecureHash': sign(params, secret)})}"


def gateway() -> Gateway:
    from app.core.config import get_settings

    st = get_settings()
    real = bool(st.vnpay_tmn_code and st.vnpay_hash_secret)
    if st.vnpay_adapter == "sandbox" and not real:
        raise RuntimeError("VNPAY_ADAPTER=sandbox cần VNPAY_TMN_CODE và VNPAY_HASH_SECRET")
    if st.vnpay_adapter == "fake" or (st.vnpay_adapter == "auto" and not real):
        base = st.public_base_url.rstrip("/") + "/api/v1/payments/vnpay/fake-pay"
        return Gateway(FAKE_TMN, FAKE_SECRET, base, fake=True)
    assert st.vnpay_tmn_code and st.vnpay_hash_secret
    return Gateway(st.vnpay_tmn_code, st.vnpay_hash_secret, st.vnpay_pay_url, fake=False)
