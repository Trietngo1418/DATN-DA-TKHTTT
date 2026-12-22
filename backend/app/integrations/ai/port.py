"""Cổng mô hình ngôn ngữ (AD-20): năm hàm, timeout riêng, kết quả dự phòng khi lỗi.

Tính năng AI chỉ gọi qua `LlmPort`. Adapter Anthropic và `FakeLlm` cùng kế thừa `GuardedLlm`,
nên timeout, bắt lỗi và kết quả dự phòng nằm một chỗ, theo bảng "Gọi mô hình ngôn ngữ" của spine:

- `chat`, 5 giây: không có câu trả lời, giao diện hiện "chatbot tạm bận";
- `classify_damage_photo`, 10 giây: chưa phân loại (`category` rỗng), Xe chưa bị chặn;
- `check_return_photo`, 10 giây: `verdict = "error"`, coi như đạt, không gắn Cờ vi phạm;
- `check_helmet_photo`, 10 giây: `verdict = "error"`, chưa xác nhận, vẫn chặn mở khóa;
- `triage_complaint`, 10 giây: loại `unclassified`, không có tóm tắt.

Dự phòng áp dụng khi lỗi mạng, quá hạn, sai schema hoặc model từ chối (`refusal`).

Mỗi lời gọi ghi một dòng log: hàm, nhà cung cấp, model, phiên bản prompt, độ trễ, mã lỗi.
Không ghi nội dung câu hỏi, câu trả lời, khiếu nại hay ảnh.
"""

import asyncio
import logging
import time
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from typing import Annotated, Any, Literal, Protocol
from zoneinfo import ZoneInfo

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, ValidationError, field_validator

from app.core.enums import (
    ComplaintCategory,
    DamageCategory,
    DamageSeverity,
    RenterKind,
    VehicleType,
)
from app.integrations.ai.prompts import Prompt, load_prompt

log = logging.getLogger("app.ai")

Task = Literal[
    "chat",
    "classify_damage_photo",
    "check_return_photo",
    "check_helmet_photo",
    "triage_complaint",
]
TASKS: tuple[Task, ...] = (
    "chat",
    "classify_damage_photo",
    "check_return_photo",
    "check_helmet_photo",
    "triage_complaint",
)
SIM_RETURN_PROMPT = "check_return_photo_sim"
TIMEOUTS: dict[Task, float] = {
    "chat": 5.0,
    "classify_damage_photo": 10.0,
    "check_return_photo": 10.0,
    "check_helmet_photo": 10.0,
    "triage_complaint": 10.0,
}

AiErrorCode = Literal["timeout", "refusal", "bad_output", "api_error"]


class AiFailure(Exception):
    """Adapter báo lời gọi hỏng; `GuardedLlm` đổi thành kết quả dự phòng."""

    def __init__(self, code: AiErrorCode, detail: str = "") -> None:
        super().__init__(f"{code}: {detail}" if detail else code)
        self.code: AiErrorCode = code
        self.detail = detail


# ---------- Đầu vào ----------

ImageType = Literal["image/jpeg", "image/png", "image/webp", "image/gif"]


class Photo(BaseModel):
    """Ảnh người dùng gửi. `filename` là tên tệp gốc; `FakeLlm` đọc nhãn từ tên này."""

    filename: str
    media_type: ImageType
    data: bytes


# CSDL giữ giờ UTC; model đọc JSON theo mặt chữ nên mọi mốc gửi đi phải là giờ Việt Nam.
LocalTime = Annotated[
    datetime, AfterValidator(lambda at: at.astimezone(ZoneInfo("Asia/Ho_Chi_Minh")))
]


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str


class TariffLine(BaseModel):
    vehicle_type: VehicleType
    unlock_fee: int
    per_minute: int
    per_km: int


class TripBrief(BaseModel):
    started_at: LocalTime
    minutes: int
    distance_m: int
    fare: int
    vehicle_code: str
    vehicle_type: VehicleType
    from_station: str | None = None
    to_station: str | None = None


class RentalRules(BaseModel):
    """Luật thuê đang áp dụng, cùng nguồn với `/public/rules`; prompt không viết cứng số nào."""

    min_unlock_balance: int
    low_battery_pct: int
    reservation_hold_minutes: int


class ChatContext(BaseModel):
    """Số liệu server lấy sẵn của chính người đang chat (AD-20, NFR-19).

    Không có mã người dùng, email hay dữ liệu của ai khác; chatbot không có công cụ ghi.
    """

    now: LocalTime
    renter_kind: RenterKind
    balance: int
    debt: int
    rules: RentalRules
    tariffs: list[TariffLine] = Field(default_factory=list)
    recent_trips: list[TripBrief] = Field(default_factory=list)


class DamageNote(BaseModel):
    """Báo hỏng gửi trong Chuyến, kèm theo dữ liệu Chuyến khi phân loại khiếu nại."""

    created_at: LocalTime
    description: str
    category: DamageCategory | None = None


class TripFacts(BaseModel):
    """Dữ liệu của đúng Chuyến bị khiếu nại (FR-50); không gửi gì của Chuyến khác."""

    vehicle_type: VehicleType
    started_at: LocalTime
    ended_at: LocalTime
    minutes: int
    distance_m: int
    fare: int
    damage_reports: list[DamageNote] = Field(default_factory=list)
    off_route: bool | None = None
    estimated_fare: int | None = None


# ---------- Đầu ra của model (JSON schema gửi kèm lời gọi) ----------


class ChatLink(StrEnum):
    """Lối mở màn chatbot gợi ý kèm câu trả lời (story 9.8 nối sang route của app)."""

    NONE = "none"
    DAMAGE_REPORT = "damage_report"
    TARIFFS = "tariffs"
    WALLET = "wallet"
    TRIPS = "trips"
    MAP = "map"


class _Out(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ChatOut(_Out):
    reply: str = Field(min_length=1, max_length=1500)
    link: ChatLink


class DamageOut(_Out):
    category: DamageCategory
    severity: DamageSeverity
    reason: str = Field(max_length=500)


class ReturnOut(_Out):
    parked_ok: bool
    reason: str = Field(max_length=500)


class HelmetOut(_Out):
    helmet_on: bool
    reason: str = Field(max_length=500)


class ComplaintOut(_Out):
    category: ComplaintCategory
    summary: str = Field(min_length=1, max_length=800)

    @field_validator("category")
    @classmethod
    def _not_unclassified(cls, value: ComplaintCategory) -> ComplaintCategory:
        # `unclassified` dành cho khi AI lỗi, model không được tự chọn.
        if value is ComplaintCategory.UNCLASSIFIED:
            raise ValueError("unclassified chỉ dùng khi AI lỗi")
        return value


def _obj(**props: dict[str, Any]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": props,
        "required": list(props),
        "additionalProperties": False,
    }


def _enum(values: Sequence[StrEnum]) -> dict[str, Any]:
    return {"type": "string", "enum": [v.value for v in values]}


_STR: dict[str, Any] = {"type": "string"}
_BOOL: dict[str, Any] = {"type": "boolean"}

# Danh sách loại lấy từ core/enums.py (AD-33): đổi enum là schema đổi theo.
OUTPUT_SCHEMAS: dict[Task, dict[str, Any]] = {
    "chat": _obj(reply=_STR, link=_enum(list(ChatLink))),
    "classify_damage_photo": _obj(
        category=_enum(list(DamageCategory)), severity=_enum(list(DamageSeverity)), reason=_STR
    ),
    "check_return_photo": _obj(parked_ok=_BOOL, reason=_STR),
    "check_helmet_photo": _obj(helmet_on=_BOOL, reason=_STR),
    "triage_complaint": _obj(
        category=_enum([c for c in ComplaintCategory if c is not ComplaintCategory.UNCLASSIFIED]),
        summary=_STR,
    ),
}
OUTPUT_MODELS: dict[Task, type[_Out]] = {
    "chat": ChatOut,
    "classify_damage_photo": DamageOut,
    "check_return_photo": ReturnOut,
    "check_helmet_photo": HelmetOut,
    "triage_complaint": ComplaintOut,
}


# ---------- Kết quả trả cho tính năng ----------


class AiMeta(BaseModel):
    """Ghi kèm mọi kết quả: ai trả lời, prompt phiên bản nào, mất bao lâu, lỗi gì."""

    task: Task
    provider: str
    model: str
    prompt_version: int
    # Tên prompt khi khác tên hàm (ảnh chụp trong màn lái xe dùng `check_return_photo_sim`).
    prompt: str | None = None
    latency_ms: int
    error: AiErrorCode | None = None

    @property
    def ok(self) -> bool:
        return self.error is None


class ChatReply(BaseModel):
    """`text` rỗng nghĩa là lỗi hoặc quá 5 giây: giao diện hiện "chatbot tạm bận"."""

    text: str | None
    link: ChatLink = ChatLink.NONE
    meta: AiMeta


class DamageVerdict(BaseModel):
    """`category` rỗng nghĩa là "chưa phân loại"."""

    category: DamageCategory | None
    severity: DamageSeverity | None
    reason: str | None
    meta: AiMeta


PhotoVerdictValue = Literal["pass", "fail", "error"]


class PhotoVerdict(BaseModel):
    """Chấm Ảnh trả xe hoặc Ảnh đội mũ. `error`: AI lỗi hoặc quá hạn."""

    verdict: PhotoVerdictValue
    reason: str | None
    meta: AiMeta

    @property
    def return_counts_as_pass(self) -> bool:
        # Ảnh trả xe: AI lỗi thì coi như đạt, không gắn Cờ vi phạm (FR-47).
        return self.verdict != "fail"

    @property
    def helmet_allows_unlock(self) -> bool:
        # Ảnh đội mũ: chỉ "pass" mới mở khóa; AI lỗi vẫn chặn, mời chụp lại (FR-48).
        return self.verdict == "pass"


class ComplaintTriage(BaseModel):
    """AI lỗi thì loại `unclassified`, không có tóm tắt."""

    category: ComplaintCategory
    summary: str | None
    meta: AiMeta


# ---------- Cổng ----------


class LlmPort(Protocol):
    provider: str
    model: str

    async def chat(
        self, question: str, context: ChatContext, history: Sequence[ChatTurn] = ()
    ) -> ChatReply: ...

    async def classify_damage_photo(
        self, photo: Photo, description: str | None = None
    ) -> DamageVerdict: ...

    async def check_return_photo(self, photo: Photo, simulated: bool = False) -> PhotoVerdict: ...

    async def check_helmet_photo(self, photo: Photo) -> PhotoVerdict: ...

    async def triage_complaint(self, content: str, trip: TripFacts) -> ComplaintTriage: ...


@dataclass(frozen=True)
class ChatRequest:
    question: str
    context: ChatContext
    history: list[ChatTurn] = field(default_factory=list)


@dataclass(frozen=True)
class PhotoRequest:
    photo: Photo
    description: str | None = None


@dataclass(frozen=True)
class ComplaintRequest:
    content: str
    trip: TripFacts


Request = ChatRequest | PhotoRequest | ComplaintRequest


class GuardedLlm:
    """Khung chung của mọi adapter: timeout, bắt lỗi, kiểm schema, log, kết quả dự phòng.

    Lớp con chỉ cài `_call`, trả dict JSON đúng `OUTPUT_SCHEMAS[task]` hoặc ném `AiFailure`.
    """

    provider = "base"
    model = ""

    def __init__(self, timeouts: Mapping[Task, float] | None = None) -> None:
        self.timeouts: dict[Task, float] = {**TIMEOUTS, **(timeouts or {})}

    def model_for(self, task: Task) -> str:
        """Model của một hàm; adapter có model riêng cho từng hàm thì cài lại."""
        return self.model

    async def _call(self, task: Task, prompt: Prompt, request: Request) -> dict[str, Any]:
        raise NotImplementedError

    async def _guard(
        self, task: Task, request: Request, prompt_name: str | None = None
    ) -> tuple[Any, AiMeta]:
        prompt = load_prompt(prompt_name or task)
        started = time.perf_counter()
        out: _Out | None = None
        error: AiErrorCode | None = None
        try:
            async with asyncio.timeout(self.timeouts[task]):
                raw = await self._call(task, prompt, request)
            out = OUTPUT_MODELS[task].model_validate(raw)
        except AiFailure as e:
            error = e.code
        except TimeoutError:
            error = "timeout"
        except ValidationError:
            error = "bad_output"
        except Exception as e:  # lỗi mạng, SDK hay lỗi lập trình của adapter: vẫn trả dự phòng
            log.warning("ai_call_exception", extra={"task": task, "exc_type": type(e).__name__})
            error = "api_error"
        meta = AiMeta(
            task=task,
            provider=self.provider,
            model=self.model_for(task),
            prompt_version=prompt.version,
            prompt=prompt_name,
            latency_ms=round((time.perf_counter() - started) * 1000),
            error=error,
        )
        log.info("ai_call", extra=meta.model_dump())
        return out, meta

    async def chat(
        self, question: str, context: ChatContext, history: Sequence[ChatTurn] = ()
    ) -> ChatReply:
        out, meta = await self._guard("chat", ChatRequest(question, context, list(history)))
        if out is None:
            return ChatReply(text=None, meta=meta)
        return ChatReply(text=out.reply, link=out.link, meta=meta)

    async def classify_damage_photo(
        self, photo: Photo, description: str | None = None
    ) -> DamageVerdict:
        out, meta = await self._guard("classify_damage_photo", PhotoRequest(photo, description))
        if out is None:
            return DamageVerdict(category=None, severity=None, reason=None, meta=meta)
        return DamageVerdict(
            category=out.category, severity=out.severity, reason=out.reason, meta=meta
        )

    async def check_return_photo(self, photo: Photo, simulated: bool = False) -> PhotoVerdict:
        """`simulated`: ảnh chụp trong cảnh 3D của màn lái xe, chấm theo prompt riêng."""
        out, meta = await self._guard(
            "check_return_photo", PhotoRequest(photo), SIM_RETURN_PROMPT if simulated else None
        )
        if out is None:
            return PhotoVerdict(verdict="error", reason=None, meta=meta)
        verdict = "pass" if out.parked_ok else "fail"
        return PhotoVerdict(verdict=verdict, reason=out.reason, meta=meta)

    async def check_helmet_photo(self, photo: Photo) -> PhotoVerdict:
        out, meta = await self._guard("check_helmet_photo", PhotoRequest(photo))
        if out is None:
            return PhotoVerdict(verdict="error", reason=None, meta=meta)
        verdict = "pass" if out.helmet_on else "fail"
        return PhotoVerdict(verdict=verdict, reason=out.reason, meta=meta)

    async def triage_complaint(self, content: str, trip: TripFacts) -> ComplaintTriage:
        out, meta = await self._guard("triage_complaint", ComplaintRequest(content, trip))
        if out is None:
            return ComplaintTriage(category=ComplaintCategory.UNCLASSIFIED, summary=None, meta=meta)
        return ComplaintTriage(category=out.category, summary=out.summary, meta=meta)
