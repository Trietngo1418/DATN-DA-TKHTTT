"""Story 2.4: đăng nhập, đăng xuất, Khóa đăng nhập tạm thời, quên và đặt lại mật khẩu
(FR-03, FR-04, NFR-06, FR-55 thời gian khóa)."""

import re
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from authutil import PASSWORD, bearer, client_for, make_user
from sqlalchemy import select

from app.core.enums import AccountStatus, UserRole
from app.core.permissions import SESSION_COOKIE
from app.modules.accounts.models import UserAccount
from app.modules.catalog import settings as catalog_settings

LOGIN = "/api/v1/auth/login"
FORGOT = "/api/v1/auth/password/forgot"
CHECK = "/api/v1/auth/password/check"
RESET = "/api/v1/auth/password/reset"
NEW_PASSWORD = "mat-khau-moi-2"


def _creds(email: str, password: str = PASSWORD) -> dict:
    return {"email": email, "password": password}


def _token(text: str) -> str:
    link = re.search(r"https?://\S+", text)
    assert link, text
    url = urlparse(link.group(0))
    assert url.path == "/app/dat-mat-khau"
    return parse_qs(url.query)["token"][0]


async def _user(sm, email: str) -> UserAccount:
    async with sm() as s:
        return (await s.execute(select(UserAccount).where(UserAccount.email == email))).scalar_one()


@pytest.mark.req("FR-03")
def test_sai_mat_khau_khong_lo_email_co_ton_tai(run_db) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            return (
                await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn", "sai-mat-khau")),
                await c.post(LOGIN, json=_creds("khongco@st.ueh.edu.vn", "sai-mat-khau")),
            )

    wrong, unknown = run_db(body)
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()
    assert wrong.json()["error"]["code"] == "INVALID_CREDENTIALS"


@pytest.mark.req("FR-03")
def test_dang_nhap_dung_tra_vai_tro_va_dat_cookie(run_db) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        out = []
        for email in ("SV@st.ueh.edu.vn ", "vh@ueh.edu.vn", "qt@ueh.edu.vn"):
            async with client_for(sm) as c:
                r = await c.post(LOGIN, json=_creds(email))
                me = await c.get("/api/v1/me/profile")
                out.append((r, me, c.cookies.get(SESSION_COOKIE)))
        return out

    (sv, sv_me, sv_cookie), (vh, _, _), (qt, _, _) = run_db(body)
    assert sv.status_code == 200
    assert sv.json()["user"]["role"] == "renter" and sv_cookie == sv.json()["access_token"]
    assert sv_me.json()["email"] == "sv@st.ueh.edu.vn"
    assert sv_me.json()["renter_kind"] == "student"
    assert vh.json()["user"]["role"] == "operator"
    assert qt.json()["user"]["role"] == "admin"
    assert "password_hash" not in sv.text


@pytest.mark.req("NFR-06")
def test_sai_5_lan_thi_khoa_15_phut_ke_ca_mat_khau_dung(run_db, fake_clock) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            wrong = [
                await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn", "sai-mat-khau"))
                for _ in range(5)
            ]
            sixth = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            fake_clock.advance(timedelta(minutes=14, seconds=59))
            still = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            fake_clock.advance(timedelta(seconds=1))
            after = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
        return wrong, sixth, still, after, await _user(sm, "sv@st.ueh.edu.vn")

    wrong, sixth, still, after, user = run_db(body)
    assert [r.json()["error"]["code"] for r in wrong] == ["INVALID_CREDENTIALS"] * 5
    assert sixth.status_code == 429
    err = sixth.json()["error"]
    assert err["code"] == "LOGIN_LOCKED"
    assert err["details"]["retry_after_s"] == 15 * 60
    assert sixth.headers["retry-after"] == str(15 * 60)
    assert still.json()["error"]["details"]["retry_after_s"] == 1
    assert after.status_code == 200
    assert (user.failed_logins, user.login_locked_until) == (0, None)


@pytest.mark.req("NFR-06")
def test_bo_dem_ve_0_sau_lan_dung_va_thoi_gian_khoa_doc_cau_hinh(run_db, fake_clock) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        async with sm() as s, s.begin():
            await catalog_settings.set(s, "login_lock_minutes", 2, actor=None)
        async with client_for(sm) as c:
            bad = _creds("sv@st.ueh.edu.vn", "sai-mat-khau")
            for _ in range(4):
                await c.post(LOGIN, json=bad)
            ok = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            for _ in range(4):
                await c.post(LOGIN, json=bad)
            ok_again = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            for _ in range(5):
                await c.post(LOGIN, json=bad)
            locked = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            fake_clock.advance(timedelta(minutes=2))
            open_again = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
        return ok, ok_again, locked, open_again

    ok, ok_again, locked, open_again = run_db(body)
    assert ok.status_code == ok_again.status_code == 200
    assert locked.json()["error"]["details"]["retry_after_s"] == 120
    assert open_again.status_code == 200


@pytest.mark.req("FR-02", "FR-03")
def test_chua_kich_hoat_thi_bao_ma_rieng_sau_khi_dung_mat_khau(run_db) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn", status=AccountStatus.PENDING)
        async with client_for(sm) as c:
            return (
                await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn")),
                await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn", "sai-mat-khau")),
            )

    right, wrong = run_db(body)
    assert right.status_code == 403
    assert right.json()["error"]["code"] == "ACCOUNT_NOT_ACTIVATED"
    assert right.json()["error"]["details"] == {"email": "sv@st.ueh.edu.vn"}
    assert wrong.json()["error"]["code"] == "INVALID_CREDENTIALS"


@pytest.mark.req("FR-03")
def test_dang_xuat_xoa_cookie_roi_trang_can_dang_nhap_tra_401(run_db) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm) as c:
            await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            before = await c.get("/api/v1/me/profile")
            out = await c.post("/api/v1/auth/logout")
            after = await c.get("/api/v1/me/profile")
        return before, out, after

    before, out, after = run_db(body)
    assert before.status_code == 200
    assert out.status_code == 200 and out.json() == {"ok": True}
    set_cookie = out.headers["set-cookie"].lower()
    assert set_cookie.startswith(f"{SESSION_COOKIE}=") and "max-age=0" in set_cookie
    assert after.status_code == 401


@pytest.mark.req("FR-04")
def test_quen_mat_khau_dat_lai_bang_link(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        user = await make_user(sm, "sv@st.ueh.edu.vn")
        old_token = bearer(user)
        out = {}
        async with client_for(sm) as c:
            out["unknown"] = await c.post(FORGOT, json={"email": "ai@st.ueh.edu.vn"})
            out["sent"] = await c.post(FORGOT, json={"email": " SV@st.ueh.edu.vn"})
            token = _token(outbox.sent[-1].text)
            out["check"] = await c.post(CHECK, json={"token": token})
            out["short"] = await c.post(RESET, json={"token": token, "password": "ngan"})
            out["reset"] = await c.post(RESET, json={"token": token, "password": NEW_PASSWORD})
            out["reuse"] = await c.post(RESET, json={"token": token, "password": NEW_PASSWORD})
            out["old_pw"] = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn"))
            out["new_pw"] = await c.post(LOGIN, json=_creds("sv@st.ueh.edu.vn", NEW_PASSWORD))
            out["old_token"] = await c.get("/api/v1/me/profile", headers=old_token)
            out["junk"] = await c.post(CHECK, json={"token": "khong-co"})
        return out, await _user(sm, "sv@st.ueh.edu.vn")

    out, user = run_db(body)
    assert out["unknown"].status_code == 404
    assert out["unknown"].json()["error"]["code"] == "EMAIL_NOT_REGISTERED"
    assert out["sent"].json() == {
        "email": "sv@st.ueh.edu.vn",
        "ttl_minutes": 30,
        "email_sent": True,
    }
    assert outbox.sent[-1].subject == "Đặt lại mật khẩu"
    assert out["check"].json() == {"email": "sv@st.ueh.edu.vn"}
    assert out["short"].status_code == 422
    assert out["reset"].status_code == 200
    assert out["reuse"].json()["error"]["code"] == "RESET_LINK_INVALID"
    assert out["old_pw"].json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert out["new_pw"].status_code == 200
    assert out["old_token"].status_code == 401
    assert out["junk"].json()["error"]["code"] == "RESET_LINK_INVALID"
    assert user.token_version == 1


@pytest.mark.req("FR-04")
def test_link_het_han_gui_lai_va_link_moi_thay_link_cu(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        out = {}
        async with client_for(sm) as c:
            await c.post(FORGOT, json={"email": "sv@st.ueh.edu.vn"})
            first = _token(outbox.sent[-1].text)
            out["too_soon"] = await c.post(FORGOT, json={"email": "sv@st.ueh.edu.vn"})
            fake_clock.advance(timedelta(minutes=30))
            out["expired"] = await c.post(CHECK, json={"token": first})
            out["expired_reset"] = await c.post(
                RESET, json={"token": first, "password": NEW_PASSWORD}
            )
            await c.post(FORGOT, json={"email": "sv@st.ueh.edu.vn"})
            second = _token(outbox.sent[-1].text)
            fake_clock.advance(timedelta(minutes=1))
            await c.post(FORGOT, json={"email": "sv@st.ueh.edu.vn"})
            out["replaced"] = await c.post(CHECK, json={"token": second})
        return out

    out = run_db(body)
    assert out["too_soon"].status_code == 429
    assert out["too_soon"].json()["error"]["code"] == "RESET_TOO_SOON"
    assert out["expired"].json()["error"]["code"] == "RESET_LINK_EXPIRED"
    assert out["expired"].json()["error"]["details"] == {"email": "sv@st.ueh.edu.vn"}
    assert out["expired_reset"].json()["error"]["code"] == "RESET_LINK_EXPIRED"
    assert out["replaced"].json()["error"]["code"] == "RESET_LINK_INVALID"


@pytest.mark.req("FR-04")
def test_nhan_vien_tao_bang_cli_dat_lai_mat_khau_roi_dang_nhap(run_db, outbox) -> None:
    async def body(sm):
        await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            # Khóa đăng nhập vì sai nhiều lần rồi đặt lại mật khẩu: khóa được gỡ.
            for _ in range(5):
                await c.post(LOGIN, json=_creds("vh@ueh.edu.vn", "sai-mat-khau"))
            locked = await c.post(LOGIN, json=_creds("vh@ueh.edu.vn"))
            await c.post(FORGOT, json={"email": "vh@ueh.edu.vn"})
            token = _token(outbox.sent[-1].text)
            await c.post(RESET, json={"token": token, "password": NEW_PASSWORD})
            return locked, await c.post(LOGIN, json=_creds("vh@ueh.edu.vn", NEW_PASSWORD))

    locked, ok = run_db(body)
    assert locked.json()["error"]["code"] == "LOGIN_LOCKED"
    assert ok.status_code == 200 and ok.json()["user"]["role"] == "operator"
