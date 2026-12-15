"""AI phân loại và tóm tắt khiếu nại (story 9.9; FR-50, NFR-20; AD-20, AD-21).

Nghe sự kiện nội bộ `wallet.complaint_submitted` (phát sau commit của `complaints.submit`), rồi
chạy nền, không chặn Người thuê:

1. Giao dịch đọc: nội dung khiếu nại và dữ liệu của đúng Chuyến đó (`TripFacts`): loại xe, giờ đi,
   số phút, quãng đường, Cước, Báo hỏng gửi trong Chuyến; thêm Lệch tuyến khi có. Không gửi mã
   người dùng, email hay dữ liệu Chuyến khác.
2. Gọi `LlmPort.triage_complaint` (≤ 10 giây; không có khóa AI thì `FakeLlm`).
3. Giao dịch ghi riêng: `ai_category`, `ai_summary`; `category` còn "chưa phân loại" thì gán bằng
   loại AI gợi ý. Quản trị viên đã tự đổi loại thì giữ loại của người. AI lỗi hay sai schema thì
   giữ "chưa phân loại", không tóm tắt.

Người thuê không bao giờ thấy hai cột `ai_*` (AD-21); màn quản trị đọc qua `GET /staff/complaints`.
Quyết định hoàn tiền vẫn do Quản trị viên (NFR-20).

`install()` đăng ký handler trong lifespan của app; kiểm thử tự gọi với sessionmaker của CSDL tạm.
Mất sự kiện khi tiến trình chết thì khiếu nại giữ "chưa phân loại" (Quản trị viên tự chọn loại).
"""

import asyncio
import logging
import math
import uuid
from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import events
from app.core.db import get_sessionmaker
from app.core.enums import ComplaintCategory, ComplaintStatus, DamageCategory, VehicleType
from app.integrations.ai import get_llm
from app.integrations.ai.port import ComplaintTriage, DamageNote, LlmPort, TripFacts
from app.modules.fleet.models import Vehicle
from app.modules.maintenance.models import DamageReport
from app.modules.trips.models import Trip
from app.modules.wallet.models import Complaint

log = logging.getLogger(__name__)

EVENT = "wallet.complaint_submitted"
UNCLASSIFIED = ComplaintCategory.UNCLASSIFIED.value
PENDING = ComplaintStatus.PENDING.value
# Giới hạn phần Báo hỏng gửi kèm: lời mô tả dài tới 1000 ký tự làm tóm tắt vượt schema.
MAX_REPORTS = 5
MAX_REPORT_CHARS = 300

SessionFactory = Callable[[], async_sessionmaker[AsyncSession]]

_tasks: set[asyncio.Task[None]] = set()


async def trip_facts(session: AsyncSession, trip: Trip) -> TripFacts:
    """Dữ liệu của đúng Chuyến bị khiếu nại; Chuyến phải đã kết thúc."""
    assert trip.ended_at is not None
    vehicle_type = await session.scalar(
        select(Vehicle.vehicle_type).where(Vehicle.id == trip.vehicle_id)
    )
    reports = await session.execute(
        select(DamageReport.created_at, DamageReport.description, DamageReport.category)
        .where(
            DamageReport.trip_id == trip.id,
            # Chỉ Báo hỏng gửi trong lúc đi; phiếu gắn Chuyến nhưng gửi sau khi trả xe thì không.
            DamageReport.created_at.between(trip.started_at, trip.ended_at),
        )
        .order_by(DamageReport.created_at)
        .limit(MAX_REPORTS)
    )
    minutes = trip.billed_minutes
    if minutes is None:
        minutes = math.ceil((trip.ended_at - trip.started_at).total_seconds() / 60)
    return TripFacts(
        vehicle_type=VehicleType(vehicle_type),
        started_at=trip.started_at,
        ended_at=trip.ended_at,
        minutes=minutes,
        distance_m=trip.billed_m if trip.billed_m is not None else trip.actual_m,
        fare=trip.fare or 0,
        damage_reports=[
            DamageNote(
                created_at=at,
                description=_clip(text),
                category=DamageCategory(category),
            )
            for at, text, category in reports.all()
        ],
        off_route=trip.off_route or None,
        # Đổi điểm đến giữa Chuyến thì số ước tính lúc mở khóa không còn nói về Chuyến này.
        estimated_fare=None if trip.destination_changed else trip.estimated_fare,
    )


def _clip(text: str) -> str:
    text = " ".join(text.split())
    return text if len(text) <= MAX_REPORT_CHARS else text[: MAX_REPORT_CHARS - 3].rstrip() + "..."


async def triage(
    sm: async_sessionmaker[AsyncSession], complaint_id: uuid.UUID, llm: LlmPort | None = None
) -> ComplaintTriage | None:
    """Phân loại, tóm tắt một khiếu nại. Trả kết quả của cổng AI; None khi không có gì để làm."""
    async with sm() as s, s.begin():
        c = await s.get(Complaint, complaint_id)
        if c is None or c.ai_summary is not None:
            return None
        trip = await s.get(Trip, c.trip_id)
        if trip is None or trip.ended_at is None:
            return None
        content = c.content
        facts = await trip_facts(s, trip)
    # Không giữ kết nối CSDL trong lúc chờ dịch vụ AI.
    result = await (llm or get_llm()).triage_complaint(content, facts)
    if not result.meta.ok:
        log.warning(
            "complaint_triage_failed",
            extra={"complaint_id": str(complaint_id), "error": result.meta.error},
        )
        return result
    async with sm() as s, s.begin():
        c = await s.get(Complaint, complaint_id, with_for_update=True)
        if c is None or c.ai_summary is not None:  # lượt khác đã ghi trước: không đè
            return result
        c.ai_category = result.category.value
        c.ai_summary = result.summary
        # Loại chính thức chỉ nhận gợi ý khi chưa ai chọn và khiếu nại còn chờ duyệt.
        if c.category == UNCLASSIFIED and c.status == PENDING:
            c.category = result.category.value
    log.info(
        "complaint_triaged",
        extra={"complaint_id": str(complaint_id), "category": result.category.value},
    )
    return result


async def _run(sessions: SessionFactory, complaint_id: uuid.UUID) -> None:
    try:
        await triage(sessions(), complaint_id)
    except Exception:  # lỗi CSDL hay lập trình: khiếu nại giữ "chưa phân loại"
        log.exception("complaint_triage_crashed", extra={"complaint_id": str(complaint_id)})


def install(sessions: SessionFactory = get_sessionmaker) -> Callable[[], None]:
    """Đăng ký handler; trả hàm hủy đăng ký. Mỗi khiếu nại một task nền."""

    def on_submitted(event: events.Event) -> None:
        complaint_id = getattr(event.data, "id", None)
        if not isinstance(complaint_id, uuid.UUID):
            return
        task = asyncio.get_running_loop().create_task(_run(sessions, complaint_id))
        _tasks.add(task)
        task.add_done_callback(_tasks.discard)

    return events.subscribe(EVENT, on_submitted)


async def drain() -> None:
    """Chờ các task phân loại đang chạy (kiểm thử)."""
    while _tasks:
        await asyncio.gather(*list(_tasks), return_exceptions=True)


async def shutdown() -> None:
    """App tắt: hủy task còn chạy; khiếu nại đó giữ "chưa phân loại"."""
    for task in list(_tasks):
        task.cancel()
    await asyncio.gather(*list(_tasks), return_exceptions=True)
