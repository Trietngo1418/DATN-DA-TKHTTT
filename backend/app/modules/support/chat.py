"""Chatbot hỗ trợ Người thuê (story 9.8; FR-41, NFR-18, NFR-19, NFR-20; màn NT-24).

`POST /me/chat` lấy sẵn ở server giờ hiện tại, luật thuê, Bảng giá theo loại Người thuê, số dư Ví,
Nợ cước và vài Chuyến gần nhất của chính người hỏi, rồi gọi `LlmPort.chat` qua cổng AI (AD-20).
Không gửi mã người dùng, email hay dữ liệu của ai khác (`ChatContext`). Mỗi người bị giới hạn số câu
mỗi phút và mỗi ngày (`CHAT_DAILY_LIMIT`).

Chatbot không có công cụ ghi: endpoint chỉ đọc, không tạo Giao dịch, phiếu hay lệnh nào. Không lưu
cuộc trò chuyện; app giữ vài lượt gần nhất và gửi kèm. Lỗi AI hay quá 5 giây thì `reply = null`
để app hiện "chatbot tạm bận". Câu hỏi và câu trả lời không vào log ứng dụng: cổng AI chỉ log
meta (tác vụ, độ trễ, mã lỗi).
"""

import math
import time
import uuid
from collections import deque
from datetime import date
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import clock
from app.core.config import get_settings
from app.core.deps import SessionDep
from app.core.enums import RenterKind, VehicleType
from app.core.errors import AppError
from app.core.permissions import CurrentUser, Perm, require
from app.integrations.ai import get_llm
from app.integrations.ai.port import (
    ChatContext,
    ChatLink,
    ChatTurn,
    LlmPort,
    RentalRules,
    TariffLine,
    TripBrief,
)
from app.modules.catalog import service as catalog_service
from app.modules.catalog import settings as catalog_settings
from app.modules.fleet.models import Vehicle
from app.modules.trips import repo as trips_repo
from app.modules.wallet import service as wallet_service

me = APIRouter(prefix="/me", tags=["support"])
Chatter = Annotated[CurrentUser, Depends(require(Perm.CHATBOT))]
Llm = Annotated[LlmPort, Depends(get_llm)]

RECENT_TRIPS = 5
HISTORY_TURNS = 6
# Mỗi Người thuê tối đa 12 câu hỏi mỗi phút: mỗi câu là một lời gọi dịch vụ AI tính tiền.
RATE_LIMIT = 12
RATE_WINDOW_S = 60.0
TZ = ZoneInfo("Asia/Ho_Chi_Minh")

Question = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
TurnText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]


class ChatTurnIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    text: TurnText


class ChatIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Question
    history: list[ChatTurnIn] = Field(
        default_factory=list,
        max_length=20,
        description=f"Vài lượt gần nhất do app giữ; server chỉ dùng {HISTORY_TURNS} lượt cuối.",
    )


class ChatOut(BaseModel):
    reply: str | None = Field(
        description='Câu trả lời; null khi AI lỗi hoặc quá 5 giây (app hiện "chatbot tạm bận").'
    )
    link: ChatLink = Field(description="Lối mở màn đi kèm câu trả lời; `none` khi không cần.")


_recent: dict[uuid.UUID, deque[float]] = {}
_daily: dict[uuid.UUID, tuple[date, int]] = {}


def _check_limits(user_id: uuid.UUID) -> None:
    """Chặn hỏi dồn (mỗi phút) và hỏi quá nhiều (mỗi ngày). Đếm trong bộ nhớ của tiến trình."""
    today = clock.now().astimezone(TZ).date()
    day, used = _daily.get(user_id, (today, 0))
    if day != today:
        used = 0
    limit = get_settings().chat_daily_limit
    if used >= limit:
        raise AppError(
            "CHAT_DAILY_LIMITED",
            "daily chat quota reached",
            status_code=429,
            details={"limit": limit},
        )
    if not _allow(user_id):
        raise AppError("CHAT_RATE_LIMITED", "too many chat messages", status_code=429)
    _daily[user_id] = (today, used + 1)


def _allow(user_id: uuid.UUID) -> bool:
    now = time.monotonic()
    q = _recent.setdefault(user_id, deque())
    while q and now - q[0] >= RATE_WINDOW_S:
        q.popleft()
    if len(q) >= RATE_LIMIT:
        return False
    q.append(now)
    return True


def reset_rate_limit() -> None:
    _recent.clear()
    _daily.clear()


async def build_context(session: AsyncSession, user: CurrentUser) -> ChatContext:
    """Số liệu của chính người đang chat; không có mã người dùng hay email."""
    kind = RenterKind(user.renter_kind or RenterKind.STUDENT)
    bal = await wallet_service.balance_of(session, user.id)
    tariffs = [
        TariffLine(
            vehicle_type=VehicleType(t.vehicle_type),
            unlock_fee=t.unlock_fee,
            per_minute=t.per_minute,
            per_km=t.per_km,
        )
        for t in await catalog_service.current_tariffs(session, clock.now())
        if t.renter_kind == kind.value
    ]
    trips, _ = await trips_repo.list_trips(session, user.id, offset=0, limit=RECENT_TRIPS)
    names = await catalog_service.station_names(session) if trips else {}
    recent = []
    for t in trips:
        v = await session.get(Vehicle, t.vehicle_id)
        assert v is not None and t.ended_at is not None
        minutes = t.billed_minutes
        if minutes is None:
            minutes = math.ceil((t.ended_at - t.started_at).total_seconds() / 60)
        recent.append(
            TripBrief(
                started_at=t.started_at,
                minutes=minutes,
                distance_m=t.billed_m if t.billed_m is not None else t.actual_m,
                fare=t.fare or 0,
                vehicle_code=v.code,
                vehicle_type=VehicleType(v.vehicle_type),
                to_station=names.get(str(t.end_station_id)) if t.end_station_id else None,
            )
        )
    s = get_settings()
    rules = RentalRules(
        min_unlock_balance=s.min_unlock_balance,
        low_battery_pct=s.low_battery_pct,
        reservation_hold_minutes=await catalog_settings.get(session, "reservation_hold_minutes"),
    )
    return ChatContext(
        now=clock.now(),
        renter_kind=kind,
        balance=bal.balance,
        debt=bal.debt,
        rules=rules,
        tariffs=tariffs,
        recent_trips=recent,
    )


@me.post(
    "/chat",
    response_model=ChatOut,
    summary="Hỏi chatbot hỗ trợ",
    description=(
        "Trả lời về giá, cách thuê, trả xe, số dư, Nợ cước và Chuyến gần đây của chính người "
        "hỏi. Chỉ đọc, không tạo Giao dịch hay phiếu. `reply = null` khi AI lỗi hoặc quá 5 giây. "
        "Quá 12 câu mỗi phút thì 429 `CHAT_RATE_LIMITED`, quá số câu mỗi ngày "
        "(`CHAT_DAILY_LIMIT`) thì 429 `CHAT_DAILY_LIMITED`."
    ),
)
async def chat(body: ChatIn, session: SessionDep, user: Chatter, llm: Llm) -> ChatOut:
    _check_limits(user.id)
    # Đọc xong thì trả kết nối CSDL trước khi chờ dịch vụ AI (tới 5 giây).
    async with session.begin():
        context = await build_context(session, user)
    history = [ChatTurn(role=t.role, text=t.text) for t in body.history[-HISTORY_TURNS:]]
    answer = await llm.chat(body.message, context, history)
    return ChatOut(reply=answer.text, link=answer.link)
