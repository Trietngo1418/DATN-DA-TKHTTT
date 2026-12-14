"""Truy vấn bảng của wallet. Repo không commit (spine); chỉ chạm bảng của wallet (AD-2)."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.wallet.models import Wallet, WalletTxn


async def lock_wallet(session: AsyncSession, user_id: uuid.UUID) -> Wallet:
    """Dòng ví của Người thuê, khóa FOR UPDATE; chưa có thì tạo (số dư 0) rồi khóa."""
    await session.execute(
        insert(Wallet).values(user_id=user_id).on_conflict_do_nothing(index_elements=["user_id"])
    )
    stmt = select(Wallet).where(Wallet.user_id == user_id).with_for_update()
    return (await session.execute(stmt)).scalar_one()


async def get_wallet(session: AsyncSession, user_id: uuid.UUID) -> Wallet | None:
    return await session.get(Wallet, user_id)


async def txn_by_key(session: AsyncSession, key: str) -> WalletTxn | None:
    stmt = select(WalletTxn).where(WalletTxn.idempotency_key == key)
    return (await session.execute(stmt)).scalar_one_or_none()


async def list_txns(
    session: AsyncSession, user_id: uuid.UUID, *, offset: int, limit: int
) -> tuple[list[WalletTxn], int]:
    total = (
        await session.execute(
            select(func.count()).select_from(WalletTxn).where(WalletTxn.user_id == user_id)
        )
    ).scalar_one()
    rows = (
        await session.execute(
            select(WalletTxn)
            .where(WalletTxn.user_id == user_id)
            .order_by(WalletTxn.created_at.desc(), WalletTxn.id.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars()
    return list(rows), total
