"""Story 2.2: đăng ký bằng email trường, kích hoạt bằng mã OTP (FR-01, FR-02, NFR-05, AD-31)."""

import re
from datetime import timedelta

import pytest
from authutil import PASSWORD, client_for
from sqlalchemy import select

from app.core import security
from app.core.permissions import SESSION_COOKIE
from app.integrations import email as mail
from app.integrations.email import templates
from app.modules.accounts.models import OtpCode, UserAccount
from app.modules.catalog import settings as catalog_settings

REG = "/api/v1/auth/register"
VERIFY = "/api/v1/auth/verify-otp"
RESEND = "/api/v1/auth/resend-otp"


def _form(email: str, **over) -> dict:
    return {
        "email": email,
        "password": PASSWORD,
        "accept_terms": True,
        "allow_location": True,
        **over,
    }


def _code(message: mail.EmailMessage) -> str:
    found = re.search(r"\b(\d{6})\b", message.text)
    assert found, message.text
    return found.group(1)


async def _users(sm) -> list[UserAccount]:
    async with sm() as s:
        return list((await s.execute(select(UserAccount).order_by(UserAccount.email))).scalars())


@pytest.mark.req("FR-01")
def test_gmail_bi_tu_choi_khong_tao_tai_khoan(run_db, outbox) -> None:
    async def body(sm):
        async with client_for(sm) as c:
            r = await c.post(REG, json=_form("ban@gmail.com"))
        return r, await _users(sm)

    r, users = run_db(body)
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "EMAIL_NOT_UEH"
    assert users == [] and outbox.sent == []


@pytest.mark.req("FR-01", "NFR-12")
def test_email_truong_tao_tai_khoan_chua_kich_hoat_dung_loai(run_db, outbox) -> None:
    async def body(sm):
        async with client_for(sm) as c:
            sv = await c.post(REG, json=_form(" LanAnh@ST.ueh.edu.vn "))
            gv = await c.post(REG, json=_form("thuha@ueh.edu.vn"))
        async with sm() as s:
            otps = list((await s.execute(select(OtpCode))).scalars())
        return sv, gv, await _users(sm), otps

    sv, gv, users, otps = run_db(body)
    assert sv.status_code == 201
    assert sv.json() == {
        "email": "lananh@st.ueh.edu.vn",
        "renter_kind": "student",
        "otp_ttl_minutes": 10,
        "email_sent": True,
    }
    assert gv.json()["renter_kind"] == "staff"
    by_email = {u.email: u for u in users}
    student = by_email["lananh@st.ueh.edu.vn"]
    assert (student.status, student.role, student.renter_kind) == ("pending", "renter", "student")
    assert student.consented_at is not None
    assert student.password_hash.startswith("$2b$") and PASSWORD not in student.password_hash
    # Thư tiếng Việt tới đúng hộp thư; CSDL chỉ có bản băm của mã.
    assert [m.to for m in outbox.sent] == ["lananh@st.ueh.edu.vn", "thuha@ueh.edu.vn"]
    code = _code(outbox.sent[0])
    assert "Mã kích hoạt" in outbox.sent[0].subject
    assert all(code not in o.code_hash for o in otps)


@pytest.mark.req("FR-01", "NFR-05")
def test_chua_dong_y_dieu_khoan_hoac_vi_tri_va_email_da_dang_ky(run_db, outbox) -> None:
    async def body(sm):
        async with client_for(sm) as c:
            terms = await c.post(REG, json=_form("a@st.ueh.edu.vn", accept_terms=False))
            loc = await c.post(REG, json=_form("a@st.ueh.edu.vn", allow_location=False))
            first = await c.post(REG, json=_form("a@st.ueh.edu.vn"))
            again = await c.post(REG, json=_form("A@st.ueh.edu.vn"))
            bad = await c.post(REG, json=_form("khong-phai-email"))
            short = await c.post(REG, json=_form("b@st.ueh.edu.vn", password="ngan"))
        return terms, loc, first, again, bad, short, await _users(sm)

    terms, loc, first, again, bad, short, users = run_db(body)
    assert terms.json()["error"]["code"] == "TERMS_NOT_ACCEPTED"
    assert loc.json()["error"]["code"] == "LOCATION_NOT_ALLOWED"
    assert first.status_code == 201
    assert again.status_code == 409
    assert again.json()["error"] == {
        "code": "EMAIL_TAKEN",
        "message": "email already registered",
        "details": {"activated": False},
    }
    assert bad.json()["error"]["code"] == "EMAIL_INVALID"
    assert short.status_code == 422
    assert [u.email for u in users] == ["a@st.ueh.edu.vn"]


@pytest.mark.req("FR-02")
def test_ma_dung_thi_kich_hoat_va_dang_nhap_luon(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        async with client_for(sm) as c:
            await c.post(REG, json=_form("sv@st.ueh.edu.vn"))
            code = _code(outbox.sent[-1])
            ok = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": f" {code} "})
            cookie = c.cookies.get(SESSION_COOKIE)
            me = await c.get("/api/v1/me/permissions")
            reuse = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": code})
        return ok, cookie, me, reuse, await _users(sm)

    ok, cookie, me, reuse, users = run_db(body)
    assert ok.status_code == 200
    data = ok.json()
    assert data["user"]["renter_kind"] == "student" and data["user"]["role"] == "renter"
    assert data["token_type"] == "bearer" and cookie == data["access_token"]
    set_cookie = ok.headers["set-cookie"].lower()
    assert "httponly" in set_cookie and "secure" in set_cookie and "samesite=lax" in set_cookie
    assert me.status_code == 200
    assert reuse.json()["error"]["code"] == "ALREADY_ACTIVATED"
    assert users[0].status == "active" and users[0].activated_at == fake_clock()


@pytest.mark.req("FR-02")
def test_ma_sai_ma_het_han_va_gui_lai_ma(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        out = {}
        async with client_for(sm) as c:
            await c.post(REG, json=_form("sv@st.ueh.edu.vn"))
            old = _code(outbox.sent[-1])
            wrong = "000000" if old != "000000" else "111111"
            out["wrong"] = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": wrong})
            out["too_soon"] = await c.post(RESEND, json={"email": "sv@st.ueh.edu.vn"})
            fake_clock.advance(timedelta(minutes=10))
            out["expired"] = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": old})
            out["resend"] = await c.post(RESEND, json={"email": "sv@st.ueh.edu.vn"})
            new = _code(outbox.sent[-1])
            if new != old:
                out["old"] = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": old})
            out["new"] = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": new})
            out["unknown"] = await c.post(RESEND, json={"email": "ai@st.ueh.edu.vn"})
            out["active"] = await c.post(RESEND, json={"email": "sv@st.ueh.edu.vn"})
        return out

    out = run_db(body)
    assert out["wrong"].status_code == 422
    assert out["wrong"].json()["error"]["code"] == "OTP_INVALID"
    assert out["wrong"].json()["error"]["details"] == {"attempts_left": 4}
    assert out["too_soon"].status_code == 429
    assert out["too_soon"].json()["error"]["code"] == "OTP_RESEND_TOO_SOON"
    assert out["expired"].json()["error"]["code"] == "OTP_EXPIRED"
    assert out["resend"].status_code == 200 and len(outbox.sent) == 2
    if "old" in out:
        assert out["old"].json()["error"]["code"] == "OTP_INVALID"
    assert out["new"].status_code == 200
    assert out["unknown"].status_code == 404
    assert out["unknown"].json()["error"]["code"] == "EMAIL_NOT_REGISTERED"
    assert out["active"].json()["error"]["code"] == "ALREADY_ACTIVATED"


@pytest.mark.req("FR-02")
def test_sai_5_lan_thi_ma_het_hieu_luc(run_db, outbox) -> None:
    async def body(sm):
        async with client_for(sm) as c:
            await c.post(REG, json=_form("sv@st.ueh.edu.vn"))
            code = _code(outbox.sent[-1])
            wrong = "000000" if code != "000000" else "111111"
            tries = [
                await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": wrong})
                for _ in range(5)
            ]
            after = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": code})
        return tries, after

    tries, after = run_db(body)
    assert [t.json()["error"]["code"] for t in tries] == ["OTP_INVALID"] * 4 + [
        "OTP_TOO_MANY_ATTEMPTS"
    ]
    assert after.json()["error"]["code"] == "OTP_EXPIRED"


@pytest.mark.req("FR-02")
def test_han_otp_doc_tu_cau_hinh(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        async with sm() as s, s.begin():
            await catalog_settings.set(s, "otp_ttl_minutes", 2, actor=None)
        async with client_for(sm) as c:
            reg = await c.post(REG, json=_form("sv@st.ueh.edu.vn"))
            code = _code(outbox.sent[-1])
            fake_clock.advance(timedelta(minutes=2, seconds=1))
            late = await c.post(VERIFY, json={"email": "sv@st.ueh.edu.vn", "code": code})
        return reg, late

    reg, late = run_db(body)
    assert reg.json()["otp_ttl_minutes"] == 2
    assert "2 phút" in outbox.sent[0].text
    assert late.json()["error"]["code"] == "OTP_EXPIRED"


def test_may_chu_thu_loi_van_tao_tai_khoan_va_bao_chua_gui(run_db) -> None:
    mail.set_sender(mail.FakeSender(fail=True))
    try:

        async def body(sm):
            async with client_for(sm) as c:
                return await c.post(REG, json=_form("sv@st.ueh.edu.vn"))

        r = run_db(body)
    finally:
        mail.set_sender(None)
    assert r.status_code == 201 and r.json()["email_sent"] is False


def test_mau_thu_otp_tieng_viet() -> None:
    m = templates.activation_otp("sv@st.ueh.edu.vn", "048213", 10)
    assert m.subject == "Mã kích hoạt 048213"
    assert "048213" in m.text and "10 phút" in m.text
    assert m.html and "048213" in m.html and 'lang="vi"' in m.html
    assert security.hash_code("otp_activation", "x") != security.hash_code("reset", "x")
