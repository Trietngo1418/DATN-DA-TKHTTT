"""Story 2.6 (phần 2.7): hồ sơ cá nhân và đổi mật khẩu (FR-05, UC05)."""

import pytest
from authutil import PASSWORD, bearer, client_for, make_user

from app.core.enums import UserRole
from app.core.permissions import SESSION_COOKIE

PROFILE = "/api/v1/me/profile"
CHANGE = "/api/v1/me/password"
LOGIN = "/api/v1/auth/login"
NEW_PASSWORD = "mat-khau-moi-2"


@pytest.mark.req("FR-05")
def test_nguoi_thue_sua_ho_ten_so_dien_thoai_email_va_loai_khong_doi(run_db) -> None:
    async def body(sm):
        user = await make_user(sm, "sv@st.ueh.edu.vn")
        auth = bearer(user)
        async with client_for(sm) as c:
            saved = await c.patch(
                PROFILE,
                headers=auth,
                json={
                    "full_name": "  Nguyễn   Lan Anh ",
                    "phone": "+84 901 234 567",
                    "email": "khac@st.ueh.edu.vn",
                    "renter_kind": "staff",
                },
            )
            again = await c.get(PROFILE, headers=auth)
            bad_phone = await c.patch(
                PROFILE, headers=auth, json={"full_name": "A", "phone": "12345"}
            )
            cleared = await c.patch(PROFILE, headers=auth, json={"full_name": "", "phone": " "})
        return saved, again, bad_phone, cleared

    saved, again, bad_phone, cleared = run_db(body)
    assert saved.status_code == 200
    assert again.json() == saved.json()
    assert again.json()["full_name"] == "Nguyễn Lan Anh"
    assert again.json()["phone"] == "0901234567"
    assert again.json()["email"] == "sv@st.ueh.edu.vn"
    assert again.json()["renter_kind"] == "student"
    assert bad_phone.status_code == 422
    assert bad_phone.json()["error"]["code"] == "PHONE_INVALID"
    assert (cleared.json()["full_name"], cleared.json()["phone"]) == (None, None)


@pytest.mark.req("FR-05")
def test_nhan_vien_sua_ho_so_bi_403(run_db) -> None:
    async def body(sm):
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            return await c.patch(PROFILE, headers=bearer(op), json={"full_name": "X"})

    r = run_db(body)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "FORBIDDEN"


@pytest.mark.req("FR-05")
def test_doi_mat_khau_phien_khac_thoat_phien_nay_duoc_cap_lai(run_db) -> None:
    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        creds = {"email": "sv@st.ueh.edu.vn", "password": PASSWORD}
        async with client_for(sm) as other, client_for(sm) as c:
            await other.post(LOGIN, json=creds)
            await c.post(LOGIN, json=creds)
            old_cookie = c.cookies.get(SESSION_COOKIE)
            out = {
                "wrong": await c.post(
                    CHANGE, json={"current_password": "sai-mat-khau", "new_password": NEW_PASSWORD}
                ),
                "same": await c.post(
                    CHANGE, json={"current_password": PASSWORD, "new_password": PASSWORD}
                ),
                "short": await c.post(
                    CHANGE, json={"current_password": PASSWORD, "new_password": "ngan"}
                ),
                "ok": await c.post(
                    CHANGE, json={"current_password": PASSWORD, "new_password": NEW_PASSWORD}
                ),
            }
            out["renewed"] = c.cookies.get(SESSION_COOKIE) != old_cookie
            out["this_session"] = await c.get(PROFILE)
            out["other_session"] = await other.get(PROFILE)
            out["old_pw"] = await c.post(LOGIN, json=creds)
            out["new_pw"] = await c.post(
                LOGIN, json={"email": "sv@st.ueh.edu.vn", "password": NEW_PASSWORD}
            )
        return out

    out = run_db(body)
    assert out["wrong"].json()["error"]["code"] == "WRONG_PASSWORD"
    assert out["same"].json()["error"]["code"] == "PASSWORD_UNCHANGED"
    assert out["short"].status_code == 422
    assert out["ok"].status_code == 200 and out["renewed"]
    assert out["this_session"].status_code == 200
    assert out["other_session"].status_code == 401
    assert out["old_pw"].json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert out["new_pw"].status_code == 200


@pytest.mark.req("FR-05")
def test_nhan_vien_doi_mat_khau_bang_token(run_db) -> None:
    async def body(sm):
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        async with client_for(sm) as c:
            r = await c.post(
                CHANGE,
                headers=bearer(op),
                json={"current_password": PASSWORD, "new_password": NEW_PASSWORD},
            )
            login = await c.post(LOGIN, json={"email": "vh@ueh.edu.vn", "password": NEW_PASSWORD})
        return r, login

    r, login = run_db(body)
    assert r.status_code == 200 and r.json()["user"]["role"] == "operator"
    assert login.status_code == 200
