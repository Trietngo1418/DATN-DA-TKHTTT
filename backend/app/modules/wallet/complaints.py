"""Khiếu nại Cước và quyết định hoàn tiền (story 8.4; FR-21, FR-34, AD-12, AD-17, AD-21, AD-33).

- Người thuê gửi khiếu nại cho Chuyến đã kết thúc của mình, mỗi Chuyến tối đa một khiếu nại chờ.
  Lưu xong phát `wallet.complaint_submitted` (sự kiện nội bộ) để AI phân loại nền (story 9.9).
- Quản trị viên chấp nhận (hoàn một phần hoặc toàn bộ) hoặc từ chối. Hoàn qua `apply_txn` khóa
  `complaint:<id>`, trả Nợ cước trước; tổng hoàn của Chuyến không vượt Cước (422). Mọi quyết định
  ghi nhật ký thao tác và gửi thông báo `complaint_result`.
"""

import uuid
from dataclasses import dataclass

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import audit, clock, events
from app.core.enums import (
    ComplaintCategory,
    ComplaintStatus,
    NotificationKind,
    WalletTxnKind,
)
from app.core.errors import AppError
from app.core.permissions import CurrentUser
from app.modules.catalog.models import Tariff
from app.modules.catalog.pricing import Fare, compute_fare
from app.modules.fleet import positions
from app.modules.fleet.models import Vehicle
from app.modules.support import cases
from app.modules.support import service as support
from app.modules.trips.models import Trip
from app.modules.wallet import service
from app.modules.wallet.models import Complaint, WalletTxn

REFUND_KINDS = (WalletTxnKind.REFUND.value, WalletTxnKind.MANUAL_REFUND.value)
LIST_MAX = 100


class ComplaintSubmitted(BaseModel):
    """Sự kiện nội bộ (không qua SSE): khiếu nại vừa lưu, chờ AI phân loại."""

    id: uuid.UUID
    trip_id: uuid.UUID


async def _vehicle_code(session: AsyncSession, vehicle_id: uuid.UUID) -> str:
    return await session.scalar(select(Vehicle.code).where(Vehicle.id == vehicle_id)) or ""


async def refunded_for_trip(session: AsyncSession, trip_id: uuid.UUID) -> int:
    q = select(func.coalesce(func.sum(WalletTxn.amount), 0)).where(
        WalletTxn.trip_id == trip_id, WalletTxn.kind.in_(REFUND_KINDS)
    )
    return int((await session.execute(q)).scalar_one())


# --- Người thuê ------------------------------------------------------------------------------


async def submit(
    session: AsyncSession, user: CurrentUser, trip_id: uuid.UUID, content: str, amount: int
) -> Complaint:
    async with session.begin():
        trip = await session.get(Trip, trip_id)
        if trip is None:
            raise AppError("TRIP_NOT_FOUND", "trip not found", status_code=404)
        if trip.renter_id != user.id:
            raise AppError("FORBIDDEN", "not your trip", status_code=403)
        if trip.ended_at is None or trip.fare is None:
            raise AppError("TRIP_NOT_ENDED", "trip is still open", status_code=409)
        if amount > trip.fare:
            raise AppError(
                "REFUND_EXCEEDS_FARE",
                "requested refund exceeds the trip fare",
                status_code=422,
                details={
                    "fare": trip.fare,
                    "fields": [{"loc": ["body", "amount"], "type": "refund_exceeds_fare"}],
                },
            )
        row = Complaint(
            trip_id=trip.id,
            renter_id=user.id,
            content=content.strip(),
            requested_amount=amount,
            ai_category=ComplaintCategory.UNCLASSIFIED.value,
            category=ComplaintCategory.UNCLASSIFIED.value,
            status=ComplaintStatus.PENDING.value,
            created_at=clock.now(),
        )
        try:
            async with session.begin_nested():
                session.add(row)
                await session.flush()
        except IntegrityError:
            raise AppError(
                "COMPLAINT_PENDING", "this trip already has a pending complaint", status_code=409
            ) from None
        events.emit(
            session,
            events.Event(
                "wallet.complaint_submitted", ComplaintSubmitted(id=row.id, trip_id=trip.id)
            ),
        )
        return row


async def _case(session: AsyncSession, c: Complaint) -> cases.Case:
    trip = await session.get(Trip, c.trip_id)
    code = await _vehicle_code(session, trip.vehicle_id) if trip else ""
    result: dict[str, object] = {"requested_amount": c.requested_amount}
    if c.status == ComplaintStatus.ACCEPTED.value:
        result["refund_amount"] = c.refund_amount or 0
    if c.decided_at is not None:
        result["decided_at"] = c.decided_at.isoformat()
    return cases.Case(
        kind="complaint",
        id=c.id,
        created_at=c.created_at,
        status=c.status,
        vehicle_code=code,
        content=c.content,
        result=result,
        trip_id=c.trip_id,
    )


async def _list_cases(session: AsyncSession, renter_id: uuid.UUID) -> list[cases.Case]:
    rows = await session.execute(
        select(Complaint)
        .where(Complaint.renter_id == renter_id)
        .order_by(Complaint.created_at.desc())
        .limit(LIST_MAX)
    )
    return [await _case(session, c) for c in rows.scalars()]


async def _get_case(
    session: AsyncSession, case_id: uuid.UUID
) -> tuple[uuid.UUID, cases.Case] | None:
    c = await session.get(Complaint, case_id)
    return None if c is None else (c.renter_id, await _case(session, c))


cases.register_case_source("complaint", _list_cases, _get_case)


# --- Quản trị viên ---------------------------------------------------------------------------


@dataclass(frozen=True, slots=True)
class StaffComplaint:
    complaint: Complaint
    renter_email: str
    renter_name: str | None
    vehicle_code: str
    trip: Trip
    fare: Fare | None
    refunded: int
    track: list[tuple[float, float]]


async def _staff_view(session: AsyncSession, c: Complaint, *, with_track: bool) -> StaffComplaint:
    from app.modules.accounts.models import UserAccount

    trip = await session.get(Trip, c.trip_id)
    assert trip is not None
    who = (
        await session.execute(
            select(UserAccount.email, UserAccount.full_name).where(UserAccount.id == c.renter_id)
        )
    ).first()
    email, name = (who[0], who[1]) if who else (None, None)
    fare = None
    if trip.ended_at is not None and trip.billed_m is not None:
        tariff = await session.get(Tariff, trip.tariff_id)
        assert tariff is not None
        seconds = max(0, int((trip.ended_at - trip.started_at).total_seconds()))
        fare = compute_fare(tariff, seconds, trip.billed_m)
    track: list[tuple[float, float]] = []
    if with_track and trip.ended_at is not None:
        track = await positions.track(
            session, trip.vehicle_id, trip.started_at, trip.ended_at, seeded=trip.is_seed
        )
    return StaffComplaint(
        complaint=c,
        renter_email=email or "",
        renter_name=(name or "").strip() or None,
        vehicle_code=await _vehicle_code(session, trip.vehicle_id),
        trip=trip,
        fare=fare,
        refunded=await refunded_for_trip(session, trip.id),
        track=track,
    )


async def staff_list(
    session: AsyncSession, *, status: ComplaintStatus | None, category: ComplaintCategory | None
) -> list[StaffComplaint]:
    async with session.begin():
        q = select(Complaint).order_by(Complaint.created_at.desc()).limit(LIST_MAX)
        if status is not None:
            q = q.where(Complaint.status == status.value)
        if category is not None:
            q = q.where(Complaint.category == category.value)
        rows = list((await session.execute(q)).scalars())
        return [await _staff_view(session, c, with_track=False) for c in rows]


async def _get(session: AsyncSession, complaint_id: uuid.UUID, *, lock: bool = False) -> Complaint:
    c = await session.get(Complaint, complaint_id, with_for_update=lock)
    if c is None:
        raise AppError("COMPLAINT_NOT_FOUND", "complaint not found", status_code=404)
    return c


async def staff_detail(session: AsyncSession, complaint_id: uuid.UUID) -> StaffComplaint:
    async with session.begin():
        return await _staff_view(session, await _get(session, complaint_id), with_track=True)


async def recategorize(
    session: AsyncSession, actor: CurrentUser, complaint_id: uuid.UUID, category: ComplaintCategory
) -> StaffComplaint:
    async with session.begin():
        c = await _get(session, complaint_id, lock=True)
        old = c.category
        c.category = category.value
        await session.flush()
        await audit.record(
            session,
            actor.id,
            "complaint.recategorize",
            "complaint",
            c.id,
            {"category": old},
            {"category": c.category},
        )
        return await _staff_view(session, c, with_track=False)


async def decide(
    session: AsyncSession,
    actor: CurrentUser,
    complaint_id: uuid.UUID,
    *,
    accept: bool,
    refund_amount: int,
    internal_note: str | None,
) -> StaffComplaint:
    async with session.begin():
        c = await _get(session, complaint_id, lock=True)
        if c.status != ComplaintStatus.PENDING.value:
            raise AppError(
                "COMPLAINT_DECIDED",
                "complaint already decided",
                status_code=409,
                details={"status": c.status},
            )
        trip = await session.get(Trip, c.trip_id)
        assert trip is not None and trip.fare is not None
        now = clock.now()
        if accept:
            if refund_amount <= 0:
                raise AppError(
                    "REFUND_AMOUNT_INVALID",
                    "refund must be positive when accepting",
                    status_code=422,
                    details={
                        "fields": [
                            {"loc": ["body", "refund_amount"], "type": "refund_amount_invalid"}
                        ]
                    },
                )
            refunded = await refunded_for_trip(session, trip.id)
            if refunded + refund_amount > trip.fare:
                raise AppError(
                    "REFUND_EXCEEDS_FARE",
                    "total refunds would exceed the trip fare",
                    status_code=422,
                    details={
                        "fare": trip.fare,
                        "refunded": refunded,
                        "fields": [
                            {"loc": ["body", "refund_amount"], "type": "refund_exceeds_fare"}
                        ],
                    },
                )
            await service.apply_txn(
                session,
                c.renter_id,
                WalletTxnKind.REFUND,
                refund_amount,
                f"complaint:{c.id}",
                reason="Hoàn tiền khiếu nại",
                actor_id=actor.id,
                trip_id=trip.id,
                complaint_id=c.id,
            )
            c.status = ComplaintStatus.ACCEPTED.value
            c.refund_amount = refund_amount
        else:
            c.status = ComplaintStatus.REJECTED.value
            c.refund_amount = 0
        c.decided_by = actor.id
        c.decided_at = now
        c.internal_note = internal_note or c.internal_note
        await session.flush()
        await audit.record(
            session,
            actor.id,
            "complaint.decide",
            "complaint",
            c.id,
            {"status": ComplaintStatus.PENDING.value},
            {"status": c.status, "refund_amount": c.refund_amount},
        )
        await support.notify(
            session,
            NotificationKind.COMPLAINT_RESULT,
            c.renter_id,
            f"complaint:{c.id}",
            {
                "complaint_id": str(c.id),
                "trip_id": str(trip.id),
                "accepted": accept,
                "refund_amount": c.refund_amount,
            },
        )
        return await _staff_view(session, c, with_track=False)
