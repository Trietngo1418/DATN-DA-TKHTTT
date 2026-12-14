"""Story 4.2 (NFR-04, FR-17, AD-12): sổ cái Ví idempotent và Nợ cước."""

import asyncio
import uuid

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select

from app.core.audit import AuditLog
from app.core.enums import UserRole, WalletTxnKind
from app.core.errors import AppError
from app.modules.wallet import service as wallet
from app.modules.wallet.models import WalletTxn

pytestmark = pytest.mark.req("NFR-04")

CHARGE, TOPUP = WalletTxnKind.TRIP_CHARGE, WalletTxnKind.TOPUP


async def _apply(sm, user_id, kind, amount, key, **kw):
    async with sm() as s, s.begin():
        return await wallet.apply_txn(s, user_id, kind, amount, key, **kw)


async def _count(sm) -> int:
    async with sm() as s:
        return (await s.execute(select(func.count()).select_from(WalletTxn))).scalar_one()


def test_cung_khoa_hai_lan_chi_mot_dong_lan_hai_tra_giao_dich_cu(run_db) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        a = await _apply(sm, u.id, TOPUP, 10_000, "vnp:T1")
        b = await _apply(sm, u.id, TOPUP, 10_000, "vnp:T1")
        async with sm() as s:
            bal = await wallet.balance_of(s, u.id)
        return a, b, await _count(sm), bal

    a, b, n, bal = run_db(body)
    assert a.id == b.id and n == 1
    assert (bal.balance, bal.debt) == (10_000, 0)


def test_goi_dong_thoi_cung_khoa_van_mot_dong(run_db) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        txns = await asyncio.gather(*(_apply(sm, u.id, TOPUP, 5_000, "vnp:T2") for _ in range(5)))
        return {t.id for t in txns}, await _count(sm)

    ids, n = run_db(body)
    assert len(ids) == 1 and n == 1


def test_tru_cuoc_vuot_so_du_thi_so_du_ve_0_phan_thieu_thanh_no(run_db) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _apply(sm, u.id, TOPUP, 2_000, "vnp:T3")
        trip = uuid.uuid4()
        t = await _apply(sm, u.id, CHARGE, 3_500, f"trip:{trip}")
        return t

    t = run_db(body)
    assert (t.amount, t.balance_delta, t.debt_delta) == (3_500, -2_000, 1_500)
    assert (t.balance_after, t.debt_after) == (0, 1_500)


def test_cong_tien_tra_no_truoc(run_db) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        await _apply(sm, u.id, CHARGE, 1_500, f"trip:{uuid.uuid4()}")
        return await _apply(sm, u.id, TOPUP, 10_000, "vnp:T4")

    t = run_db(body)
    assert (t.balance_delta, t.debt_delta, t.balance_after, t.debt_after) == (
        8_500,
        -1_500,
        8_500,
        0,
    )


def test_so_tien_khong_duong_va_khoa_dung_lai_cho_loai_khac_bi_tu_choi(run_db) -> None:
    async def body(sm):
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        errs = []
        for kind, amount, key in (
            (TOPUP, 0, "vnp:T5"),
            (TOPUP, 1_000, "vnp:T6"),
            (CHARGE, 1_000, "vnp:T6"),
        ):
            try:
                await _apply(sm, u.id, kind, amount, key)
            except AppError as e:
                errs.append(e.code)
        return errs

    assert run_db(body) == ["WALLET_AMOUNT_INVALID", "WALLET_KEY_CONFLICT"]


@pytest.mark.req("FR-17")
def test_api_vi_cua_toi_moi_nhat_truoc_phan_trang_50(run_db) -> None:
    async def body(sm):
        me = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "sv2@st.ueh.edu.vn")
        ops = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        for i in range(55):
            await _apply(sm, me.id, TOPUP, 1_000, f"vnp:me{i}")
        await _apply(sm, other.id, TOPUP, 99_000, "vnp:other")
        async with client_for(sm) as c:
            w = await c.get("/api/v1/me/wallet", headers=bearer(me))
            p1 = await c.get("/api/v1/me/wallet/transactions", headers=bearer(me))
            p2 = await c.get(
                "/api/v1/me/wallet/transactions", params={"page": 2}, headers=bearer(me)
            )
            big = await c.get(
                "/api/v1/me/wallet/transactions", params={"page_size": 100}, headers=bearer(me)
            )
            staff = await c.get("/api/v1/me/wallet", headers=bearer(ops))
        return w, p1, p2, big, staff

    w, p1, p2, big, staff = run_db(body)
    assert w.json() == {"balance": 55_000, "debt": 0}
    items = p1.json()["items"]
    assert (p1.json()["total"], len(items), len(p2.json()["items"])) == (55, 50, 5)
    assert items[0]["balance_after"] == 55_000 and items[-1]["balance_after"] == 6_000
    assert big.status_code == 422
    assert staff.status_code == 403


def test_cli_wallet_credit_qua_apply_txn_va_ghi_nhat_ky(run_db, migrated_db, monkeypatch) -> None:
    from app import cli
    from app.core.config import get_settings
    from app.core.db import get_engine, get_sessionmaker

    monkeypatch.setenv("DATABASE_URL", migrated_db.render_as_string(hide_password=False))
    get_settings.cache_clear()
    get_engine.cache_clear()
    get_sessionmaker.cache_clear()
    try:
        run_db(lambda sm: make_user(sm, "sv@st.ueh.edu.vn"))
        assert cli.main(["wallet-credit", "sv@st.ueh.edu.vn", "20000", "nạp thử demo"]) == 0
        assert cli.main(["wallet-credit", "khong-co@st.ueh.edu.vn", "1000", "x"]) == 1

        async def check(sm):
            async with sm() as s:
                txn = (await s.execute(select(WalletTxn))).scalar_one()
                log = (await s.execute(select(AuditLog))).scalar_one()
                return txn, log

        txn, log = run_db(check)
    finally:
        get_settings.cache_clear()
    assert txn.kind == "manual_topup" and txn.idempotency_key.startswith("manual:")
    assert txn.reason == "nạp thử demo" and txn.balance_after == 20_000
    assert log.action == "wallet.manual_topup" and log.new_value["balance"] == 20_000


def test_cli_wallet_credit_chay_duoc_trong_tien_trinh_rieng(run_db, migrated_db) -> None:
    """Tiến trình mới chỉ có các import của lệnh CLI: phải nạp đủ model, không thì khóa ngoại
    `wallet_txn.trip_id` → `trip` làm lệnh hỏng (lỗi thấy khi chạy `docker compose exec`)."""
    import os
    import subprocess
    import sys
    from pathlib import Path

    run_db(lambda sm: make_user(sm, "sv2@st.ueh.edu.vn"))
    env = dict(os.environ, DATABASE_URL=migrated_db.render_as_string(hide_password=False))
    env["PYTHONIOENCODING"] = "utf-8"
    done = subprocess.run(
        [sys.executable, "-m", "app.cli", "wallet-credit", "sv2@st.ueh.edu.vn", "5000", "thử"],
        cwd=Path(__file__).resolve().parents[1],
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    assert done.returncode == 0, done.stderr[-500:]
    assert "số dư 5000đ" in done.stdout
