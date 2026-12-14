"""Danh sách "Khiếu nại và báo hỏng" của Người thuê (FR-54, UC48, màn NT-23).

Mỗi mô-đun chủ dữ liệu đăng ký một nguồn: `wallet` cho khiếu nại, `maintenance` cho Báo hỏng.
Nguồn chỉ trả trường cho Người thuê: không có `ai_*`, ghi chú nội bộ hay tên người xử lý (AD-21).
"""

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Literal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError

CaseKind = Literal["complaint", "damage"]


@dataclass(frozen=True, slots=True)
class Case:
    kind: CaseKind
    id: uuid.UUID
    created_at: datetime
    # Mã trạng thái theo từng loại (app ánh xạ sang chữ): khiếu nại pending/accepted/rejected,
    # Báo hỏng theo bộ mã của maintenance.
    status: str
    vehicle_code: str
    content: str
    # Kết quả cho Người thuê: số tiền hoàn của khiếu nại, ngày xong của Báo hỏng...
    result: dict[str, Any] = field(default_factory=dict)
    trip_id: uuid.UUID | None = None


ListFn = Callable[[AsyncSession, uuid.UUID], Awaitable[list[Case]]]
GetFn = Callable[[AsyncSession, uuid.UUID], Awaitable[tuple[uuid.UUID, Case] | None]]
_sources: dict[str, tuple[ListFn, GetFn]] = {}


def register_case_source(kind: CaseKind, list_fn: ListFn, get_fn: GetFn) -> None:
    """`list_fn(session, renter_id)` trả mục của Người thuê; `get_fn(session, id)` trả
    (chủ mục, mục) hoặc None."""
    _sources[kind] = (list_fn, get_fn)


async def my_cases(session: AsyncSession, renter_id: uuid.UUID) -> list[Case]:
    async with session.begin():
        out: list[Case] = []
        for list_fn, _ in _sources.values():
            out.extend(await list_fn(session, renter_id))
    return sorted(out, key=lambda c: c.created_at, reverse=True)


async def my_case(
    session: AsyncSession, renter_id: uuid.UUID, kind: str, case_id: uuid.UUID
) -> Case:
    src = _sources.get(kind)
    if src is None:
        raise AppError("CASE_NOT_FOUND", "case not found", status_code=404)
    async with session.begin():
        found = await src[1](session, case_id)
    if found is None:
        raise AppError("CASE_NOT_FOUND", "case not found", status_code=404)
    owner, case = found
    if owner != renter_id:
        raise AppError("FORBIDDEN", "not your case", status_code=403)
    return case
