"""Endpoint của wallet: `/me/wallet` của chính Người thuê (FR-17); không xem được Ví người khác."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.deps import SessionDep
from app.core.permissions import CurrentUser, Perm, require
from app.modules.wallet import service
from app.modules.wallet.models import WalletTxn
from app.modules.wallet.schemas import WalletOut, WalletTxnOut, WalletTxnPage

me = APIRouter(prefix="/me", tags=["wallet"])
Owner = Annotated[CurrentUser, Depends(require(Perm.WALLET_OWN))]


def txn_out(t: WalletTxn) -> WalletTxnOut:
    return WalletTxnOut(
        id=str(t.id),
        kind=t.kind,
        amount=t.amount,
        balance_delta=t.balance_delta,
        debt_delta=t.debt_delta,
        balance_after=t.balance_after,
        debt_after=t.debt_after,
        reason=t.reason,
        trip_id=str(t.trip_id) if t.trip_id else None,
        created_at=t.created_at,
    )


@me.get("/wallet", response_model=WalletOut, summary="Số dư và Nợ cước của tôi")
async def my_wallet(session: SessionDep, user: Owner) -> WalletOut:
    b = await service.my_wallet(session, user.id)
    return WalletOut(balance=b.balance, debt=b.debt)


@me.get(
    "/wallet/transactions",
    response_model=WalletTxnPage,
    summary="Giao dịch ví của tôi, mới nhất trước",
)
async def my_transactions(
    session: SessionDep,
    user: Owner,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=service.PAGE_MAX)] = service.PAGE_MAX,
) -> WalletTxnPage:
    rows, total = await service.my_transactions(session, user.id, page=page, page_size=page_size)
    return WalletTxnPage(
        items=[txn_out(t) for t in rows], total=total, page=page, page_size=page_size
    )
