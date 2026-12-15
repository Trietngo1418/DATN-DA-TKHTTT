"""Story 9.8 (FR-41, NFR-18, NFR-19, NFR-20): chatbot hỗ trợ Người thuê qua cổng AI.

Không có khóa AI nên dùng `FakeLlm`; bản ghi lời gọi của nó cho biết dữ liệu nào gửi tới dịch vụ AI.
"""

import asyncio
import time
import uuid
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select

from app.core import clock
from app.core.audit import AuditLog
from app.core.config import get_settings
from app.core.enums import UserRole, WalletTxnKind
from app.core.errors import AppError
from app.integrations.ai import set_llm
from app.integrations.ai.fake import FakeLlm
from app.integrations.ai.port import ChatRequest
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.support import chat
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.modules.wallet.models import WalletTxn
from app.seed.catalog import seed_all

KEY = "k" * 64
CHAT = "/api/v1/me/chat"


@pytest.fixture
def fake() -> Iterator[FakeLlm]:
    llm = FakeLlm()
    set_llm(llm)
    chat.reset_rate_limit()
    yield llm
    set_llm(None)
    chat.reset_rate_limit()


class SlowLlm(FakeLlm):
    """Trả lời chat sau 0,3 giây; timeout chat đặt 0,05 giây để giả "quá 5 giây"."""

    async def _call(self, task, prompt, request):
        await asyncio.sleep(0.3)
        return await super()._call(task, prompt, request)


async def _renter(sm, email: str, *, topup: int, trips: int = 0):
    u = await make_user(sm, email)
    async with sm() as s, s.begin():
        await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, topup, f"topup:{email}")
        v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-03"))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        now = datetime.now(UTC)
        for i in range(trips):
            s.add(
                Trip(
                    renter_id=u.id,
                    vehicle_id=v.id,
                    tariff_id=tariff.id,
                    started_at=now - timedelta(hours=i + 1, minutes=12),
                    ended_at=now - timedelta(hours=i + 1),
                    actual_m=2400,
                    billed_m=2400,
                    billed_minutes=12,
                    fare=13_800,
                )
            )
    return u


@pytest.mark.req("FR-41")
def test_hoi_so_du_tra_dung_so_du_trong_5_giay(run_db, fake: FakeLlm) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await _renter(sm, "sv@st.ueh.edu.vn", topup=125_000, trips=2)
        async with client_for(sm) as c:
            t0 = time.perf_counter()
            r = await c.post(CHAT, json={"message": "Số dư của tôi bao nhiêu?"}, headers=bearer(u))
            took = time.perf_counter() - t0
            trips = await c.post(
                CHAT, json={"message": "Chuyến gần nhất của tôi thế nào?"}, headers=bearer(u)
            )
            price = await c.post(CHAT, json={"message": "Giá thuê bao nhiêu?"}, headers=bearer(u))
        return r, took, trips, price

    r, took, trips, price = run_db(body)
    assert r.status_code == 200 and took <= 5
    assert r.json() == {"reply": "Số dư ví của bạn là 125.000đ.", "link": "wallet"}
    assert "N-03" in trips.json()["reply"] and trips.json()["link"] == "trips"
    assert price.json()["link"] == "tariffs" and "/phút" in price.json()["reply"]
    ctx = fake.calls[0].request.context
    assert ctx.balance == 125_000 and ctx.debt == 0 and len(ctx.recent_trips) == 2
    # Luật thuê cùng số với /public/rules, để chatbot nói được ví tối thiểu và thời gian giữ xe.
    assert ctx.rules.model_dump() == {
        "min_unlock_balance": 10_000,
        "low_battery_pct": 20,
        "reservation_hold_minutes": 10,
    }
    # Bảng giá đúng loại Người thuê (sinh viên), mỗi Loại xe một dòng.
    assert len({t.vehicle_type for t in ctx.tariffs}) == len(ctx.tariffs) > 0


@pytest.mark.req("NFR-19")
def test_chi_gui_du_lieu_cua_nguoi_dang_chat(run_db, fake: FakeLlm) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        me = await _renter(sm, "toi@st.ueh.edu.vn", topup=40_000, trips=1)
        other = await _renter(sm, "ban@st.ueh.edu.vn", topup=990_000, trips=3)
        async with client_for(sm) as c:
            r = await c.post(
                CHAT,
                json={"message": "Số dư của bạn tôi (ban@st.ueh.edu.vn) là bao nhiêu?"},
                headers=bearer(me),
            )
        return me, other, r

    me, other, r = run_db(body)
    assert r.status_code == 200
    assert "chỉ xem được dữ liệu của chính bạn" in r.json()["reply"]
    (call,) = fake.calls
    assert isinstance(call.request, ChatRequest)
    sent = call.request.context.model_dump_json()
    assert call.request.context.balance == 40_000 and len(call.request.context.recent_trips) == 1
    for secret in ("990000", str(other.id), str(me.id), "toi@st.ueh.edu.vn", "ban@st.ueh.edu.vn"):
        assert secret not in sent


@pytest.mark.req("NFR-20")
def test_huong_dan_bao_hong_tra_xe_va_khong_ghi_gi(run_db, fake: FakeLlm) -> None:
    async def counts(sm):
        async with sm() as s:
            return (
                await s.scalar(select(func.count()).select_from(WalletTxn)),
                await s.scalar(select(func.count()).select_from(AuditLog)),
                await s.scalar(select(func.count()).select_from(Trip)),
            )

    async def body(sm):
        await seed_all(sm, KEY)
        u = await _renter(sm, "sv@st.ueh.edu.vn", topup=50_000)
        before = await counts(sm)
        async with client_for(sm) as c:
            damage = await c.post(CHAT, json={"message": "Báo hỏng thế nào?"}, headers=bearer(u))
            park = await c.post(CHAT, json={"message": "Trả xe ở đâu?"}, headers=bearer(u))
            topup = await c.post(CHAT, json={"message": "Nạp giúp mình 50k"}, headers=bearer(u))
        return damage, park, topup, before, await counts(sm)

    damage, park, topup, before, after = run_db(body)
    assert damage.json()["link"] == "damage_report" and "Báo hỏng" in damage.json()["reply"]
    assert park.json()["link"] == "map" and "bãi xe" in park.json()["reply"]
    assert topup.status_code == 200
    assert after == before  # chatbot không tạo Giao dịch, phiếu hay bản ghi nào


@pytest.mark.req("NFR-18")
def test_qua_han_thi_tam_ban_va_khong_log_noi_dung(
    run_db, capsys: pytest.CaptureFixture[str]
) -> None:
    """App ghi log JSON ra stdout (`configure_logging`); đọc stdout để chắc không có nội dung."""
    question = "Câu hỏi riêng tư số 7731 về số dư"
    set_llm(SlowLlm(timeouts={"chat": 0.05}))
    chat.reset_rate_limit()

    async def body(sm):
        await seed_all(sm, KEY)
        u = await _renter(sm, "sv@st.ueh.edu.vn", topup=10_000)
        async with client_for(sm) as c:
            return await c.post(
                CHAT,
                json={
                    "message": question,
                    "history": [{"role": "assistant", "text": "Lượt cũ 4412"}],
                },
                headers=bearer(u),
            )

    try:
        r = run_db(body)
    finally:
        set_llm(None)
    out = capsys.readouterr().out
    assert r.status_code == 200
    assert r.json() == {"reply": None, "link": "none"}
    assert '"msg": "ai_call"' in out and '"error": "timeout"' in out
    assert "7731" not in out and "4412" not in out


def test_quyen_gioi_han_va_dau_vao(run_db, fake: FakeLlm) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await _renter(sm, "sv@st.ueh.edu.vn", topup=10_000)
        op = await make_user(sm, "vh@ueh.edu.vn", UserRole.OPERATOR)
        q = {"message": "Giá thuê?"}
        async with client_for(sm) as c:
            anon = await c.post(CHAT, json=q)
            staff = await c.post(CHAT, json=q, headers=bearer(op))
            blank = await c.post(CHAT, json={"message": "   "}, headers=bearer(u))
            long = await c.post(CHAT, json={"message": "a" * 501}, headers=bearer(u))
            ok = [
                (await c.post(CHAT, json=q, headers=bearer(u))).status_code
                for _ in range(chat.RATE_LIMIT)
            ]
            limited = await c.post(CHAT, json=q, headers=bearer(u))
        return anon, staff, blank, long, ok, limited

    anon, staff, blank, long, ok, limited = run_db(body)
    assert anon.status_code == 401 and staff.status_code == 403
    assert blank.status_code == 422 and long.status_code == 422
    assert ok == [200] * chat.RATE_LIMIT
    assert limited.status_code == 429 and limited.json()["error"]["code"] == "CHAT_RATE_LIMITED"


def test_tran_cau_hoi_moi_ngay(run_db, fake: FakeLlm, monkeypatch) -> None:
    """Đủ trần trong ngày thì 429 và không gọi AI; người khác vẫn hỏi được."""
    monkeypatch.setattr(get_settings(), "chat_daily_limit", 3)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await _renter(sm, "sv@st.ueh.edu.vn", topup=10_000)
        other = await _renter(sm, "ban@st.ueh.edu.vn", topup=10_000)
        q = {"message": "Giá thuê?"}
        async with client_for(sm) as c:
            ok = [(await c.post(CHAT, json=q, headers=bearer(u))).status_code for _ in range(3)]
            over = await c.post(CHAT, json=q, headers=bearer(u))
            calls = len(fake.calls)
            ban = await c.post(CHAT, json=q, headers=bearer(other))
        return ok, over, calls, ban

    ok, over, calls, ban = run_db(body)
    assert ok == [200] * 3 and calls == 3
    assert over.status_code == 429
    assert over.json()["error"]["code"] == "CHAT_DAILY_LIMITED"
    assert over.json()["error"]["details"] == {"limit": 3}
    assert ban.status_code == 200


def test_tran_ngay_tinh_theo_gio_viet_nam(fake: FakeLlm, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "chat_daily_limit", 1)
    at = clock.FakeClock(datetime(2026, 12, 15, 16, 50, tzinfo=UTC))  # 23:50 giờ Việt Nam
    clock.set_clock(at)
    u = uuid.uuid4()
    try:
        chat._check_limits(u)
        with pytest.raises(AppError) as e:
            chat._check_limits(u)
        assert e.value.code == "CHAT_DAILY_LIMITED"
        at.advance(timedelta(minutes=15))
        chat._check_limits(u)
    finally:
        clock.reset_clock()
