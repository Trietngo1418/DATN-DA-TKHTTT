"""Story 8.4 + 8.6 (FR-21, FR-34, FR-54, FR-20, NFR-10; AD-12, AD-17, AD-21): khiếu nại Cước,
quyết định hoàn tiền và danh sách "Khiếu nại và báo hỏng" của Người thuê."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import func, select, update

from app.core import events
from app.core.audit import AuditLog
from app.core.enums import UserRole, WalletTxnKind
from app.modules.accounts.models import UserAccount
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.support.models import Notification
from app.modules.trips.models import Trip
from app.modules.wallet import service as wallet
from app.seed.catalog import seed_all

KEY = "k" * 64
ME = "/api/v1/me/complaints"
STAFF = "/api/v1/staff/complaints"


async def _ended_trip(sm, renter, *, fare: int, debt: int = 0) -> Trip:
    """Chuyến đã đóng, đã trừ Cước (bỏ qua luồng lệnh xe; luồng đó có test riêng)."""
    async with sm() as s, s.begin():
        v = (await s.execute(select(Vehicle).order_by(Vehicle.code).limit(1))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        now = datetime.now(UTC)
        trip = Trip(
            renter_id=renter.id,
            vehicle_id=v.id,
            tariff_id=tariff.id,
            started_at=now - timedelta(minutes=12),
            ended_at=now - timedelta(minutes=2),
            actual_m=1500,
            billed_m=1500,
            billed_minutes=10,
            fare=fare,
        )
        s.add(trip)
        await s.flush()
        await wallet.apply_txn(
            s, renter.id, WalletTxnKind.TRIP_CHARGE, fare, f"trip:{trip.id}", trip_id=trip.id
        )
        return trip


@pytest.mark.req("FR-21")
def test_gui_khieu_nai_chuyen_cua_minh_mot_lan_cho_nguoi_khac_403(run_db) -> None:
    seen: list[events.Event] = []
    off = events.subscribe("wallet.*", seen.append)

    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        other = await make_user(sm, "ban@st.ueh.edu.vn")
        trip = await _ended_trip(sm, u, fare=13_800)
        body = {"trip_id": str(trip.id), "content": "GPS lệch, tôi đi ngắn hơn.", "amount": 1_600}
        async with client_for(sm) as c:
            ok = await c.post(ME, json=body, headers=bearer(u))
            again = await c.post(ME, json=body, headers=bearer(u))
            theirs = await c.post(ME, json=body, headers=bearer(other))
            too_much = await c.post(ME, json={**body, "amount": 20_000}, headers=bearer(u))
        return ok, again, theirs, too_much

    try:
        ok, again, theirs, too_much = run_db(body)
    finally:
        off()
    assert ok.status_code == 201 and ok.json()["status"] == "pending"
    # Schema của Người thuê không có trường AI hay ghi chú nội bộ (AD-21).
    assert not {"ai_category", "ai_summary", "internal_note", "decided_by"} & set(ok.json())
    assert (again.status_code, again.json()["error"]["code"]) == (409, "COMPLAINT_PENDING")
    assert theirs.status_code == 403
    assert too_much.status_code in (409, 422)
    assert [e.name for e in seen] == ["wallet.complaint_submitted"]


@pytest.mark.req("FR-34")
@pytest.mark.req("NFR-10")
@pytest.mark.req("FR-54")
def test_chap_nhan_hoan_mot_phan_cong_vi_tra_no_truoc_va_thong_bao(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        admin = await make_user(sm, "qt@ueh.edu.vn", role=UserRole.ADMIN)
        op = await make_user(sm, "vh@ueh.edu.vn", role=UserRole.OPERATOR)
        async with sm() as s, s.begin():
            await s.execute(
                update(UserAccount).where(UserAccount.id == u.id).values(full_name=" Lan Anh ")
            )
        # Số dư 0 trước Chuyến: Cước 13.800đ thành Nợ cước toàn bộ.
        trip = await _ended_trip(sm, u, fare=13_800)
        async with client_for(sm) as c:
            made = await c.post(
                ME,
                json={
                    "trip_id": str(trip.id),
                    "content": "Bị tính dư thời gian chờ.",
                    "amount": 1_600,
                },
                headers=bearer(u),
            )
            cid = made.json()["id"]
            by_op = await c.post(
                f"{STAFF}/{cid}/decision",
                json={"accept": True, "refund_amount": 1_600},
                headers=bearer(op),
            )
            listed = await c.get(STAFF, params={"status": "pending"}, headers=bearer(admin))
            detail = await c.get(f"{STAFF}/{cid}", headers=bearer(admin))
            over = await c.post(
                f"{STAFF}/{cid}/decision",
                json={"accept": True, "refund_amount": 20_000},
                headers=bearer(admin),
            )
            done = await c.post(
                f"{STAFF}/{cid}/decision",
                json={"accept": True, "refund_amount": 1_600},
                headers=bearer(admin),
            )
            twice = await c.post(
                f"{STAFF}/{cid}/decision", json={"accept": False}, headers=bearer(admin)
            )
            my_cases = await c.get("/api/v1/me/cases", headers=bearer(u))
            one = await c.get(f"/api/v1/me/cases/complaint/{cid}", headers=bearer(u))
            other = await make_user(sm, "ban@st.ueh.edu.vn")
            foreign = await c.get(f"/api/v1/me/cases/complaint/{cid}", headers=bearer(other))
        async with sm() as s:
            bal = await wallet.balance_of(s, u.id)
            notes = list(
                (
                    await s.execute(
                        select(Notification.kind).where(Notification.recipient_id == u.id)
                    )
                ).scalars()
            )
            audits = await s.scalar(
                select(func.count())
                .select_from(AuditLog)
                .where(AuditLog.action == "complaint.decide")
            )
        return by_op, listed, detail, over, done, twice, my_cases, one, foreign, bal, notes, audits

    by_op, listed, detail, over, done, twice, my_cases, one, foreign, bal, notes, audits = run_db(
        body
    )
    assert by_op.status_code == 403
    assert len(listed.json()) == 1 and listed.json()[0]["ai_category"] == "unclassified"
    # Màn quản trị hiện họ tên người thuê thay cho phần trước @ của email.
    assert listed.json()[0]["renter_name"] == "Lan Anh"
    assert detail.json()["fare"] is not None
    assert (over.status_code, over.json()["error"]["code"]) == (422, "REFUND_EXCEEDS_FARE")
    assert done.status_code == 200 and done.json()["status"] == "accepted"
    assert twice.status_code == 409
    # Hoàn 1.600đ trả Nợ cước trước: số dư vẫn 0, nợ còn 12.200đ.
    assert (bal.balance, bal.debt) == (0, 12_200)
    assert notes.count("complaint_result") == 1
    assert audits == 1
    [case] = my_cases.json()
    assert case["kind"] == "complaint" and case["status"] == "accepted"
    assert case["result"]["refund_amount"] == 1_600
    assert not {"ai_category", "internal_note"} & set(case)
    assert one.status_code == 200 and foreign.status_code == 403


@pytest.mark.req("FR-34")
def test_tu_choi_giu_so_du_van_bao_ket_qua(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        admin = await make_user(sm, "qt@ueh.edu.vn", role=UserRole.ADMIN)
        async with sm() as s, s.begin():
            await wallet.apply_txn(s, u.id, WalletTxnKind.TOPUP, 50_000, f"vnp:{uuid.uuid4()}")
        trip = await _ended_trip(sm, u, fare=9_000)
        async with client_for(sm) as c:
            made = await c.post(
                ME,
                json={
                    "trip_id": str(trip.id),
                    "content": "Xe hỏng giữa đường, xin hoàn.",
                    "amount": 9_000,
                },
                headers=bearer(u),
            )
            no = await c.post(
                f"{STAFF}/{made.json()['id']}/decision",
                json={"accept": False, "internal_note": "Lộ trình bình thường"},
                headers=bearer(admin),
            )
            # Bị từ chối thì gửi khiếu nại mới được.
            again = await c.post(
                ME,
                json={
                    "trip_id": str(trip.id),
                    "content": "Xin xem lại, có ảnh mới.",
                    "amount": 4_000,
                },
                headers=bearer(u),
            )
        async with sm() as s:
            bal = await wallet.balance_of(s, u.id)
            n = await s.scalar(
                select(func.count())
                .select_from(Notification)
                .where(Notification.kind == "complaint_result")
            )
        return no, again, bal, n

    no, again, bal, n = run_db(body)
    assert no.status_code == 200 and no.json()["status"] == "rejected"
    assert bal.balance == 41_000 and n == 1
    assert again.status_code == 201
