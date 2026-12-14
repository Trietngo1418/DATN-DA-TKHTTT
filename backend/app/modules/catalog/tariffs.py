"""Quản lý Bảng giá bên quản trị (story 6.3, FR-35, AD-13).

Dòng giá bất biến khi đã tới `effective_from`: đổi giá là thêm dòng mới, nên Chuyến cũ giữ
giá cũ. Dòng chưa hiệu lực thì sửa, xóa được. Mỗi lần đổi ghi nhật ký thao tác kèm giá trị
cũ và mới. Người gọi mở giao dịch; hàm ở đây không commit.
"""

import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit, clock
from app.core.errors import AppError
from app.modules.catalog.models import Tariff
from app.modules.catalog.schemas import TariffAdminOut, TariffIn, TariffPatch

ENTITY = "tariff"


def _field_error(field: str, kind: str, message: str) -> AppError:
    # Cùng dạng lỗi 422 của FastAPI để form đánh dấu đúng ô sai.
    return AppError(
        "VALIDATION_FAILED",
        message,
        status_code=422,
        details={"fields": [{"loc": ["body", field], "type": kind}]},
    )


def _snapshot(t: Tariff) -> dict[str, Any]:
    return {
        "renter_kind": t.renter_kind,
        "vehicle_type": t.vehicle_type,
        "unlock_fee": t.unlock_fee,
        "per_minute": t.per_minute,
        "per_km": t.per_km,
        "effective_from": t.effective_from,
    }


def admin_out(t: Tariff) -> TariffAdminOut:
    return TariffAdminOut(
        id=str(t.id),
        created_at=t.created_at,
        locked=t.effective_from <= clock.now(),
        **_snapshot(t),
    )


async def list_tariffs(session: AsyncSession) -> list[Tariff]:
    """Mọi dòng giá, mới nhất trước trong từng cặp (loại Người thuê, Loại xe)."""
    stmt = select(Tariff).order_by(
        Tariff.renter_kind, Tariff.vehicle_type, Tariff.effective_from.desc()
    )
    return list((await session.execute(stmt)).scalars())


def _require_future(field_value: datetime) -> None:
    if field_value <= clock.now():
        raise _field_error("effective_from", "in_past", "ngày hiệu lực phải sau thời điểm hiện tại")


async def _get_open(session: AsyncSession, tariff_id: uuid.UUID) -> Tariff:
    row = await session.get(Tariff, tariff_id, with_for_update=True)
    if row is None:
        raise AppError("TARIFF_NOT_FOUND", "tariff not found", status_code=404)
    if row.effective_from <= clock.now():
        raise AppError(
            "TARIFF_IMMUTABLE",
            "tariff already in effect",
            status_code=409,
            details={"effective_from": row.effective_from.isoformat()},
        )
    return row


@asynccontextmanager
async def _unique_guard(session: AsyncSession) -> AsyncIterator[None]:
    """Savepoint quanh thay đổi: trùng mốc hiệu lực thì trả 409, giao dịch ngoài vẫn dùng tiếp.

    Thay đổi phải làm BÊN TRONG khối: `begin_nested()` flush mọi thứ đang chờ trước khi mở
    savepoint, nên lỗi của thay đổi làm trước đó rơi vào giao dịch ngoài.
    """
    try:
        async with session.begin_nested():
            yield
            await session.flush()
    except IntegrityError as exc:
        raise AppError(
            "TARIFF_DUPLICATE",
            "a tariff row already starts at that time",
            status_code=409,
        ) from exc


async def create_tariff(session: AsyncSession, actor: uuid.UUID | None, data: TariffIn) -> Tariff:
    _require_future(data.effective_from)
    row = Tariff(
        renter_kind=data.renter_kind.value,
        vehicle_type=data.vehicle_type.value,
        unlock_fee=data.unlock_fee,
        per_minute=data.per_minute,
        per_km=data.per_km,
        effective_from=data.effective_from,
    )
    async with _unique_guard(session):
        session.add(row)
    await session.refresh(row)
    await audit.record(session, actor, "tariff.create", ENTITY, row.id, None, _snapshot(row))
    return row


async def update_tariff(
    session: AsyncSession, actor: uuid.UUID | None, tariff_id: uuid.UUID, patch: TariffPatch
) -> Tariff:
    row = await _get_open(session, tariff_id)
    changes = patch.model_dump(exclude_none=True)
    if "effective_from" in changes:
        _require_future(changes["effective_from"])
    old = _snapshot(row)
    async with _unique_guard(session):
        for key, value in changes.items():
            setattr(row, key, value)
    await audit.record(session, actor, "tariff.update", ENTITY, row.id, old, _snapshot(row))
    return row


async def delete_tariff(
    session: AsyncSession, actor: uuid.UUID | None, tariff_id: uuid.UUID
) -> TariffAdminOut:
    """Xóa dòng chưa hiệu lực; trả lại dòng vừa xóa."""
    row = await _get_open(session, tariff_id)
    out = admin_out(row)
    old = _snapshot(row)
    await session.delete(row)
    await session.flush()
    await audit.record(session, actor, "tariff.delete", ENTITY, tariff_id, old, None)
    return out


# Lời gọi của endpoint: mỗi lời gọi một giao dịch (spine); các hàm trên ghép được trong
# giao dịch của người gọi khác (seed, kiểm thử).


async def list_for_staff(session: AsyncSession) -> list[TariffAdminOut]:
    async with session.begin():
        return [admin_out(t) for t in await list_tariffs(session)]


async def create(session: AsyncSession, actor: uuid.UUID, data: TariffIn) -> TariffAdminOut:
    async with session.begin():
        return admin_out(await create_tariff(session, actor, data))


async def update(
    session: AsyncSession, actor: uuid.UUID, tariff_id: uuid.UUID, patch: TariffPatch
) -> TariffAdminOut:
    async with session.begin():
        return admin_out(await update_tariff(session, actor, tariff_id, patch))


async def delete(session: AsyncSession, actor: uuid.UUID, tariff_id: uuid.UUID) -> TariffAdminOut:
    async with session.begin():
        return await delete_tariff(session, actor, tariff_id)
