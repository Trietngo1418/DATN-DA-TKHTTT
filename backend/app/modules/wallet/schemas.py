"""Schema API của wallet."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.core.enums import PaymentOrderStatus, WalletTxnKind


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


class TopupIn(BaseModel):
    amount: int = Field(ge=10_000, le=5_000_000, description="Số tiền nạp (đồng)")


class TopupOut(BaseModel):
    id: str
    amount: int
    status: PaymentOrderStatus
    created_at: datetime
    pay_url: str | None = Field(default=None, description="Chỉ có khi vừa tạo đơn")
    balance: int | None = Field(default=None, description="Số dư sau khi đơn đã thanh toán")
    debt: int | None = None


class VnpayIpnOut(BaseModel):
    RspCode: str
    Message: str


class WalletAdjustmentIn(BaseModel):
    """Nạp hoặc hoàn thủ công (FR-33). Lý do bắt buộc; khóa `manual:<uuid>` do client sinh."""

    kind: Literal["manual_topup", "manual_refund"]
    amount: int = Field(gt=0, le=50_000_000)
    reason: str = Field(min_length=1, max_length=500)
    idempotency_key: str = Field(pattern=r"^manual:[0-9a-fA-F-]{36}$")
