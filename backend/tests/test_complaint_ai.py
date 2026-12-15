"""Story 9.9 (FR-50, NFR-20; AD-20, AD-21): AI phân loại và tóm tắt khiếu nại chạy nền.

Không có khóa AI nên dùng `FakeLlm`; bản ghi lời gọi của nó cho biết dữ liệu nào gửi tới AI.
"""

import time
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from authutil import bearer, client_for, make_user
from sqlalchemy import select

from app.core.enums import UserRole, WalletTxnKind
from app.integrations.ai import set_llm
from app.integrations.ai.fake import FakeLlm
from app.integrations.ai.port import AiFailure, ComplaintRequest
from app.modules.catalog.models import Tariff
from app.modules.fleet.models import Vehicle
from app.modules.maintenance.models import DamageReport
from app.modules.trips.models import Trip
from app.modules.wallet import complaint_ai
from app.modules.wallet import service as wallet
from app.modules.wallet.models import Complaint
from app.seed.catalog import seed_all

KEY = "k" * 64
ME = "/api/v1/me/complaints"
STAFF = "/api/v1/staff/complaints"
CONTENT = "xe hỏng phanh giữa đường nên phải dắt về"


class BrokenLlm(FakeLlm):
    async def _call(self, task, prompt, request):
        raise AiFailure("api_error", "giả lỗi")


@pytest.fixture
def fake() -> Iterator[FakeLlm]:
    llm = FakeLlm()
    set_llm(llm)
    yield llm
    set_llm(None)


async def _trip(sm, renter, *, minutes: int, meters: int, fare: int, damage: str | None) -> Trip:
    async with sm() as s, s.begin():
        v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-02"))).scalar_one()
        tariff = (await s.execute(select(Tariff).limit(1))).scalar_one()
        now = datetime.now(UTC)
        trip = Trip(
            renter_id=renter.id,
            vehicle_id=v.id,
            tariff_id=tariff.id,
            started_at=now - timedelta(minutes=minutes + 5),
            ended_at=now - timedelta(minutes=5),
            actual_m=meters,
            billed_m=meters,
            billed_minutes=minutes,
            fare=fare,
        )
        s.add(trip)
        await s.flush()
        await wallet.apply_txn(s, renter.id, WalletTxnKind.TOPUP, 100_000, f"topup:{trip.id}")
        await wallet.apply_txn(
            s, renter.id, WalletTxnKind.TRIP_CHARGE, fare, f"trip:{trip.id}", trip_id=trip.id
        )
        if damage:
            s.add(
                DamageReport(
                    vehicle_id=v.id,
                    trip_id=trip.id,
                    reporter_id=renter.id,
                    description=damage,
                    category="brake",
                    status="new",
                    created_at=now - timedelta(minutes=9),
                    updated_at=now - timedelta(minutes=9),
                )
            )
        return trip


@pytest.mark.req("FR-50")
def test_phan_loai_va_tom_tat_dung_chuyen(run_db, fake: FakeLlm) -> None:
    async def body(sm):
        stop = complaint_ai.install(lambda: sm)
        try:
            await seed_all(sm, KEY)
            u = await make_user(sm, "sv@st.ueh.edu.vn")
            admin = await make_user(sm, "qt@ueh.edu.vn", UserRole.ADMIN)
            # Chuyến khác của cùng Người thuê: không được gửi tới AI.
            await _trip(sm, u, minutes=40, meters=9100, fare=61_000, damage="Chuyến khác hỏng còi")
            trip = await _trip(
                sm, u, minutes=14, meters=2400, fare=15_200, damage="Phanh sau bị kẹt"
            )
            async with client_for(sm) as c:
                t0 = time.perf_counter()
                sent = await c.post(
                    ME,
                    json={"trip_id": str(trip.id), "content": CONTENT, "amount": 15_200},
                    headers=bearer(u),
                )
                await complaint_ai.drain()
                took = time.perf_counter() - t0
                filtered = await c.get(
                    STAFF, params={"category": "broken_mid_trip"}, headers=bearer(admin)
                )
                mine = await c.get(ME, headers=bearer(u))
                cid = sent.json()["id"]
                changed = await c.patch(
                    f"{STAFF}/{cid}", json={"category": "other"}, headers=bearer(admin)
                )
            return sent, took, filtered, mine, changed
        finally:
            stop()

    sent, took, filtered, mine, changed = run_db(body)
    assert sent.status_code == 201 and took <= 10
    (row,) = filtered.json()
    assert row["ai_category"] == "broken_mid_trip" and row["category"] == "broken_mid_trip"
    summary = row["ai_summary"]
    assert "Phanh sau bị kẹt" in summary and "14 phút" in summary and "15.200đ" in summary
    assert "còi" not in summary and "61.000" not in summary
    # Người thuê không bao giờ thấy trường AI (AD-21).
    assert all(not any(k.startswith("ai_") for k in item) for item in mine.json())
    # Quản trị viên đổi loại: loại mới được lưu, ai_category giữ nguyên.
    assert changed.json()["category"] == "other" and changed.json()["ai_category"] == (
        "broken_mid_trip"
    )
    (call,) = fake.calls
    assert isinstance(call.request, ComplaintRequest)
    facts = call.request.trip
    assert call.request.content == CONTENT
    assert (facts.minutes, facts.distance_m, facts.fare) == (14, 2400, 15_200)
    assert [d.description for d in facts.damage_reports] == ["Phanh sau bị kẹt"]
    assert "sv@st.ueh.edu.vn" not in facts.model_dump_json()


@pytest.mark.req("NFR-20")
def test_ai_loi_giu_chua_phan_loai_va_khong_de_loai_cua_nguoi(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        t1 = await _trip(sm, u, minutes=10, meters=1500, fare=12_000, damage=None)
        t2 = await _trip(sm, u, minutes=12, meters=1800, fare=13_000, damage=None)
        async with sm() as s, s.begin():
            broken = Complaint(
                trip_id=t1.id,
                renter_id=u.id,
                content="GPS tính dư quãng đường",
                requested_amount=2_000,
                ai_category="unclassified",
                category="unclassified",
                status="pending",
                created_at=datetime.now(UTC),
            )
            # Quản trị viên đã chọn loại trước khi AI xong.
            chosen = Complaint(
                trip_id=t2.id,
                renter_id=u.id,
                content="GPS tính dư quãng đường",
                requested_amount=2_000,
                ai_category="unclassified",
                category="wrong_time",
                status="pending",
                created_at=datetime.now(UTC),
            )
            s.add_all([broken, chosen])
        failed = await complaint_ai.triage(sm, broken.id, BrokenLlm())
        ok = await complaint_ai.triage(sm, chosen.id, FakeLlm())
        again = await complaint_ai.triage(sm, chosen.id, FakeLlm())  # đã có kết quả: bỏ qua
        async with sm() as s:
            rows = {
                c.id: (c.ai_category, c.ai_summary, c.category)
                for c in (await s.execute(select(Complaint))).scalars()
            }
        return failed, ok, again, rows[broken.id], rows[chosen.id]

    failed, ok, again, broken, chosen = run_db(body)
    assert failed is not None and failed.meta.error == "api_error"
    assert broken == ("unclassified", None, "unclassified")
    assert ok is not None and again is None
    assert chosen[0] == "gps_route" and chosen[1] and chosen[2] == "wrong_time"


class RecategorizingLlm(FakeLlm):
    """Quản trị viên đổi loại (hoặc quyết định) đúng lúc AI đang chấm."""

    def __init__(self, during) -> None:
        super().__init__()
        self.during = during

    async def _call(self, task, prompt, request):
        await self.during()
        return await super()._call(task, prompt, request)


def test_nguoi_doi_loai_luc_ai_dang_cham_va_bao_hong_ngoai_chuyen(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        t1 = await _trip(sm, u, minutes=10, meters=1500, fare=12_000, damage="a" * 1000)
        t2 = await _trip(sm, u, minutes=12, meters=1800, fare=13_000, damage=None)
        async with sm() as s, s.begin():
            # Báo hỏng gắn Chuyến 2 nhưng gửi sau khi đã trả xe: không gửi tới AI.
            v = (await s.execute(select(Vehicle).where(Vehicle.code == "N-02"))).scalar_one()
            s.add(
                DamageReport(
                    vehicle_id=v.id,
                    trip_id=t2.id,
                    reporter_id=u.id,
                    description="Phanh hỏng, báo sau khi trả xe",
                    category="brake",
                    status="new",
                    created_at=datetime.now(UTC),
                    updated_at=datetime.now(UTC),
                )
            )
            ids = []
            for t in (t1, t2):
                c = Complaint(
                    trip_id=t.id,
                    renter_id=u.id,
                    content="xe hỏng giữa đường",
                    requested_amount=1_000,
                    ai_category="unclassified",
                    category="unclassified",
                    status="pending",
                    created_at=datetime.now(UTC),
                )
                s.add(c)
                await s.flush()
                ids.append(c.id)

        async def admin_picks() -> None:
            async with sm() as s, s.begin():
                c = await s.get(Complaint, ids[0], with_for_update=True)
                c.category = "other"

        async def admin_rejects() -> None:
            async with sm() as s, s.begin():
                c = await s.get(Complaint, ids[1], with_for_update=True)
                c.status, c.decided_at = "rejected", datetime.now(UTC)

        long_llm = RecategorizingLlm(admin_picks)
        await complaint_ai.triage(sm, ids[0], long_llm)
        late_llm = RecategorizingLlm(admin_rejects)
        await complaint_ai.triage(sm, ids[1], late_llm)
        async with sm() as s:
            rows = {
                c.id: (c.ai_category, c.ai_summary, c.category)
                for c in (await s.execute(select(Complaint))).scalars()
            }
        return long_llm.calls[0].request.trip, late_llm.calls[0].request.trip, rows, ids

    long_trip, late_trip, rows, ids = run_db(body)
    # Lời mô tả 1000 ký tự bị cắt, tóm tắt vẫn đúng schema; loại người chọn giữa chừng được giữ.
    assert len(long_trip.damage_reports[0].description) == complaint_ai.MAX_REPORT_CHARS
    assert rows[ids[0]][0] == "broken_mid_trip" and rows[ids[0]][1]
    assert rows[ids[0]][2] == "other"
    # Báo hỏng gửi sau Chuyến không đi kèm; khiếu nại đã quyết định thì không đổi loại chính thức.
    assert late_trip.damage_reports == []
    assert rows[ids[1]][0] == "broken_mid_trip" and rows[ids[1]][2] == "unclassified"


@pytest.mark.req("FR-50")
def test_tom_tat_co_cuoc_uoc_tinh_tru_khi_doi_diem_den(run_db) -> None:
    async def body(sm):
        await seed_all(sm, KEY)
        u = await make_user(sm, "sv@st.ueh.edu.vn")
        ids = [
            (await _trip(sm, u, minutes=12, meters=1800, fare=13_000, damage=None)).id
            for _ in range(2)
        ]
        async with sm() as s, s.begin():
            for trip_id, changed in zip(ids, (False, True), strict=True):
                trip = await s.get(Trip, trip_id)
                trip.estimated_fare, trip.destination_changed = 9_500, changed
        async with sm() as s:
            facts = [await complaint_ai.trip_facts(s, await s.get(Trip, i)) for i in ids]
        triage = await FakeLlm().triage_complaint("Cước cao hơn lúc app báo", facts[0])
        return facts, triage.summary

    (kept, dropped), summary = run_db(body)
    assert kept.estimated_fare == 9_500 and "9.500đ" in summary
    assert dropped.estimated_fare is None
