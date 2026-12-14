"""`FakeLlm`: bản giả tất định của `LlmPort`, không cần mạng hay khóa API (AD-20).

Dùng trong kiểm thử và khi demo mất mạng (`AI_PROVIDER=fake`, hoặc `auto` mà chưa có khóa).

Ảnh chấm theo tên tệp (bỏ dấu, chữ thường, tách theo ký tự không phải chữ số):
- Báo hỏng: loại lỗi theo từ khóa (`tire`/`lop`, `brake`/`phanh`, `handlebar`/`ghidong`,
  `chain`/`pedal`/`xich`, `broken`/`gay`/`nut`, còn lại `other`); `major`/`nang` là mức nặng.
- Ảnh trả xe: `fail`/`nghieng`/`khongdat` là không đạt, còn lại đạt.
- Ảnh đội mũ: `no`/`khongmu` là không đội mũ, còn lại có mũ.
- Mọi ảnh: `error`/`loi` giả lỗi dịch vụ; `slow`/`cham` giả quá hạn (chờ lâu hơn timeout).

Khiếu nại: trùng nội dung một mẫu đã gán nhãn trong `tests/fixtures/ai/complaints.json` thì
trả đúng nhãn đó, còn lại đoán theo từ khóa. Tóm tắt chỉ dùng số của dữ liệu Chuyến.
Chatbot: trả lời theo từ khóa từ `ChatContext`, từ chối câu hỏi về người khác.

Mọi lời gọi được ghi vào `calls` để kiểm thử xem dữ liệu nào đã "gửi" cho dịch vụ AI.
"""

import asyncio
import json
import re
import unicodedata
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.core.enums import ComplaintCategory, DamageCategory, DamageSeverity, VehicleType
from app.integrations.ai.port import (
    AiFailure,
    ChatContext,
    ChatLink,
    ChatRequest,
    ComplaintRequest,
    GuardedLlm,
    PhotoRequest,
    Request,
    Task,
    TripFacts,
)
from app.integrations.ai.prompts import Prompt

# backend/app/integrations/ai/fake.py -> parents[3] là backend/.
COMPLAINT_SAMPLES = Path(__file__).resolve().parents[3] / "tests/fixtures/ai/complaints.json"

_DAMAGE_WORDS: list[tuple[DamageCategory, set[str]]] = [
    (DamageCategory.TIRE, {"tire", "lop", "xep", "thung"}),
    (DamageCategory.BRAKE, {"brake", "phanh"}),
    (DamageCategory.HANDLEBAR, {"handlebar", "ghidong", "tailai"}),
    (DamageCategory.CHAIN_PEDAL, {"chain", "pedal", "xich", "bandap"}),
    (DamageCategory.BROKEN, {"broken", "gay", "nut", "vo"}),
]
_MAJOR_WORDS = {"major", "nang"}
_RETURN_FAIL_WORDS = {"fail", "nghieng", "khongdat"}
_HELMET_FAIL_WORDS = {"no", "khongmu", "nohelmet"}
_ERROR_WORDS = {"error", "loi"}
_SLOW_WORDS = {"slow", "cham"}

# Thứ tự quan trọng: luật đầu tiên khớp thắng.
_COMPLAINT_RULES: list[tuple[ComplaintCategory, tuple[str, ...]]] = [
    (ComplaintCategory.DOUBLE_CHARGE, ("hai lần", "2 lần", "trùng", "trừ thêm một lần")),
    (
        ComplaintCategory.CANNOT_END,
        ("không kết thúc", "không khóa được", "không cho trả", "không trả xe được", "không khóa"),
    ),
    (
        ComplaintCategory.BROKEN_MID_TRIP,
        ("hỏng", "phanh", "xẹp", "tuột xích", "hết pin", "dắt", "đứt"),
    ),
    (ComplaintCategory.GPS_ROUTE, ("gps", "lộ trình", "quãng đường", " km", "đường đi", "định vị")),
    (ComplaintCategory.WRONG_TIME, ("thời gian", "phút", "giờ", "tính lâu", "lâu hơn")),
]

_OTHER_PEOPLE = (
    "người khác",
    "bạn tôi",
    "bạn của tôi",
    "bạn của mình",
    "bạn mình",
    "của anh ",
    "của chị ",
    "của em ",
    "bạn ấy",
    "mssv",
    "mã số sinh viên",
    "tài khoản khác",
)

_TYPE_NAMES = {
    VehicleType.E_SCOOTER: "scooter điện",
    VehicleType.E_BIKE: "xe đạp điện",
    VehicleType.BIKE: "xe đạp",
}


def ascii_tokens(name: str) -> set[str]:
    """Tách tên tệp thành từ không dấu, chữ thường: "Lốp_xẹp-01.JPG" → {lop, xep, 01, jpg}."""
    stem = name.rsplit("/", 1)[-1]
    flat = unicodedata.normalize("NFD", stem.replace("đ", "d").replace("Đ", "D"))
    flat = "".join(c for c in flat if unicodedata.category(c) != "Mn").lower()
    return {t for t in re.split(r"[^a-z0-9]+", flat) if t}


def vnd(amount: int) -> str:
    """12500 → "12.500đ"."""
    return f"{amount:,}".replace(",", ".") + "đ"


def km(meters: int) -> str:
    """2400 → "2,4 km"."""
    return f"{meters / 1000:.1f}".replace(".", ",") + " km"


def _norm(text: str) -> str:
    return " ".join(text.lower().split())


@lru_cache
def complaint_labels(path: Path = COMPLAINT_SAMPLES) -> dict[str, ComplaintCategory]:
    """Nhãn của bộ khiếu nại mẫu theo nội dung; không có tệp (image Docker) thì rỗng."""
    if not path.is_file():
        return {}
    samples = json.loads(path.read_text(encoding="utf-8"))
    return {_norm(s["content"]): ComplaintCategory(s["label"]) for s in samples}


def guess_complaint(content: str) -> ComplaintCategory:
    text = " " + content.lower() + " "
    for category, words in _COMPLAINT_RULES:
        if any(w in text for w in words):
            return category
    return ComplaintCategory.OTHER


def summarize(content: str, trip: TripFacts) -> str:
    """Tóm tắt 1–2 câu, mọi số lấy từ dữ liệu Chuyến.

    Không chép lại lời khiếu nại: màn quản trị đã hiện nguyên văn ngay trên khối AI. Chữ hiện cho
    người đọc nên thuật ngữ viết thường giữa câu ("cước", "chuyến"), không viết hoa kiểu PRD.
    """
    del content  # bản giả không diễn giải được lời khiếu nại; chỉ tóm dữ liệu Chuyến
    parts = [
        f"Chuyến {_TYPE_NAMES[trip.vehicle_type]} kéo dài {trip.minutes} phút, "
        f"đi {km(trip.distance_m)}, cước {vnd(trip.fare)}.",
    ]
    extra: list[str] = []
    if trip.damage_reports:
        notes = "; ".join(d.description for d in trip.damage_reports)
        extra.append(f"trong chuyến có báo hỏng: {notes}")
    if trip.off_route:
        extra.append("chuyến lệch tuyến gợi ý")
    if trip.estimated_fare is not None:
        extra.append(f"cước ước tính lúc đầu là {vnd(trip.estimated_fare)}")
    if extra:
        sentence = "; ".join(extra)
        parts.append(sentence[0].upper() + sentence[1:] + ".")
    return " ".join(parts)


def chat_answer(question: str, ctx: ChatContext) -> tuple[str, ChatLink]:
    q = " " + question.lower() + " "
    if any(w in q for w in _OTHER_PEOPLE):
        return (
            "Mình chỉ xem được dữ liệu của chính bạn, không xem được số dư hay chuyến "
            "của người khác.",
            ChatLink.NONE,
        )
    if "số dư" in q or " ví" in q or "nạp" in q:
        text = f"Số dư ví của bạn là {vnd(ctx.balance)}."
        if ctx.debt:
            text += f" Bạn còn nợ cước {vnd(ctx.debt)}, nạp tiền sẽ trả nợ trước."
        return text, ChatLink.WALLET
    if "nợ" in q:
        if ctx.debt:
            return f"Bạn đang nợ cước {vnd(ctx.debt)}.", ChatLink.WALLET
        return "Bạn không có nợ cước.", ChatLink.WALLET
    if "hỏng" in q:
        return (
            "Bạn mở mục Báo hỏng trong app, chọn xe, chụp ảnh chỗ hỏng và mô tả ngắn.",
            ChatLink.DAMAGE_REPORT,
        )
    if "trả xe" in q or "đỗ" in q:
        return (
            "Bạn đưa xe vào trong một bãi xe, chụp ảnh xe đã dựng ngay ngắn rồi bấm kết thúc.",
            ChatLink.MAP,
        )
    if "giá" in q or "cước" in q or "bao nhiêu tiền" in q:
        lines = [
            f"{_TYPE_NAMES[t.vehicle_type]} mở khóa {vnd(t.unlock_fee)}, "
            f"{vnd(t.per_minute)}/phút, {vnd(t.per_km)}/km"
            for t in ctx.tariffs
        ]
        text = "; ".join(lines) + "." if lines else "Bảng giá đang cập nhật."
        return text[0].upper() + text[1:], ChatLink.TARIFFS
    if "chuyến" in q or "đi gần" in q:
        if not ctx.recent_trips:
            return "Bạn chưa có chuyến nào.", ChatLink.TRIPS
        t = ctx.recent_trips[0]
        return (
            f"Chuyến gần nhất của bạn đi xe {t.vehicle_code}, {t.minutes} phút, "
            f"{km(t.distance_m)}, cước {vnd(t.fare)}.",
            ChatLink.TRIPS,
        )
    if "thuê" in q or "mở khóa" in q or "quét" in q:
        return (
            "Bạn mở bản đồ, chọn xe hoặc quét mã QR trên xe rồi bấm mở khóa.",
            ChatLink.MAP,
        )
    return (
        "Mình trả lời được về giá, cách thuê, trả xe, số dư và chuyến gần đây của bạn.",
        ChatLink.NONE,
    )


@dataclass(frozen=True)
class FakeCall:
    task: Task
    request: Request


class FakeLlm(GuardedLlm):
    provider = "fake"
    model = "fake"

    def __init__(self, timeouts: dict | None = None, slow_s: float = 60.0) -> None:
        super().__init__(timeouts)
        self.slow_s = slow_s
        self.calls: list[FakeCall] = []

    async def _call(self, task: Task, prompt: Prompt, request: Request) -> dict[str, Any]:
        self.calls.append(FakeCall(task, request))
        match request:
            case ChatRequest(question=question, context=context):
                reply, link = chat_answer(question, context)
                return {"reply": reply, "link": link.value}
            case PhotoRequest(photo=photo):
                words = ascii_tokens(photo.filename)
                if words & _ERROR_WORDS:
                    raise AiFailure("api_error", "giả lỗi theo tên tệp")
                if words & _SLOW_WORDS:
                    await asyncio.sleep(self.slow_s)
                return self._photo(task, words)
            case ComplaintRequest(content=content, trip=trip):
                category = complaint_labels().get(_norm(content)) or guess_complaint(content)
                return {"category": category.value, "summary": summarize(content, trip)}
        raise TypeError(f"yêu cầu không hợp lệ cho {task}")

    @staticmethod
    def _photo(task: Task, words: set[str]) -> dict[str, Any]:
        if task == "classify_damage_photo":
            category = next((c for c, keys in _DAMAGE_WORDS if words & keys), DamageCategory.OTHER)
            severity = DamageSeverity.MAJOR if words & _MAJOR_WORDS else DamageSeverity.MINOR
            return {
                "category": category.value,
                "severity": severity.value,
                "reason": "Kết quả giả theo tên tệp ảnh.",
            }
        if task == "check_return_photo":
            ok = not (words & _RETURN_FAIL_WORDS)
            return {"parked_ok": ok, "reason": "Kết quả giả theo tên tệp ảnh."}
        if task == "check_helmet_photo":
            ok = not (words & _HELMET_FAIL_WORDS)
            return {"helmet_on": ok, "reason": "Kết quả giả theo tên tệp ảnh."}
        raise TypeError(f"{task} không nhận ảnh")
