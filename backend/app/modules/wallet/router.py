"""Endpoint của wallet: `/me/wallet` của chính Người thuê (FR-17); không xem được Ví người khác."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import RedirectResponse

from app.core.config import get_settings
from app.core.deps import SessionDep
from app.core.enums import ComplaintCategory, ComplaintStatus, PaymentOrderStatus, WalletTxnKind
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.integrations import vnpay
from app.modules.wallet import complaints, payments, service
from app.modules.wallet.models import Complaint, PaymentOrder, WalletTxn
from app.modules.wallet.schemas import (
    ComplaintCategoryIn,
    ComplaintDecisionIn,
    ComplaintIn,
    ComplaintOut,
    FareBreakdownOut,
    StaffComplaintOut,
    TopupIn,
    TopupOut,
    VnpayIpnOut,
    WalletAdjustmentIn,
    WalletOut,
    WalletTxnOut,
    WalletTxnPage,
)

me = APIRouter(prefix="/me", tags=["wallet"])
pay = APIRouter(prefix="/payments/vnpay", tags=["payments"])
staff = APIRouter(prefix="/staff", tags=["wallet"])
Owner = Annotated[CurrentUser, Depends(require(Perm.WALLET_OWN))]
WalletManager = Annotated[CurrentUser, Depends(require(Perm.WALLET_MANAGE))]


def txn_out(t: WalletTxn, vehicle_code: str | None = None) -> WalletTxnOut:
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
        vehicle_code=vehicle_code,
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
    codes = await service.trip_vehicle_codes(session, rows)
    return WalletTxnPage(
        items=[txn_out(t, codes.get(t.trip_id) if t.trip_id else None) for t in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


def _topup_out(o: PaymentOrder, *, pay_url: str | None = None, bal=None) -> TopupOut:
    return TopupOut(
        id=str(o.id),
        amount=o.amount,
        status=PaymentOrderStatus(o.status),
        created_at=o.created_at,
        pay_url=pay_url,
        balance=bal.balance if bal else None,
        debt=bal.debt if bal else None,
    )


@me.post(
    "/topups",
    response_model=TopupOut,
    status_code=status.HTTP_201_CREATED,
    summary="Tạo đơn nạp VNPay, trả URL thanh toán đã ký",
)
async def create_topup(
    session: SessionDep, user: Owner, body: TopupIn, request: Request
) -> TopupOut:
    ip = request.client.host if request.client else "127.0.0.1"
    async with session.begin():
        t = await payments.create_topup(session, user.id, body.amount, ip)
    return _topup_out(t.order, pay_url=t.pay_url)


@me.get("/topups/{order_id}", response_model=TopupOut, summary="Trạng thái đơn nạp của tôi")
async def get_topup(session: SessionDep, user: Owner, order_id: uuid.UUID) -> TopupOut:
    async with session.begin():
        o = await payments.order_for(session, user.id, order_id)
        bal = await service.balance_of(session, user.id) if o.status == "paid" else None
    return _topup_out(o, bal=bal)


@pay.get("/ipn", response_model=VnpayIpnOut, summary="IPN của VNPay: nơi duy nhất cộng tiền nạp")
async def vnpay_ipn(session: SessionDep, request: Request) -> VnpayIpnOut:
    params = dict(request.query_params)
    try:
        async with session.begin():
            code, message = await payments.handle_ipn(session, params)
    except Exception:  # VNPay cần JSON trả lời ngay cả khi ta lỗi.
        payments.log.exception("vnpay ipn failed")
        code, message = vnpay.IPN_ERROR
    return VnpayIpnOut(RspCode=code, Message=message)


@pay.get("/return", include_in_schema=False)
async def vnpay_return(session: SessionDep, request: Request) -> RedirectResponse:
    """Chỉ chuyển người dùng về màn Kết quả nạp tiền; không cộng tiền ở đây."""
    ref = request.query_params.get("vnp_TxnRef", "")
    async with session.begin():
        order = await payments.order_by_ref(session, ref)
    target = get_settings().topup_result_path
    if order is not None:
        target += f"?don={order.id}"
    return RedirectResponse(target, status_code=status.HTTP_303_SEE_OTHER)


@pay.get("/fake-pay", include_in_schema=False)
async def vnpay_fake_pay(
    session: SessionDep, request: Request, ket_qua: str = "ok"
) -> RedirectResponse:
    """Cổng VNPay giả (chỉ khi không có khóa sandbox): gọi IPN nội bộ rồi về return URL.

    `?ket_qua=huy` giả người dùng hủy thanh toán.
    """
    if not vnpay.gateway().fake:
        raise AppError("NOT_FOUND", "fake gateway disabled", status_code=404)
    params = dict(request.query_params)
    if not vnpay.verify(params, vnpay.FAKE_SECRET):
        raise AppError("VNPAY_BAD_SIGNATURE", "bad signature", status_code=400)
    reply = payments.fake_bank_reply(params, cancel=ket_qua == "huy")
    async with session.begin():
        await payments.handle_ipn(session, reply)
    query = "&".join(f"{k}={v}" for k, v in reply.items())
    return RedirectResponse(
        f"{payments.return_url()}?{query}", status_code=status.HTTP_303_SEE_OTHER
    )


@staff.post(
    "/renters/{renter_id}/wallet-adjustments",
    response_model=WalletTxnOut,
    status_code=status.HTTP_201_CREATED,
    summary="Nạp hoặc hoàn thủ công vào Ví Người thuê (lý do bắt buộc)",
)
async def adjust_wallet(
    session: SessionDep, user: WalletManager, renter_id: uuid.UUID, body: WalletAdjustmentIn
) -> WalletTxnOut:
    async with session.begin():
        t = await payments.adjust(
            session,
            user.id,
            renter_id,
            WalletTxnKind(body.kind),
            body.amount,
            body.reason,
            body.idempotency_key,
        )
    return txn_out(t)


@staff.get(
    "/renters/{renter_id}/transactions",
    response_model=WalletTxnPage,
    summary="Giao dịch ví của một Người thuê, mới nhất trước",
)
async def renter_transactions(
    session: SessionDep,
    _: WalletManager,
    renter_id: uuid.UUID,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=service.PAGE_MAX)] = service.PAGE_MAX,
) -> WalletTxnPage:
    async with session.begin():
        await payments.require_renter(session, renter_id)
    rows, total = await service.my_transactions(session, renter_id, page=page, page_size=page_size)
    codes = await service.trip_vehicle_codes(session, rows)
    return WalletTxnPage(
        items=[txn_out(t, codes.get(t.trip_id) if t.trip_id else None) for t in rows],
        total=total,
        page=page,
        page_size=page_size,
    )


# --- Khiếu nại (story 8.4) -------------------------------------------------------------------

Complainant = Annotated[CurrentUser, Depends(require(Perm.COMPLAINT_SUBMIT))]
Decider = Annotated[CurrentUser, Depends(require(Perm.COMPLAINT_DECIDE))]


def _complaint_out(c: Complaint) -> ComplaintOut:
    return ComplaintOut(
        id=c.id,
        trip_id=c.trip_id,
        content=c.content,
        requested_amount=c.requested_amount,
        status=c.status,
        refund_amount=c.refund_amount,
        created_at=c.created_at,
        decided_at=c.decided_at,
    )


def _staff_complaint(v: complaints.StaffComplaint) -> StaffComplaintOut:
    c, f = v.complaint, v.fare
    return StaffComplaintOut(
        id=c.id,
        trip_id=c.trip_id,
        renter_id=c.renter_id,
        renter_email=v.renter_email,
        renter_name=v.renter_name,
        vehicle_code=v.vehicle_code,
        content=c.content,
        requested_amount=c.requested_amount,
        ai_category=c.ai_category,
        ai_summary=c.ai_summary,
        category=c.category,
        status=c.status,
        refund_amount=c.refund_amount,
        decided_by=c.decided_by,
        decided_at=c.decided_at,
        internal_note=c.internal_note,
        created_at=c.created_at,
        trip_started_at=v.trip.started_at,
        trip_ended_at=v.trip.ended_at,
        actual_m=v.trip.actual_m,
        fare=FareBreakdownOut(
            unlock_fee=f.unlock_fee,
            minutes=f.minutes,
            minute_fee=f.minute_fee,
            billed_m=f.billed_m,
            distance_fee=f.distance_fee,
            total=f.total,
        )
        if f
        else None,
        refunded_for_trip=v.refunded,
        track=v.track,
    )


@me.post(
    "/complaints",
    response_model=ComplaintOut,
    status_code=status.HTTP_201_CREATED,
    summary="Khiếu nại Cước một Chuyến đã đi",
)
async def submit_complaint(
    body: ComplaintIn, session: SessionDep, user: Complainant
) -> ComplaintOut:
    return _complaint_out(
        await complaints.submit(session, user, body.trip_id, body.content, body.amount)
    )


@staff.get(
    "/complaints",
    response_model=list[StaffComplaintOut],
    summary="Khiếu nại, mới nhất trước; lọc theo trạng thái và loại",
)
async def list_complaints(
    session: SessionDep,
    _: Decider,
    status_: Annotated[ComplaintStatus | None, Query(alias="status")] = None,
    category: ComplaintCategory | None = None,
) -> list[StaffComplaintOut]:
    rows = await complaints.staff_list(session, status=status_, category=category)
    return [_staff_complaint(v) for v in rows]


@staff.get(
    "/complaints/{complaint_id}",
    response_model=StaffComplaintOut,
    summary="Chi tiết khiếu nại: Cước tách khoản, lộ trình Chuyến",
)
async def complaint_detail(
    complaint_id: uuid.UUID, session: SessionDep, _: Decider
) -> StaffComplaintOut:
    return _staff_complaint(await complaints.staff_detail(session, complaint_id))


@staff.patch(
    "/complaints/{complaint_id}", response_model=StaffComplaintOut, summary="Sửa loại khiếu nại"
)
async def recategorize_complaint(
    complaint_id: uuid.UUID, body: ComplaintCategoryIn, session: SessionDep, user: Decider
) -> StaffComplaintOut:
    return _staff_complaint(
        await complaints.recategorize(session, user, complaint_id, body.category)
    )


@staff.post(
    "/complaints/{complaint_id}/decision",
    response_model=StaffComplaintOut,
    summary="Chấp nhận (hoàn tiền) hoặc từ chối khiếu nại",
)
async def decide_complaint(
    complaint_id: uuid.UUID, body: ComplaintDecisionIn, session: SessionDep, user: Decider
) -> StaffComplaintOut:
    return _staff_complaint(
        await complaints.decide(
            session,
            user,
            complaint_id,
            accept=body.accept,
            refund_amount=body.refund_amount,
            internal_note=body.internal_note,
        )
    )
