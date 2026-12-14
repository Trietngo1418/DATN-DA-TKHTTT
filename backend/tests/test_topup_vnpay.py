"""Story 8.1 (FR-33) và 8.2 (FR-16, NFR-04, AD-14): nạp VNPay đúng một lần, điều chỉnh thủ công."""

import uuid
from urllib.parse import parse_qsl, urlsplit

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select

from app.core.audit import AuditLog
from app.core.config import get_settings
from app.core.enums import UserRole, WalletTxnKind
from app.integrations import vnpay
from app.modules.wallet import service as wallet
from app.modules.wallet.models import WalletTxn

SECRET = "khoa-bi-mat-sandbox-thu"


@pytest.fixture
def sandbox(monkeypatch):
    monkeypatch.setenv("VNPAY_ADAPTER", "sandbox")
    monkeypatch.setenv("VNPAY_TMN_CODE", "THU00001")
    monkeypatch.setenv("VNPAY_HASH_SECRET", SECRET)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def fake_gateway(monkeypatch):
    monkeypatch.setenv("VNPAY_ADAPTER", "fake")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _ipn(ref: str, amount: int, *, code: str = "00", secret: str = SECRET) -> dict[str, str]:
    p = {
        "vnp_TmnCode": "THU00001",
        "vnp_Amount": str(amount * 100),
        "vnp_TxnRef": ref,
        "vnp_ResponseCode": code,
        "vnp_TransactionStatus": code,
        "vnp_TransactionNo": "14123456",
        "vnp_OrderInfo": f"Nap vi UEH {ref}",
    }
    p["vnp_SecureHash"] = vnpay.sign(p, secret)
    return p


def test_ky_va_kiem_chu_ky_hmac_sha512() -> None:
    p = {"vnp_Amount": "1000000", "vnp_TxnRef": "abc", "vnp_OrderInfo": "Nap vi UEH abc"}
    p["vnp_SecureHash"] = vnpay.sign(p, SECRET)
    assert len(p["vnp_SecureHash"]) == 128 and vnpay.verify(p, SECRET)
    assert not vnpay.verify({**p, "vnp_Amount": "2000000"}, SECRET)
    assert not vnpay.verify(p, "khoa-khac")


@pytest.mark.req("FR-16")
@pytest.mark.req("NFR-04")
def test_ipn_goi_3_lan_chi_mot_giao_dich_return_khong_cong_tien(run_db, sandbox) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            await wallet.apply_txn(
                s, u.id, WalletTxnKind.TRIP_CHARGE, 1_500, f"trip:{uuid.uuid4()}"
            )
        async with client_for(sm) as c:
            made = await c.post("/api/v1/me/topups", json={"amount": 50_000}, headers=bearer(u))
            url = made.json()["pay_url"]
            q = dict(parse_qsl(urlsplit(url).query))
            ref = q["vnp_TxnRef"]
            # Người dùng tự gọi return URL "thành công" trước khi có IPN: không cộng tiền.
            ret = await c.get("/api/v1/payments/vnpay/return", params=_ipn(ref, 50_000))
            before = await c.get(f"/api/v1/me/topups/{made.json()['id']}", headers=bearer(u))
            replies = [
                (await c.get("/api/v1/payments/vnpay/ipn", params=_ipn(ref, 50_000))).json()
                for _ in range(3)
            ]
            bad_sig = (
                await c.get("/api/v1/payments/vnpay/ipn", params=_ipn(ref, 50_000, secret="sai"))
            ).json()
            after = await c.get(f"/api/v1/me/topups/{made.json()['id']}", headers=bearer(u))
            w = await c.get("/api/v1/me/wallet", headers=bearer(u))
        async with sm() as s:
            n = (
                await s.execute(
                    select(func.count()).select_from(WalletTxn).where(WalletTxn.kind == "topup")
                )
            ).scalar_one()
        return url, q, ret, before, replies, bad_sig, after, w, n

    url, q, ret, before, replies, bad_sig, after, w, n = run_db(body)
    assert url.startswith("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?")
    assert q["vnp_Amount"] == "5000000" and q["vnp_TmnCode"] == "THU00001"
    assert vnpay.verify(q, SECRET)
    assert ret.status_code == 303 and ret.headers["location"].endswith(
        f"?don={before.json()['id']}"
    )
    assert before.json()["status"] == "pending"
    assert [r["RspCode"] for r in replies] == ["00", "02", "02"]
    assert bad_sig["RspCode"] == "97"
    assert after.json()["status"] == "paid" and after.json()["balance"] == 48_500
    assert w.json() == {"balance": 48_500, "debt": 0}
    assert n == 1


def test_ipn_so_tien_lech_va_don_khong_co_khong_cong_tien(run_db, sandbox) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            made = await c.post("/api/v1/me/topups", json={"amount": 20_000}, headers=bearer(u))
            ref = dict(parse_qsl(urlsplit(made.json()["pay_url"]).query))["vnp_TxnRef"]
            wrong = (await c.get("/api/v1/payments/vnpay/ipn", params=_ipn(ref, 99_000))).json()
            missing = (
                await c.get("/api/v1/payments/vnpay/ipn", params=_ipn("khongco", 20_000))
            ).json()
            failed = (
                await c.get("/api/v1/payments/vnpay/ipn", params=_ipn(ref, 20_000, code="24"))
            ).json()
            order = (
                await c.get(f"/api/v1/me/topups/{made.json()['id']}", headers=bearer(u))
            ).json()
            w = (await c.get("/api/v1/me/wallet", headers=bearer(u))).json()
            small = await c.post("/api/v1/me/topups", json={"amount": 5_000}, headers=bearer(u))
        return wrong, missing, failed, order, w, small

    wrong, missing, failed, order, w, small = run_db(body)
    assert (wrong["RspCode"], missing["RspCode"], failed["RspCode"]) == ("04", "01", "00")
    assert order["status"] == "failed" and w == {"balance": 0, "debt": 0}
    assert small.status_code == 422


def test_cong_gia_thanh_toan_va_huy(run_db, fake_gateway) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            out = []
            for ket_qua in ("ok", "huy"):
                made = await c.post("/api/v1/me/topups", json={"amount": 30_000}, headers=bearer(u))
                url = urlsplit(made.json()["pay_url"])
                assert url.path == "/api/v1/payments/vnpay/fake-pay"
                hop = await c.get(f"{url.path}?{url.query}&ket_qua={ket_qua}")
                back = urlsplit(hop.headers["location"])
                ret = await c.get(f"{back.path}?{back.query}")
                order = (
                    await c.get(f"/api/v1/me/topups/{made.json()['id']}", headers=bearer(u))
                ).json()
                out.append((hop.status_code, ret.headers["location"], order["status"]))
            w = (await c.get("/api/v1/me/wallet", headers=bearer(u))).json()
        return out, w

    out, w = run_db(body)
    assert [o[0] for o in out] == [303, 303]
    assert all(o[1].startswith("/app/vi/nap-tien/ket-qua?don=") for o in out)
    assert [o[2] for o in out] == ["paid", "failed"]
    assert w == {"balance": 30_000, "debt": 0}


@pytest.mark.req("FR-33")
def test_qtv_nap_hoan_thu_cong_ly_do_bat_buoc_mot_khoa_mot_giao_dich(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            await wallet.apply_txn(
                s, renter.id, WalletTxnKind.TRIP_CHARGE, 3_500, f"trip:{uuid.uuid4()}"
            )
        key = f"manual:{uuid.uuid4()}"
        body_ = {
            "kind": "manual_topup",
            "amount": 50_000,
            "reason": "VNPay lỗi buổi sáng",
            "idempotency_key": key,
        }
        url = f"/api/v1/staff/renters/{renter.id}/wallet-adjustments"
        async with client_for(sm) as c:
            first = await c.post(url, json=body_, headers=bearer(admin))
            again = await c.post(url, json=body_, headers=bearer(admin))
            no_reason = await c.post(url, json={**body_, "reason": ""}, headers=bearer(admin))
            denied = await c.post(url, json=body_, headers=bearer(ops))
            not_renter = await c.post(
                f"/api/v1/staff/renters/{ops.id}/wallet-adjustments",
                json={**body_, "idempotency_key": f"manual:{uuid.uuid4()}"},
                headers=bearer(admin),
            )
            txns = await c.get(
                f"/api/v1/staff/renters/{renter.id}/transactions", headers=bearer(admin)
            )
            mine = await c.get("/api/v1/me/wallet", headers=bearer(renter))
        async with sm() as s:
            logs = (await s.execute(select(AuditLog.action, AuditLog.actor_id))).all()
        return admin, first, again, no_reason, denied, not_renter, txns, mine, logs

    admin, first, again, no_reason, denied, not_renter, txns, mine, logs = run_db(body)
    assert first.status_code == 201 and first.json()["id"] == again.json()["id"]
    assert (first.json()["debt_delta"], first.json()["balance_after"]) == (-3_500, 46_500)
    assert no_reason.status_code == 422
    assert no_reason.json()["error"]["details"]["fields"][0]["loc"][-1] == "reason"
    assert denied.status_code == 403 and not_renter.status_code == 404
    assert txns.json()["total"] == 2 and txns.json()["items"][0]["reason"] == "VNPay lỗi buổi sáng"
    assert mine.json() == {"balance": 46_500, "debt": 0}
    assert logs == [("wallet.manual_topup", admin.id)]
