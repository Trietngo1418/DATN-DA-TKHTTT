"""Schema API của wallet."""

from datetime import datetime

from pydantic import BaseModel, Field

from app.core.enums import WalletTxnKind


class WalletOut(BaseModel):
    balance: int = Field(description="Số dư (đồng), không âm")
    debt: int = Field(description="Nợ cước (đồng), không âm")


class WalletTxnOut(BaseModel):
    id: str
    kind: WalletTxnKind
    amount: int = Field(description="Số tiền nghiệp vụ, luôn dương")
    balance_delta: int
    debt_delta: int
    balance_after: int
    debt_after: int
    reason: str | None
    trip_id: str | None
    created_at: datetime


class WalletTxnPage(BaseModel):
    items: list[WalletTxnOut]
    total: int
    page: int
    page_size: int
