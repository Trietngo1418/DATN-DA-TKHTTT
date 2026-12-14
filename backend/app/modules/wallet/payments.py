"""Nạp tiền VNPay (story 8.2, FR-16, AD-14) và điều chỉnh số dư thủ công (story 8.1, FR-33).

Chỉ IPN có chữ ký đúng và số tiền khớp đơn mới cộng tiền, qua `apply_txn` với khóa
`vnp:<TxnRef>`, nên VNPay gọi lại bao nhiêu lần cũng chỉ một giao dịch. Return URL không cộng
tiền, chỉ chuyển người dùng về màn kết quả; màn này hỏi trạng thái đơn.
"""

import logging
import uuid
from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import get_settings
from app.core.enums import PaymentOrderStatus, UserRole, WalletTxnKind
from app.core.errors import AppError
from app.integrations import vnpay
from app.modules.wallet import service
from app.modules.wallet.models import PaymentOrder, WalletTxn

log = logging.getLogger(__name__)

TOPUP_MIN = 10_000
TOPUP_MAX = 5_000_000


@dataclass(frozen=True, slots=True)
class Topup:
    order: PaymentOrder
    pay_url: str


def return_url() -> str:
    return get_settings().public_base_url.rstrip("/") + "/api/v1/payments/vnpay/return"


async def create_topup(
    session: AsyncSession, user_id: uuid.UUID, amount: int, ip_addr: str
) -> Topup:
    gw = vnpay.gateway()
    now = clock.now()
    order = PaymentOrder(
        user_id=user_id,
        vnp_txn_ref=uuid.uuid4().hex[:20],
        amount=amount,
        status=PaymentOrderStatus.PENDING.value,
        created_at=now,
    )
    session.add(order)
    await session.flush()
    params = vnpay.pay_params(
        gw,
        txn_ref=order.vnp_txn_ref,
        amount=amount,
        order_info=f"Nap vi UEH {order.vnp_txn_ref}",
        return_url=return_url(),
        ip_addr=ip_addr,
        now=now,
    )
    return Topup(order, vnpay.signed_url(gw.pay_url, params, gw.hash_secret))


async def handle_ipn(session: AsyncSession, params: dict[str, str]) -> tuple[str, str]:
    """Xử lý một lời gọi IPN; trả (RspCode, Message) theo tài liệu VNPay. Không ném lỗi."""
    gw = vnpay.gateway()
    if not vnpay.verify(params, gw.hash_secret):
        return vnpay.IPN_BAD_SIGNATURE
    ref = params.get("vnp_TxnRef", "")
    order = (
        await session.execute(
            select(PaymentOrder).where(PaymentOrder.vnp_txn_ref == ref).with_for_update()
        )
    ).scalar_one_or_none()
    if order is None:
        return vnpay.IPN_NOT_FOUND
    try:
        paid_amount = int(params.get("vnp_Amount", "")) // 100
    except ValueError:
        return vnpay.IPN_BAD_AMOUNT
    if paid_amount != order.amount:
        return vnpay.IPN_BAD_AMOUNT
    if order.status != PaymentOrderStatus.PENDING.value:
        return vnpay.IPN_ALREADY
    code = params.get("vnp_ResponseCode", "")
    order.vnp_response_code = code
    order.vnp_transaction_no = params.get("vnp_TransactionNo")
    order.settled_at = clock.now()
    if code == "00" and params.get("vnp_TransactionStatus", "00") == "00":
        txn = await service.apply_txn(
            session,
            order.user_id,
            WalletTxnKind.TOPUP,
            order.amount,
            f"vnp:{order.vnp_txn_ref}",
            reason="Nạp VNPay",
        )
        order.status = PaymentOrderStatus.PAID.value
        order.wallet_txn_id = txn.id
    else:
        order.status = PaymentOrderStatus.FAILED.value
    await session.flush()
    return vnpay.IPN_OK


async def order_for(session: AsyncSession, user_id: uuid.UUID, order_id: uuid.UUID) -> PaymentOrder:
    order = await session.get(PaymentOrder, order_id)
    if order is None or order.user_id != user_id:
        raise AppError("TOPUP_NOT_FOUND", "topup order not found", status_code=404)
    return order


async def order_by_ref(session: AsyncSession, ref: str) -> PaymentOrder | None:
    stmt = select(PaymentOrder).where(PaymentOrder.vnp_txn_ref == ref)
    return (await session.execute(stmt)).scalar_one_or_none()


def fake_bank_reply(params: dict[str, str], *, cancel: bool) -> dict[str, str]:
    """Cổng giả: dựng tham số VNPay gửi lại (IPN và return) có chữ ký bằng khóa giả."""
    reply = {
        k: params[k]
        for k in ("vnp_TmnCode", "vnp_Amount", "vnp_TxnRef", "vnp_OrderInfo")
        if k in params
    }
    reply |= {
        "vnp_ResponseCode": "24" if cancel else "00",
        "vnp_TransactionStatus": "02" if cancel else "00",
        "vnp_TransactionNo": "0" if cancel else uuid.uuid4().hex[:8],
        "vnp_BankCode": "GIA",
        "vnp_PayDate": vnpay.vn_time(clock.now()),
    }
    reply["vnp_SecureHash"] = vnpay.sign(reply, vnpay.FAKE_SECRET)
    return reply


# Điều chỉnh số dư thủ công (story 8.1): chỉ Quản trị viên, khóa manual:<uuid> do client sinh.


async def require_renter(session: AsyncSession, user_id: uuid.UUID) -> None:
    from app.modules.accounts import repo as accounts_repo

    user = await accounts_repo.get(session, user_id)
    if user is None or user.role != UserRole.RENTER:
        raise AppError("RENTER_NOT_FOUND", "renter not found", status_code=404)


async def adjust(
    session: AsyncSession,
    actor: uuid.UUID,
    renter_id: uuid.UUID,
    kind: WalletTxnKind,
    amount: int,
    reason: str,
    key: str,
) -> WalletTxn:
    await require_renter(session, renter_id)
    return await service.apply_txn(
        session, renter_id, kind, amount, key, reason=reason, actor_id=actor
    )
