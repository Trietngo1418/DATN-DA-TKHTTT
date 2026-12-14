"""AI phân loại ảnh Báo hỏng (story 9.3; FR-42, NFR-18 ≤ 10 giây, NFR-20; AD-20, AD-21).

Nghe `maintenance.damage_report_created` (phát sau commit của `damage.submit`), rồi chạy nền:

1. Giao dịch đọc: ảnh đầu tiên của phiếu (đã chuẩn hóa JPEG ở kho ảnh) và lời mô tả.
2. Gọi `LlmPort.classify_damage_photo` (timeout 10 giây; không có khóa AI thì `FakeLlm`).
3. Giao dịch ghi riêng, khóa phiếu: ghi `ai_category`, `ai_severity`. Phiếu chưa xong thì chép
   sang cột chính thức từng trường mà chưa nhân viên nào sửa (nhận việc hay ghi chú không tính),
   kèm một dòng lịch sử với `actor_id = NULL` (hệ thống). Phiếu thành "nặng, chưa xong" thì đi qua
   luật của story 7.3 (`damage.on_major`): Xe vào bảo trì, Người thuê đang đi Xe đó được yêu cầu
   trả xe. Mỗi lần ghi phát `maintenance.damage_report_changed` cho màn quản trị.
4. AI lỗi hay quá hạn: cột `ai_*` để trống ("chưa phân loại"), Xe không bị chặn.

Kho ảnh không giữ tên tệp gốc. Model thật không cần tên tệp; `FakeLlm` chấm theo tên, nên tên gửi
đi dựng từ lời mô tả (ví dụ "Khung gãy, hỏng nặng" ra loại gãy vỡ, mức nặng khi demo mất mạng).
Các từ `FakeLlm` dùng để giả lỗi ("lỗi", "chậm") bị bỏ khỏi tên.

`install()` đăng ký trong lifespan của app; kiểm thử tự gọi với sessionmaker của CSDL tạm.
"""

import asyncio
import logging
import re
import unicodedata
import uuid
from collections.abc import Callable

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core import clock, events
from app.core.db import get_sessionmaker
from app.core.enums import DamageSeverity, DamageStatus
from app.integrations import media
from app.integrations.ai import get_llm
from app.integrations.ai.port import DamageVerdict, LlmPort, Photo
from app.modules.maintenance import damage
from app.modules.maintenance.models import DamageReport, DamageReportChange

log = logging.getLogger(__name__)

EVENT = "maintenance.damage_report_created"

SessionFactory = Callable[[], async_sessionmaker[AsyncSession]]

_tasks: set[asyncio.Task[None]] = set()

# Từ khóa giả lỗi, giả chậm của `FakeLlm` (app/integrations/ai/fake.py): lời Người thuê có chữ
# "lỗi" không được làm phiếu "chưa phân loại" khi demo không có khóa AI.
_FAKE_TRIGGERS = {"error", "loi", "slow", "cham"}
_COPIED = ("category", "severity")


def photo_name(description: str) -> str:
    """Tên tệp ASCII dựng từ lời mô tả (chỉ `FakeLlm` đọc tên tệp)."""
    flat = unicodedata.normalize("NFD", description.replace("đ", "d").replace("Đ", "D"))
    flat = "".join(c for c in flat if unicodedata.category(c) != "Mn").lower()
    words = [t for t in re.split(r"[^a-z0-9]+", flat) if t and t not in _FAKE_TRIGGERS]
    return f"{'-'.join(words)[:80] or 'bao-hong'}.jpg"


async def _human_fields(session: AsyncSession, report_id: uuid.UUID) -> set[str]:
    """Các trường loại, mức mà nhân viên đã sửa tay (dòng lịch sử có người sửa)."""
    rows = await session.scalars(
        select(DamageReportChange.changes).where(
            DamageReportChange.report_id == report_id, DamageReportChange.actor_id.is_not(None)
        )
    )
    return {field for changes in rows for field in changes if field in _COPIED}


async def classify(
    sm: async_sessionmaker[AsyncSession], report_id: uuid.UUID, llm: LlmPort | None = None
) -> DamageVerdict | None:
    """Phân loại một phiếu. Trả kết quả của cổng AI; None khi không có gì để làm."""
    async with sm() as s, s.begin():
        r = await s.get(DamageReport, report_id)
        if r is None or r.ai_category is not None or not r.media_keys:
            return None
        key, description = r.media_keys[0], r.description
    data = await media.read_media(key)
    if data is None:
        log.warning("damage_ai_photo_missing", extra={"report_id": str(report_id)})
        return None
    photo = Photo(filename=photo_name(description), media_type=media.CONTENT_TYPE, data=data)
    # Không giữ kết nối CSDL trong lúc chờ dịch vụ AI.
    verdict = await (llm or get_llm()).classify_damage_photo(photo, description or None)
    if verdict.category is None or verdict.severity is None:
        log.warning(
            "damage_ai_failed",
            extra={"report_id": str(report_id), "error": verdict.meta.error},
        )
        return verdict
    async with sm() as s, s.begin():
        r = (
            await s.execute(
                select(DamageReport)
                .where(DamageReport.id == report_id)
                .with_for_update()
                .execution_options(populate_existing=True)
            )
        ).scalar_one_or_none()
        if r is None or r.ai_category is not None:  # lượt khác đã ghi trước: không đè
            return verdict
        r.ai_category = verdict.category.value
        r.ai_severity = verdict.severity.value
        now = clock.now()
        r.updated_at = now
        was_major_open = damage._major_open(r.severity, r.status)
        changes = {}
        # Phiếu đã xong, hay trường nhân viên đã sửa: chỉ giữ gợi ý ở cột ai_*.
        if r.status != DamageStatus.RESOLVED.value:
            touched = await _human_fields(s, r.id)
            for field in _COPIED:
                old, new = getattr(r, field), getattr(r, f"ai_{field}")
                if field not in touched and old != new:
                    changes[field] = {"from": old, "to": new}
                    setattr(r, field, new)
        if changes:
            s.add(DamageReportChange(report_id=r.id, actor_id=None, at=now, changes=changes))
            await s.flush()
            if r.severity == DamageSeverity.MAJOR.value and not was_major_open:
                await damage.on_major(s, r, by=None)
        damage._emit(
            s, "maintenance.damage_report_changed", r, await damage._vehicle_code(s, r.vehicle_id)
        )
    log.info(
        "damage_ai_classified",
        extra={
            "report_id": str(report_id),
            "category": verdict.category.value,
            "severity": verdict.severity.value,
        },
    )
    return verdict


async def _run(sessions: SessionFactory, report_id: uuid.UUID) -> None:
    try:
        await classify(sessions(), report_id)
    except Exception:  # lỗi CSDL hay lập trình: phiếu giữ "chưa phân loại"
        log.exception("damage_ai_crashed", extra={"report_id": str(report_id)})


def install(sessions: SessionFactory = get_sessionmaker) -> Callable[[], None]:
    """Đăng ký handler; trả hàm hủy đăng ký. Mỗi phiếu một task nền."""

    def on_created(event: events.Event) -> None:
        report_id = getattr(event.data, "id", None)
        if not isinstance(report_id, uuid.UUID):
            return
        task = asyncio.get_running_loop().create_task(_run(sessions, report_id))
        _tasks.add(task)
        task.add_done_callback(_tasks.discard)

    return events.subscribe(EVENT, on_created)


async def drain() -> None:
    """Chờ các task phân loại đang chạy (kiểm thử)."""
    while _tasks:
        await asyncio.gather(*list(_tasks), return_exceptions=True)


async def shutdown() -> None:
    """App tắt: hủy task còn chạy; phiếu đó giữ "chưa phân loại"."""
    for task in list(_tasks):
        task.cancel()
    await asyncio.gather(*list(_tasks), return_exceptions=True)
