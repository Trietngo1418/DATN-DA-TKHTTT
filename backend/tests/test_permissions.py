"""Story 2.1: ma trận quyền một chỗ, JWT nhận từ Bearer hoặc cookie, thu hồi bằng token_version
(AD-15, AD-16, NFR-09 khung, NFR-12, NFR-05 vùng /me)."""

import asyncio
from datetime import timedelta
from typing import Annotated

from authutil import PASSWORD, bearer, client_for, make_user
from dbutil import fetch
from fastapi import APIRouter, Depends, FastAPI
from fastapi.routing import iter_route_contexts
from pydantic import BaseModel
from sqlalchemy import update
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app import cli
from app.core import db, security
from app.core.enums import UserRole
from app.core.permissions import (
    ROLE_PERMS,
    SESSION_COOKIE,
    CurrentUser,
    Perm,
    declared_perms,
    require,
)
from app.main import app as real_app
from app.main import create_app
from app.modules.accounts.models import UserAccount

# Vùng không cần token (AD-16) và các đường dẫn hệ thống.
OPEN_PREFIXES = ("/api/v1/public/", "/api/v1/auth/", "/api/v1/payments/")
OPEN_PATHS = {"/api/v1/health"}


def _has_require(dependant) -> bool:
    for dep in dependant.dependencies:
        if declared_perms(dep.call) is not None or _has_require(dep):
            return True
    return False


def unguarded_routes(app: FastAPI) -> list[str]:
    """Endpoint dưới /api/v1 (trừ vùng mở) thiếu `Depends(require(...))`."""
    missing = []
    for ctx in iter_route_contexts(app.routes):
        path = getattr(ctx, "path", "")
        dependant = getattr(ctx, "dependant", None)
        if not path.startswith("/api/") or path in OPEN_PATHS or path.startswith(OPEN_PREFIXES):
            continue
        if dependant is None or not _has_require(dependant):
            missing.append(f"{sorted(ctx.methods)} {path}")
    return missing


class Ok(BaseModel):
    ok: bool


def _app_with_admin_endpoint() -> FastAPI:
    app = create_app()
    router = APIRouter(prefix="/api/v1/staff/_thu", tags=["test"])

    @router.get("/admin", response_model=Ok)
    async def admin_only(
        user: Annotated[CurrentUser, Depends(require(Perm.SETTINGS_MANAGE))],
    ) -> Ok:
        return Ok(ok=user.role == UserRole.ADMIN)

    app.include_router(router)
    return app


def test_admin_gom_moi_quyen_cua_operator_va_nguoi_thue_khong_co_quyen_nhan_vien() -> None:
    assert ROLE_PERMS[UserRole.OPERATOR] < ROLE_PERMS[UserRole.ADMIN]
    assert not ROLE_PERMS[UserRole.RENTER] & (ROLE_PERMS[UserRole.ADMIN] - {Perm.ACCOUNT_SELF})
    # Mọi quyền đều thuộc ít nhất một vai trò; quyền tiền, giá, cấu hình không có ở operator.
    assert set(Perm) == set().union(*ROLE_PERMS.values())
    for p in (Perm.TARIFF_MANAGE, Perm.REPORTS_REVENUE, Perm.SETTINGS_MANAGE, Perm.TRIPS_FARE):
        assert p not in ROLE_PERMS[UserRole.OPERATOR]
    for role in UserRole:
        assert Perm.ACCOUNT_SELF in ROLE_PERMS[role]


def test_moi_endpoint_ngoai_vung_mo_deu_khai_bao_quyen() -> None:
    assert unguarded_routes(real_app) == []


def test_quet_router_bat_duoc_endpoint_quen_kiem_quyen() -> None:
    app = create_app()
    router = APIRouter(prefix="/api/v1/staff/_quen", tags=["test"])

    @router.get("/x", response_model=Ok)
    async def forgot() -> Ok:
        return Ok(ok=True)

    guarded = APIRouter(
        prefix="/api/v1/staff/_du", tags=["test"], dependencies=[Depends(require(Perm.FLEET_VIEW))]
    )

    @guarded.get("/x", response_model=Ok)
    async def by_router() -> Ok:
        return Ok(ok=True)

    app.include_router(router)
    app.include_router(guarded)
    assert unguarded_routes(app) == ["['GET'] /api/v1/staff/_quen/x"]


def test_endpoint_chi_cho_quan_tri_vien(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        renter = await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm, _app_with_admin_endpoint()) as c:
            url = "/api/v1/staff/_thu/admin"
            return (
                await c.get(url),
                await c.get(url, headers=bearer(op)),
                await c.get(url, headers=bearer(renter)),
                await c.get(url, headers=bearer(admin)),
                await c.get(url, headers={"Authorization": "Bearer khong-phai-jwt"}),
            )

    none, op, renter, admin, junk = run_db(body)
    assert none.status_code == 401 and none.json()["error"]["code"] == "UNAUTHENTICATED"
    assert op.status_code == 403 and op.json()["error"]["code"] == "FORBIDDEN"
    assert renter.status_code == 403
    assert admin.status_code == 200 and admin.json() == {"ok": True}
    assert junk.status_code == 401


def test_cookie_httponly_cung_dung_duoc(run_db) -> None:
    async def body(sm):
        admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
        token = security.create_token(admin.id, admin.role, admin.token_version).token
        async with client_for(sm, _app_with_admin_endpoint()) as c:
            c.cookies.set(SESSION_COOKIE, token)
            return await c.get("/api/v1/staff/_thu/admin")

    assert run_db(body).status_code == 200


def test_tang_token_version_thi_token_cu_bi_tu_choi(run_db) -> None:
    async def body(sm):
        user = await make_user(sm, "sv@st.ueh.edu.vn")
        old = bearer(user)
        async with client_for(sm) as c:
            before = await c.get("/api/v1/me/permissions", headers=old)
            async with sm() as s, s.begin():
                await s.execute(
                    update(UserAccount)
                    .where(UserAccount.id == user.id)
                    .values(token_version=UserAccount.token_version + 1)
                )
            after = await c.get("/api/v1/me/permissions", headers=old)
        return before, after

    before, after = run_db(body)
    assert before.status_code == 200
    assert after.status_code == 401


def test_token_het_han_sau_8_gio(run_db, fake_clock) -> None:
    async def body(sm):
        user = await make_user(sm, "sv@st.ueh.edu.vn")
        headers = bearer(user)
        async with client_for(sm) as c:
            fake_clock.advance(timedelta(hours=7, minutes=59))
            ok = await c.get("/api/v1/me/permissions", headers=headers)
            fake_clock.advance(timedelta(minutes=2))
            late = await c.get("/api/v1/me/permissions", headers=headers)
        return ok, late

    ok, late = run_db(body)
    assert ok.status_code == 200
    assert set(ok.json()) == {"user_id", "role", "permissions"}
    assert late.status_code == 401


def test_me_permissions_tra_tap_quyen_theo_vai_tro(run_db) -> None:
    async def body(sm):
        users = [
            await make_user(sm, "sv@st.ueh.edu.vn"),
            await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR),
            await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN),
        ]
        async with client_for(sm) as c:
            return [await c.get("/api/v1/me/permissions", headers=bearer(u)) for u in users]

    renter, op, admin = (r.json() for r in run_db(body))
    assert renter["role"] == "renter" and "rent" in renter["permissions"]
    assert "fleet.view" not in renter["permissions"]
    assert op["role"] == "operator" and "fleet.view" in op["permissions"]
    assert "tariff.manage" not in op["permissions"]
    assert set(op["permissions"]) < set(admin["permissions"])


def test_mat_khau_luu_bang_bcrypt_va_sai_mien_bi_422(run_db) -> None:
    class In(BaseModel):
        password: security.Password

    app = create_app()
    router = APIRouter(prefix="/api/v1/auth/_thu", tags=["test"])

    @router.post("/pw", response_model=Ok)
    async def pw(body: In) -> Ok:
        return Ok(ok=True)

    app.include_router(router)

    async def body(sm):
        await make_user(sm, "sv@st.ueh.edu.vn")
        async with client_for(sm, app) as c:
            return [
                await c.post("/api/v1/auth/_thu/pw", json={"password": p})
                for p in ("ngan-7c", "đ" * 36, "đ" * 37, "x" * 73, "x" * 72)
            ]

    short, ok_vi, long_vi, long_ascii, ok_ascii = run_db(body)
    assert short.status_code == 422
    assert short.json()["error"]["details"]["fields"][0]["type"] == "password_too_short"
    # "đ" là 2 byte UTF-8: 36 chữ = 72 byte được, 37 chữ = 74 byte bị chặn.
    assert ok_vi.status_code == 200
    assert long_vi.status_code == 422
    assert long_vi.json()["error"]["details"]["fields"][0]["type"] == "password_too_long"
    assert long_ascii.status_code == 422
    assert ok_ascii.status_code == 200


def _cli_db(monkeypatch, url) -> None:
    def sessionmaker():
        engine = create_async_engine(url.render_as_string(hide_password=False), poolclass=NullPool)
        return async_sessionmaker(engine, expire_on_commit=False)

    async def no_dispose() -> None:
        return None

    monkeypatch.setattr(db, "get_sessionmaker", sessionmaker)
    monkeypatch.setattr(db, "dispose_engine", no_dispose)


def test_cli_create_admin_luu_ban_bam_khong_luu_ban_goc(migrated_db, monkeypatch, capsys) -> None:
    _cli_db(monkeypatch, migrated_db)
    assert cli.main(["create-admin", "--email", " QT@UEH.edu.vn ", "--password", PASSWORD]) == 0
    assert cli.main(["create-admin", "--email", "qt@ueh.edu.vn", "--password", PASSWORD]) == 1
    assert cli.main(["create-admin", "--email", "a@ueh.edu.vn", "--password", "ngan"]) == 2
    long_pw = "đ" * 37
    assert cli.main(["create-admin", "--email", "b@ueh.edu.vn", "--password", long_pw]) == 2
    assert (
        cli.main(
            [
                "create-admin",
                "--email",
                "vh@ueh.edu.vn",
                "--password",
                PASSWORD,
                "--role",
                "operator",
            ]
        )
        == 0
    )
    rows = asyncio.run(
        fetch(
            migrated_db,
            "SELECT email || '|' || role || '|' || status || '|' || password_hash "
            "FROM user_account ORDER BY email",
        )
    )
    assert len(rows) == 2
    qt = rows[0].split("|")
    assert qt[:3] == ["qt@ueh.edu.vn", "admin", "active"]
    assert qt[3].startswith("$2b$") and PASSWORD not in qt[3]
    assert rows[1].split("|")[1] == "operator"


def test_seed_accounts_chay_lai_khong_tao_trung(migrated_db, monkeypatch, capsys) -> None:
    _cli_db(monkeypatch, migrated_db)
    assert cli.main(["seed-accounts"]) == 0
    assert "đã thêm 4" in capsys.readouterr().out
    assert cli.main(["seed-accounts"]) == 0
    assert "đã thêm 0" in capsys.readouterr().out
    roles = asyncio.run(fetch(migrated_db, "SELECT role FROM user_account ORDER BY role"))
    assert roles == ["admin", "operator", "renter", "renter"]
