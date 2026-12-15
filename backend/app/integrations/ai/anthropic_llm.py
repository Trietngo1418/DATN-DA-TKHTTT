"""Adapter Anthropic của `LlmPort` (AD-20).

Một lời gọi Messages API mỗi hàm: system prompt có phiên bản, đầu ra JSON theo `OUTPUT_SCHEMAS`
(`output_config.format`), `output_config.effort` lấy từ `AI_EFFORT` (mặc định `low`). Chatbot
chạy `AI_CHAT_MODEL`, bốn hàm còn lại chạy `AI_MODEL`. Không gửi tham số `thinking`, để model tự
quyết. Client đặt `max_retries=0`; timeout từng hàm do `GuardedLlm` áp lên cả lời gọi và cũng truyền
vào SDK.

`AI_FALLBACKS=default` bật server-side fallback (beta): model từ chối vì chính sách thì API chạy
lại cùng yêu cầu trên model dự phòng mặc định trong cùng lời gọi. Kết quả cuối vẫn là
`refusal` thì coi như lỗi và trả kết quả dự phòng.
"""

import base64
import json
from typing import Any

import anthropic

from app.integrations.ai.port import (
    OUTPUT_SCHEMAS,
    AiFailure,
    ChatRequest,
    ChatTurn,
    ComplaintRequest,
    GuardedLlm,
    PhotoRequest,
    Request,
    Task,
)
from app.integrations.ai.prompts import Prompt

FALLBACK_BETA = "server-side-fallback-2026-07-01"
# Đủ cho phần suy nghĩ ở effort thấp cộng JSON ngắn; chạm trần thì coi như lỗi.
MAX_TOKENS = 4096


def _json(obj: Any) -> str:
    return json.dumps(obj, ensure_ascii=False, default=str)


def _alternating(history: list[ChatTurn]) -> list[dict]:
    """Lượt cũ theo đúng luật của Messages API: bắt đầu bằng `user`, xen kẽ hai vai, kết thúc bằng
    `assistant` (câu hỏi mới nối sau). App có thể gửi câu hỏi chưa được trả lời (AI tạm bận) hay
    lát cắt bắt đầu giữa chừng: hai lượt liền cùng vai thì giữ lượt sau, bỏ lượt thừa ở hai đầu."""
    out: list[dict] = []
    for t in history:
        turn = {"role": t.role, "content": t.text}
        if out and out[-1]["role"] == t.role:
            out[-1] = turn
        else:
            out.append(turn)
    while out and out[0]["role"] != "user":
        out.pop(0)
    if out and out[-1]["role"] == "user":
        out.pop()
    return out


def build_messages(task: Task, prompt: Prompt, request: Request) -> tuple[str, list[dict]]:
    """System prompt và danh sách message gửi đi. Tách riêng để kiểm thử thấy đúng dữ liệu gửi."""
    match request:
        case ChatRequest(question=question, context=context, history=history):
            system = (
                prompt.system
                + "\n\nDữ liệu của người đang hỏi (JSON):\n"
                + _json(context.model_dump(mode="json"))
            )
            messages = _alternating(history)
            messages.append({"role": "user", "content": question})
            return system, messages
        case PhotoRequest(photo=photo, description=description):
            text = "Ảnh cần chấm ở trên."
            if description:
                text += f"\nMô tả của Người thuê: {description}"
            image = {
                "type": "image",
                "source": {
                    "type": "base64",
                    "media_type": photo.media_type,
                    "data": base64.standard_b64encode(photo.data).decode("ascii"),
                },
            }
            content = [image, {"type": "text", "text": text}]
            return prompt.system, [{"role": "user", "content": content}]
        case ComplaintRequest(content=content, trip=trip):
            text = (
                "Nội dung khiếu nại:\n"
                + content
                + "\n\nDữ liệu Chuyến bị khiếu nại (JSON):\n"
                + _json(trip.model_dump(mode="json"))
            )
            return prompt.system, [{"role": "user", "content": text}]
    raise TypeError(f"yêu cầu không hợp lệ cho {task}: {type(request).__name__}")


class AnthropicLlm(GuardedLlm):
    provider = "anthropic"

    def __init__(
        self,
        api_key: str,
        model: str,
        effort: str = "low",
        fallbacks: str = "default",
        timeouts: dict | None = None,
        client: anthropic.AsyncAnthropic | None = None,
        chat_model: str | None = None,
    ) -> None:
        super().__init__(timeouts)
        self.model = model
        self.chat_model = chat_model or model
        self.effort = effort
        self.fallbacks = fallbacks
        self._client = client or anthropic.AsyncAnthropic(api_key=api_key, max_retries=0)

    def model_for(self, task: Task) -> str:
        return self.chat_model if task == "chat" else self.model

    async def _call(self, task: Task, prompt: Prompt, request: Request) -> dict[str, Any]:
        system, messages = build_messages(task, prompt, request)
        params: dict[str, Any] = {
            "model": self.model_for(task),
            "max_tokens": MAX_TOKENS,
            "system": system,
            "messages": messages,
            "output_config": {
                "effort": self.effort,
                "format": {"type": "json_schema", "schema": OUTPUT_SCHEMAS[task]},
            },
            "timeout": self.timeouts[task],
        }
        try:
            if self.fallbacks == "default":
                response = await self._client.beta.messages.create(
                    **params, betas=[FALLBACK_BETA], fallbacks="default"
                )
            else:
                response = await self._client.messages.create(**params)
        except anthropic.APITimeoutError as e:
            raise AiFailure("timeout") from e
        except anthropic.APIStatusError as e:
            raise AiFailure("api_error", f"HTTP {e.status_code}") from e
        except anthropic.APIConnectionError as e:
            raise AiFailure("api_error", "connection") from e

        if response.stop_reason == "refusal":
            category = getattr(response.stop_details, "category", None)
            raise AiFailure("refusal", str(category or ""))
        if response.stop_reason != "end_turn":
            raise AiFailure("bad_output", f"stop_reason={response.stop_reason}")
        text = "".join(b.text for b in response.content if b.type == "text")
        try:
            data = json.loads(text)
        except json.JSONDecodeError as e:
            raise AiFailure("bad_output", "JSON hỏng") from e
        if not isinstance(data, dict):
            raise AiFailure("bad_output", "JSON không phải object")
        return data
