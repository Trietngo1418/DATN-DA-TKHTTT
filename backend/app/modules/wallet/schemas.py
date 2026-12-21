"""Schema API của wallet."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.core.enums import ComplaintCategory, ComplaintStatus, PaymentOrderStatus, WalletTxnKind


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
    vehicle_code: str | None = Field(
        default=None, description="Mã xe của Chuyến (giao dịch cước, hoàn khiếu nại), ví dụ N-05"
    )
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


class ComplaintIn(BaseModel):
    trip_id: uuid.UUID
    content: str = Field(min_length=10, max_length=2000)
    amount: int = Field(ge=0, description="Số tiền mong hoàn (đồng), không vượt Cước của Chuyến")


class ComplaintOut(BaseModel):
    """Khiếu nại cho Người thuê xem: không có loại, tóm tắt AI hay ghi chú nội bộ (AD-21)."""

    id: uuid.UUID
    trip_id: uuid.UUID
    content: str
    requested_amount: int
    status: ComplaintStatus
    refund_amount: int | None
    created_at: datetime
    decided_at: datetime | None


class FareBreakdownOut(BaseModel):
    unlock_fee: int
    minutes: int
    minute_fee: int
    billed_m: int
    distance_fee: int
    total: int


class StaffComplaintOut(BaseModel):
    id: uuid.UUID
    trip_id: uuid.UUID
    renter_id: uuid.UUID
    renter_email: str
    renter_name: str | None = Field(
        default=None, description="Họ tên người thuê, trống nếu chưa khai"
    )
    vehicle_code: str
    content: str
    requested_amount: int
    ai_category: ComplaintCategory
    ai_summary: str | None
    category: ComplaintCategory
    status: ComplaintStatus
    refund_amount: int | None
    decided_by: uuid.UUID | None
    decided_at: datetime | None
    internal_note: str | None
    created_at: datetime
    trip_started_at: datetime
    trip_ended_at: datetime | None
    actual_m: int
    fare: FareBreakdownOut | None
    refunded_for_trip: int = Field(description="Tổng đã hoàn cho Chuyến này (mọi lần)")
    track: list[tuple[float, float]] = Field(
        default_factory=list, description="Lộ trình [lon, lat] theo thời gian (chỉ ở chi tiết)"
    )


class ComplaintCategoryIn(BaseModel):
    category: ComplaintCategory


class ComplaintDecisionIn(BaseModel):
    accept: bool
    refund_amount: int = Field(default=0, ge=0)
    internal_note: str | None = Field(default=None, max_length=2000)
