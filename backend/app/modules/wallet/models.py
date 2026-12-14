"""Bảng của wallet (D7): `wallet` một dòng mỗi Người thuê, `wallet_txn` chỉ thêm."""

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.core.enums import (
    ComplaintCategory,
    ComplaintStatus,
    PaymentOrderStatus,
    WalletTxnKind,
    check_sql,
)


class Wallet(Base):
    __tablename__ = "wallet"
    __table_args__ = (CheckConstraint("balance >= 0 AND debt >= 0", name="ck_wallet_non_negative"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id", ondelete="RESTRICT"), primary_key=True
    )
    balance: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    debt: Mapped[int] = mapped_column(BigInteger, nullable=False, server_default=text("0"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("now()")
    )


class WalletTxn(Base):
    """Một dòng sổ cái. `amount` là số tiền nghiệp vụ (luôn dương); hai delta là phần thật đổi."""

    __tablename__ = "wallet_txn"
    __table_args__ = (
        CheckConstraint(check_sql("kind", WalletTxnKind), name="ck_wallet_txn_kind"),
        CheckConstraint("amount > 0", name="ck_wallet_txn_amount"),
        CheckConstraint("balance_after >= 0 AND debt_after >= 0", name="ck_wallet_txn_after"),
        Index("ix_wallet_txn_user_at", "user_id", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallet.user_id", ondelete="RESTRICT"), nullable=False
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    balance_delta: Mapped[int] = mapped_column(BigInteger, nullable=False)
    debt_delta: Mapped[int] = mapped_column(BigInteger, nullable=False)
    balance_after: Mapped[int] = mapped_column(BigInteger, nullable=False)
    debt_after: Mapped[int] = mapped_column(BigInteger, nullable=False)
    idempotency_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    reason: Mapped[str | None] = mapped_column(Text)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    trip_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("trip.id"), index=True
    )
    complaint_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("complaint.id")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class PaymentOrder(Base):
    """Đơn nạp VNPay (D7, AD-14). Chỉ IPN có chữ ký đúng mới chuyển đơn sang đã thanh toán."""

    __tablename__ = "payment_order"
    __table_args__ = (
        CheckConstraint(check_sql("status", PaymentOrderStatus), name="ck_payment_order_status"),
        CheckConstraint("amount > 0", name="ck_payment_order_amount"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id"), nullable=False, index=True
    )
    vnp_txn_ref: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    settled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    vnp_response_code: Mapped[str | None] = mapped_column(Text)
    vnp_transaction_no: Mapped[str | None] = mapped_column(Text)
    wallet_txn_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wallet_txn.id")
    )


class Complaint(Base):
    """Khiếu nại Cước (D12). Cặp `ai_*` do AI ghi một lần, cột chính thức do người xác nhận."""

    __tablename__ = "complaint"
    __table_args__ = (
        CheckConstraint(check_sql("status", ComplaintStatus), name="ck_complaint_status"),
        CheckConstraint(
            check_sql("ai_category", ComplaintCategory), name="ck_complaint_ai_category"
        ),
        CheckConstraint(check_sql("category", ComplaintCategory), name="ck_complaint_category"),
        CheckConstraint("requested_amount >= 0", name="ck_complaint_requested"),
        CheckConstraint("refund_amount IS NULL OR refund_amount >= 0", name="ck_complaint_refund"),
        # Mỗi Chuyến tối đa một khiếu nại đang chờ.
        Index(
            "uq_complaint_trip_pending",
            "trip_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
        Index("ix_complaint_renter_at", "renter_id", "created_at"),
        Index("ix_complaint_status_at", "status", "created_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, server_default=text("gen_random_uuid()")
    )
    trip_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("trip.id"), nullable=False
    )
    renter_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user_account.id"), nullable=False
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    requested_amount: Mapped[int] = mapped_column(BigInteger, nullable=False)
    ai_category: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'unclassified'")
    )
    ai_summary: Mapped[str | None] = mapped_column(Text)
    category: Mapped[str] = mapped_column(
        Text, nullable=False, server_default=text("'unclassified'")
    )
    status: Mapped[str] = mapped_column(Text, nullable=False, server_default=text("'pending'"))
    refund_amount: Mapped[int | None] = mapped_column(BigInteger)
    decided_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    internal_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
