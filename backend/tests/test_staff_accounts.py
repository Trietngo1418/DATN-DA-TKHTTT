"""Story 6.4 (FR-32, NFR-10; AD-15, AD-17): Tài khoản nhân viên — tạo kèm thư mời đặt mật khẩu,
gán vai trò, vô hiệu hóa đăng xuất phiên đang mở, mọi thao tác ghi nhật ký, chỉ Quản trị viên."""

import re
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import pytest
from authutil import PASSWORD, bearer, client_for, make_user
from sqlalchemy import select

from app.core.audit import AuditLog
from app.core.enums import UserRole
from app.modules.accounts.models import UserAccount

STAFF = "/api/v1/staff/staff-accounts"
LOGIN = "/api/v1/auth/login"
RESET = "/api/v1/auth/password/reset"
CHECK = "/api/v1/auth/password/check"
FORGOT = "/api/v1/auth/password/forgot"
NEW_PASSWORD = "mat-khau-moi-2"


def _token(text: str) -> str:
    link = re.search(r"https?://\S+", text)
    assert link, text
    url = urlparse(link.group(0))
    assert url.path == "/app/dat-mat-khau"
    return parse_qs(url.query)["token"][0]


async def _user(sm, email: str) -> UserAccount:
    async with sm() as s:
        return (await s.execute(select(UserAccount).where(UserAccount.email == email))).scalar_one()


async def _actions(sm) -> list[str]:
    async with sm() as s:
        rows = await s.execute(
            select(AuditLog.action)
            .where(AuditLog.entity == "user_account")
            .order_by(AuditLog.at, AuditLog.action)
        )
        return list(rows.scalars())


@pytest.mark.req("FR-32", "NFR-10")
def test_tao_nhan_vien_gui_thu_moi_dat_mat_khau_roi_chi_thay_menu_van_hanh(
    run_db, outbox, fake_clock
) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        out = {}
        async with client_for(sm) as c:
            out["ops_list"] = await c.get(STAFF, headers=bearer(ops))
            out["ops_create"] = await c.post(
                STAFF, json={"email": "x@ueh.edu.vn"}, headers=bearer(ops)
            )
            out["ops_patch"] = await c.patch(
                f"{STAFF}/{admin.id}", json={"status": "disabled"}, headers=bearer(ops)
            )
            out["create"] = await c.post(
                STAFF,
                json={
                    "email": " Moi.NV@ueh.edu.vn ",
                    "full_name": "  Trần  Văn  Mới ",
                    "role": "operator",
                },
                headers=bearer(admin),
            )
            out["dup"] = await c.post(STAFF, json={"email": "vh@ueh.edu.vn"}, headers=bearer(admin))
            out["bad"] = await c.post(
                STAFF, json={"email": "khong-phai-email"}, headers=bearer(admin)
            )
            out["list"] = await c.get(STAFF, headers=bearer(admin))
            token = _token(outbox.sent[-1].text)
            out["pending_login"] = await c.post(
                LOGIN, json={"email": "moi.nv@ueh.edu.vn", "password": NEW_PASSWORD}
            )
            out["check"] = await c.post(CHECK, json={"token": token})
            out["reset"] = await c.post(RESET, json={"token": token, "password": NEW_PASSWORD})
            out["login"] = await c.post(
                LOGIN, json={"email": "moi.nv@ueh.edu.vn", "password": NEW_PASSWORD}
            )
            fresh = await _user(sm, "moi.nv@ueh.edu.vn")
            out["perms"] = await c.get("/api/v1/me/permissions", headers=bearer(fresh))
            out["after"] = await c.get(STAFF, headers=bearer(admin))
        return out, await _actions(sm)

    (out, actions) = run_db(body)
    for k in ("ops_list", "ops_create", "ops_patch"):
        assert out[k].status_code == 403, k
    c = out["create"]
    assert c.status_code == 201
    created = c.json()
    assert created["email"] == "moi.nv@ueh.edu.vn" and created["full_name"] == "Trần Văn Mới"
    assert created["role"] == "operator" and created["status"] == "pending"
    assert created["email_sent"] is True and created["invite_expires_at"] is not None
    assert created["activated_at"] is None
    mail = outbox.sent[-1]
    assert mail.to == "moi.nv@ueh.edu.vn" and mail.subject == "Đặt mật khẩu tài khoản nhân viên"
    assert "72 giờ" in mail.text
    assert out["dup"].status_code == 409
    assert out["dup"].json()["error"]["code"] == "EMAIL_TAKEN"
    assert out["dup"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "email"]
    assert out["bad"].status_code == 422
    assert out["bad"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "email"]
    rows = out["list"].json()
    # Chỉ nhân viên; tài khoản chờ đặt mật khẩu xếp sau tài khoản đang hoạt động (đồng hồ giả
    # đứng yên nên cùng giờ tạo, xếp tiếp theo email).
    assert [r["email"] for r in rows] == ["qtv@ueh.edu.vn", "vh@ueh.edu.vn", "moi.nv@ueh.edu.vn"]
    assert "password_hash" not in out["list"].text
    # Chưa đặt mật khẩu thì chưa đăng nhập được; link mở màn Đặt mật khẩu mới.
    assert out["pending_login"].json()["error"]["code"] == "INVALID_CREDENTIALS"
    assert out["check"].json() == {"email": "moi.nv@ueh.edu.vn"}
    assert out["reset"].status_code == 200
    assert out["login"].status_code == 200 and out["login"].json()["user"]["role"] == "operator"
    perms = set(out["perms"].json()["permissions"])
    assert "fleet.view" in perms and "staff.manage" not in perms and "trips.fare" not in perms
    after = {r["email"]: r for r in out["after"].json()}
    assert after["moi.nv@ueh.edu.vn"]["status"] == "active"
    assert after["moi.nv@ueh.edu.vn"]["invite_expires_at"] is None
    assert actions == ["staff.create"]


@pytest.mark.req("NFR-10", "FR-32")
def test_vo_hieu_hoa_dang_xuat_phien_dang_mo_doi_vai_tro_ghi_nhat_ky(run_db, outbox) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        ops2 = await make_user(sm, "vh2@ueh.edu.vn", UserRole.OPERATOR)
        out = {}
        async with client_for(sm) as c:
            # Nhân viên đang đăng nhập (token còn hạn).
            out["before"] = await c.get("/api/v1/staff/renters", headers=bearer(ops))
            out["disable"] = await c.patch(
                f"{STAFF}/{ops.id}", json={"status": "disabled"}, headers=bearer(admin)
            )
            out["old_token"] = await c.get("/api/v1/staff/renters", headers=bearer(ops))
            out["relogin"] = await c.post(
                LOGIN, json={"email": "vh@ueh.edu.vn", "password": PASSWORD}
            )
            out["forgot"] = await c.post(FORGOT, json={"email": "vh@ueh.edu.vn"})
            out["noop"] = await c.patch(
                f"{STAFF}/{ops.id}", json={"status": "disabled"}, headers=bearer(admin)
            )
            out["enable"] = await c.patch(
                f"{STAFF}/{ops.id}", json={"status": "active"}, headers=bearer(admin)
            )
            out["login_again"] = await c.post(
                LOGIN, json={"email": "vh@ueh.edu.vn", "password": PASSWORD}
            )
            out["promote"] = await c.patch(
                f"{STAFF}/{ops2.id}",
                json={"role": "admin", "full_name": "Ngô Hai"},
                headers=bearer(admin),
            )
            out["ops2_old"] = await c.get("/api/v1/staff/renters", headers=bearer(ops2))
            out["self_role"] = await c.patch(
                f"{STAFF}/{admin.id}", json={"role": "operator"}, headers=bearer(admin)
            )
            out["self_off"] = await c.patch(
                f"{STAFF}/{admin.id}", json={"status": "disabled"}, headers=bearer(admin)
            )
            out["self_name"] = await c.patch(
                f"{STAFF}/{admin.id}", json={"full_name": "Quản Trị"}, headers=bearer(admin)
            )
            renter = await make_user(sm, "sv@st.ueh.edu.vn")
            out["renter"] = await c.patch(
                f"{STAFF}/{renter.id}", json={"status": "disabled"}, headers=bearer(admin)
            )
        async with sm() as s:
            logs = (
                (
                    await s.execute(
                        select(AuditLog)
                        .where(AuditLog.entity == "user_account")
                        .order_by(AuditLog.at, AuditLog.action)
                    )
                )
                .scalars()
                .all()
            )
        return out, [(log.action, log.old_value, log.new_value) for log in logs]

    out, logs = run_db(body)
    assert out["before"].status_code == 200
    assert out["disable"].status_code == 200 and out["disable"].json()["status"] == "disabled"
    assert out["old_token"].status_code == 401
    assert out["relogin"].status_code == 403
    assert out["relogin"].json()["error"]["code"] == "ACCOUNT_DISABLED"
    assert out["forgot"].status_code == 404
    assert out["noop"].status_code == 200
    assert out["enable"].json()["status"] == "active"
    assert out["login_again"].status_code == 200
    p = out["promote"].json()
    assert p["role"] == "admin" and p["full_name"] == "Ngô Hai"
    assert out["ops2_old"].status_code == 401
    for k in ("self_role", "self_off"):
        assert out[k].status_code == 409, k
        assert out[k].json()["error"]["code"] == "STAFF_SELF_CHANGE"
    assert out["self_role"].json()["error"]["details"]["fields"][0]["loc"] == ["body", "role"]
    assert out["self_name"].status_code == 200
    assert out["renter"].status_code == 404
    assert out["renter"].json()["error"]["code"] == "STAFF_NOT_FOUND"
    assert logs == [
        ("staff.disable", {"status": "active"}, {"status": "disabled"}),
        ("staff.enable", {"status": "disabled"}, {"status": "active"}),
        (
            "staff.role_change",
            {"full_name": None, "role": "operator"},
            {"full_name": "Ngô Hai", "role": "admin"},
        ),
        ("staff.update", {"full_name": None}, {"full_name": "Quản Trị"}),
    ]


@pytest.mark.req("FR-32")
def test_gui_lai_thu_moi_link_cu_het_dung_va_link_het_han(run_db, outbox, fake_clock) -> None:
    async def body(sm):
        admin = await make_user(sm, "qtv@ueh.edu.vn", UserRole.ADMIN)
        out = {}
        async with client_for(sm) as c:
            created = await c.post(STAFF, json={"email": "moi@ueh.edu.vn"}, headers=bearer(admin))
            uid = created.json()["id"]
            first = _token(outbox.sent[-1].text)
            out["resend"] = await c.post(f"{STAFF}/{uid}/invite", headers=bearer(admin))
            second = _token(outbox.sent[-1].text)
            out["first"] = await c.post(CHECK, json={"token": first})
            fake_clock.advance(timedelta(hours=73))
            out["expired_list"] = await c.get(STAFF, headers=bearer(admin))
            out["expired"] = await c.post(CHECK, json={"token": second})
            # Thư mời hết hạn: nhân viên tự dùng "Quên mật khẩu" cũng kích hoạt được.
            out["forgot"] = await c.post(FORGOT, json={"email": "moi@ueh.edu.vn"})
            third = _token(outbox.sent[-1].text)
            out["reset"] = await c.post(RESET, json={"token": third, "password": NEW_PASSWORD})
            out["login"] = await c.post(
                LOGIN, json={"email": "moi@ueh.edu.vn", "password": NEW_PASSWORD}
            )
            out["resend_active"] = await c.post(f"{STAFF}/{uid}/invite", headers=bearer(admin))
        return out, await _actions(sm)

    out, actions = run_db(body)
    assert out["resend"].status_code == 200 and out["resend"].json()["email_sent"] is True
    assert out["first"].json()["error"]["code"] == "RESET_LINK_INVALID"
    pending = [r for r in out["expired_list"].json() if r["email"] == "moi@ueh.edu.vn"][0]
    assert pending["status"] == "pending" and pending["invite_expires_at"] is None
    assert out["expired"].json()["error"]["code"] == "RESET_LINK_EXPIRED"
    assert out["forgot"].status_code == 200
    assert out["reset"].status_code == 200
    assert out["login"].status_code == 200
    assert out["resend_active"].status_code == 409
    assert out["resend_active"].json()["error"]["code"] == "STAFF_NOT_PENDING"
    assert actions == ["staff.create", "staff.invite"]
