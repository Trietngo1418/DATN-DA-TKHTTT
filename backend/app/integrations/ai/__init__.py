"""Cổng AI (AD-20). Tính năng lấy adapter qua `get_llm()`, không tự tạo client SDK.

`AI_PROVIDER`:
- `auto` (mặc định): có `ANTHROPIC_API_KEY` thì gọi Anthropic, không có thì dùng `FakeLlm`;
- `anthropic`: bắt buộc có khóa, thiếu thì báo lỗi lúc tạo adapter;
- `fake`: luôn dùng `FakeLlm` (kiểm thử, demo mất mạng).
"""

import logging

from app.core.config import Settings, get_settings
from app.integrations.ai.port import LlmPort

log = logging.getLogger("app.ai")

_llm: LlmPort | None = None


def resolve_provider(settings: Settings) -> str:
    if settings.ai_provider == "auto":
        return "anthropic" if settings.anthropic_api_key else "fake"
    return settings.ai_provider


def build_llm(settings: Settings) -> LlmPort:
    provider = resolve_provider(settings)
    if provider == "anthropic":
        from app.integrations.ai.anthropic_llm import AnthropicLlm

        if not settings.anthropic_api_key:
            raise RuntimeError("AI_PROVIDER=anthropic nhưng thiếu ANTHROPIC_API_KEY trong .env")
        return AnthropicLlm(
            api_key=settings.anthropic_api_key,
            model=settings.ai_model,
            chat_model=settings.ai_chat_model,
            effort=settings.ai_effort,
            fallbacks=settings.ai_fallbacks,
        )
    from app.integrations.ai.fake import FakeLlm

    if settings.ai_provider == "auto":
        log.warning("ai_fake_mode", extra={"reason": "chưa đặt ANTHROPIC_API_KEY"})
    return FakeLlm()


def get_llm() -> LlmPort:
    """Adapter dùng chung của tiến trình (tạo lần đầu khi cần). Dùng làm dependency FastAPI."""
    global _llm
    if _llm is None:
        _llm = build_llm(get_settings())
    return _llm


def set_llm(llm: LlmPort | None) -> None:
    """Kiểm thử thay adapter (ví dụ `FakeLlm` có timeout ngắn); `None` để tạo lại theo cấu hình."""
    global _llm
    _llm = llm
