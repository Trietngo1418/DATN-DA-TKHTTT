"""Nghiệp vụ Ví (AD-12): mọi thay đổi số dư, Nợ cước chỉ đi qua `apply_txn`.

- Trừ (`trip_charge`): lấy từ số dư tới 0, phần thiếu cộng vào Nợ cước.
- Cộng (nạp, hoàn, nạp và hoàn thủ công): trả Nợ cước trước, phần còn lại vào số dư.
- `idempotency_key` duy nhất: gọi lại cùng khóa trả giao dịch cũ, không báo lỗi.

`apply_txn` ghép trong giao dịch của người gọi (không commit). Khóa dòng ví FOR UPDATE trước
khi tra khóa, nên hai lời gọi cùng khóa trên cùng ví chạy nối tiếp.
"""

import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit, clock
from app.core.enums import WalletTxnKind
from app.core.errors import AppError
from app.modules.fleet.models import Vehicle
from app.modules.trips.models import Trip
from app.modules.wallet import repo
from app.modules.wallet.models import WalletTxn

DEBIT = frozenset({WalletTxnKind.TRIP_CHARGE})
PAGE_MAX = 50


@dataclass(frozen=True, slots=True)
class Balance:
    balance: int
    debt: int


async def apply_txn(
    session: AsyncSession,
    user_id: uuid.UUID,
    kind: WalletTxnKind,
    amount: int,
    idempotency_key: str,
    *,
    reason: str | None = None,
    actor_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    complaint_id: uuid.UUID | None = None,
) -> WalletTxn:
    if amount <= 0:
        raise AppError("WALLET_AMOUNT_INVALID", "amount must be positive", status_code=422)
    wallet = await repo.lock_wallet(session, user_id)
    existing = await repo.txn_by_key(session, idempotency_key)
    if existing is not None:
        if existing.user_id != user_id or existing.kind != kind.value:
            # Khóa nghiệp vụ trùng nhưng khác ví hay khác loại: lỗi lập trình của nơi gọi.
            raise AppError(
                "WALLET_KEY_CONFLICT",
                "idempotency key already used for another transaction",
                status_code=409,
            )
        return existing

    if kind in DEBIT:
        balance_delta = -min(wallet.balance, amount)
        debt_delta = amount + balance_delta
    else:
        debt_delta = -min(wallet.debt, amount)
        balance_delta = amount + debt_delta
    wallet.balance += balance_delta
    wallet.debt += debt_delta
    wallet.updated_at = clock.now()
    txn = WalletTxn(
        user_id=user_id,
        kind=kind.value,
        amount=amount,
        balance_delta=balance_delta,
        debt_delta=debt_delta,
        balance_after=wallet.balance,
        debt_after=wallet.debt,
        idempotency_key=idempotency_key,
        reason=reason,
        actor_id=actor_id,
        trip_id=trip_id,
        complaint_id=complaint_id,
        created_at=clock.now(),
    )
    session.add(txn)
    await session.flush()
    if kind in (WalletTxnKind.MANUAL_TOPUP, WalletTxnKind.MANUAL_REFUND):
        # Thao tác thủ công ghi nhật ký trong cùng giao dịch (AD-17).
        await audit.record(
            session,
            actor_id,
            f"wallet.{kind.value}",
            "wallet",
            user_id,
            {"balance": wallet.balance - balance_delta, "debt": wallet.debt - debt_delta},
            {"balance": wallet.balance, "debt": wallet.debt, "amount": amount, "txn": txn.id},
        )
    return txn


async def balance_of(session: AsyncSession, user_id: uuid.UUID) -> Balance:
    row = await repo.get_wallet(session, user_id)
    return Balance(row.balance, row.debt) if row else Balance(0, 0)


# Lời gọi của endpoint: mỗi lời gọi một giao dịch.


async def my_wallet(session: AsyncSession, user_id: uuid.UUID) -> Balance:
    async with session.begin():
        return await balance_of(session, user_id)


async def my_transactions(
    session: AsyncSession, user_id: uuid.UUID, *, page: int, page_size: int
) -> tuple[list[WalletTxn], int]:
    size = min(page_size, PAGE_MAX)
    async with session.begin():
        return await repo.list_txns(session, user_id, offset=(page - 1) * size, limit=size)


async def trip_vehicle_codes(session: AsyncSession, txns: list[WalletTxn]) -> dict[uuid.UUID, str]:
    """Mã xe theo Chuyến của các giao dịch có `trip_id`, để dòng Ví ghi "Cước chuyến N-05"."""
    ids = {t.trip_id for t in txns if t.trip_id is not None}
    if not ids:
        return {}
    async with session.begin():
        rows = await session.execute(
            select(Trip.id, Vehicle.code)
            .join(Vehicle, Vehicle.id == Trip.vehicle_id)
            .where(Trip.id.in_(ids))
        )
        return {trip_id: code for trip_id, code in rows}
