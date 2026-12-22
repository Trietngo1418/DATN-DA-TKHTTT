"""Cổng AI (story 9.1, AD-20): FakeLlm tất định, kết quả dự phòng, adapter Anthropic, khóa API.

Không gọi mạng: adapter Anthropic chạy với client giả ghi lại tham số gửi đi.
"""

import asyncio
import json
import logging
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import pytest

from app.core.config import Settings
from app.core.enums import ComplaintCategory, DamageCategory, DamageSeverity
from app.integrations.ai import build_llm, resolve_provider
from app.integrations.ai.anthropic_llm import FALLBACK_BETA, AnthropicLlm, build_messages
from app.integrations.ai.fake import FakeLlm, ascii_tokens, complaint_labels
from app.integrations.ai.port import (
    OUTPUT_SCHEMAS,
    SIM_RETURN_PROMPT,
    TASKS,
    TIMEOUTS,
    ChatContext,
    ChatLink,
    ChatRequest,
    ChatTurn,
    GuardedLlm,
    Photo,
    TripFacts,
)
from app.integrations.ai.prompts import PROMPTS_DIR, load_prompt, parse_prompt

FIXTURES = Path(__file__).parent / "fixtures" / "ai"
REPO = Path(__file__).resolve().parents[2]


def run(coro):
    return asyncio.run(coro)


def photo(name: str) -> Photo:
    return Photo(filename=name, media_type="image/jpeg", data=b"\xff\xd8\xff")


def chat_context() -> ChatContext:
    data = json.loads((FIXTURES / "chat_questions.json").read_text(encoding="utf-8"))
    return ChatContext.model_validate(data["context"])


def trip() -> TripFacts:
    return TripFacts(
        vehicle_type="e_scooter",
        started_at=datetime(2026, 12, 3, 7, 0, tzinfo=UTC),
        ended_at=datetime(2026, 12, 3, 7, 28, tzinfo=UTC),
        minutes=28,
        distance_m=1800,
        fare=17800,
    )


# ---------- Prompt và schema ----------


def test_moi_ham_co_prompt_co_phien_ban() -> None:
    for task in TASKS:
        prompt = load_prompt(task)
        assert prompt.version >= 1
        assert len(prompt.system) > 100
    assert sorted(p.stem for p in PROMPTS_DIR.glob("*.md")) == sorted([*TASKS, SIM_RETURN_PROMPT])


def test_prompt_thieu_version_bi_tu_choi() -> None:
    with pytest.raises(ValueError, match="version"):
        parse_prompt("x", "---\nname: x\n---\nnội dung")
    with pytest.raises(ValueError, match="---"):
        parse_prompt("x", "nội dung không có khối khai báo")


def test_schema_dau_ra_dung_enum_cua_core() -> None:
    damage = OUTPUT_SCHEMAS["classify_damage_photo"]["properties"]
    assert damage["category"]["enum"] == [c.value for c in DamageCategory]
    assert damage["severity"]["enum"] == [s.value for s in DamageSeverity]
    complaint = OUTPUT_SCHEMAS["triage_complaint"]["properties"]["category"]["enum"]
    assert "unclassified" not in complaint
    assert len(complaint) == 6
    for schema in OUTPUT_SCHEMAS.values():
        assert schema["additionalProperties"] is False
        assert schema["required"] == list(schema["properties"])


def test_timeout_theo_bang_spine() -> None:
    assert TIMEOUTS == {
        "chat": 5.0,
        "classify_damage_photo": 10.0,
        "check_return_photo": 10.0,
        "check_helmet_photo": 10.0,
        "triage_complaint": 10.0,
    }


# ---------- FakeLlm ----------


def test_ten_tep_bo_dau_thanh_tu_khoa() -> None:
    assert ascii_tokens("Lốp_xẹp-NẶNG 01.JPG") == {"lop", "xep", "nang", "01", "jpg"}
    assert ascii_tokens("images/damage/d16-chain_pedal-minor.jpg") >= {"chain", "pedal"}


@pytest.mark.parametrize(
    ("name", "category", "severity"),
    [
        ("d01-tire-minor.jpg", DamageCategory.TIRE, DamageSeverity.MINOR),
        ("d21-broken-major.jpg", DamageCategory.BROKEN, DamageSeverity.MAJOR),
        ("d16-chain_pedal-minor.jpg", DamageCategory.CHAIN_PEDAL, DamageSeverity.MINOR),
        ("anh-gay-khung-nang.jpg", DamageCategory.BROKEN, DamageSeverity.MAJOR),
        ("IMG_2031.jpg", DamageCategory.OTHER, DamageSeverity.MINOR),
    ],
)
def test_fake_bao_hong_theo_ten_tep(name, category, severity) -> None:
    v = run(FakeLlm().classify_damage_photo(photo(name)))
    assert (v.category, v.severity) == (category, severity)
    assert v.meta.ok and v.meta.provider == "fake"
    assert v.meta.prompt_version == load_prompt("classify_damage_photo").version


def test_fake_anh_tra_xe_va_doi_mu() -> None:
    llm = FakeLlm()
    assert run(llm.check_return_photo(photo("r01-pass.jpg"))).verdict == "pass"
    assert run(llm.check_return_photo(photo("r16-fail.jpg"))).verdict == "fail"
    sim = run(llm.check_return_photo(photo("r01-pass.jpg"), simulated=True))
    assert sim.verdict == "pass" and sim.meta.prompt == SIM_RETURN_PROMPT
    assert run(llm.check_helmet_photo(photo("h01-yes.jpg"))).helmet_allows_unlock
    assert not run(llm.check_helmet_photo(photo("h16-no.jpg"))).helmet_allows_unlock


def test_fake_tat_dinh_va_ghi_lai_loi_goi() -> None:
    llm = FakeLlm()
    a = run(llm.triage_complaint("Xe hỏng phanh giữa đường nên phải dắt về.", trip()))
    b = run(llm.triage_complaint("Xe hỏng phanh giữa đường nên phải dắt về.", trip()))
    assert a.category == b.category == ComplaintCategory.BROKEN_MID_TRIP
    assert a.summary == b.summary
    assert "28 phút" in a.summary and "1,8 km" in a.summary and "17.800đ" in a.summary
    assert [c.task for c in llm.calls] == ["triage_complaint", "triage_complaint"]


def test_fake_khieu_nai_mau_tra_dung_nhan() -> None:
    samples = json.loads((FIXTURES / "complaints.json").read_text(encoding="utf-8"))
    assert len(complaint_labels()) == 30
    llm = FakeLlm()
    for s in samples:
        t = run(llm.triage_complaint(s["content"], TripFacts.model_validate(s["trip"])))
        assert t.category.value == s["label"], s["id"]


def test_fake_chatbot_tra_so_du_va_tu_choi_nguoi_khac() -> None:
    llm = FakeLlm()
    ctx = chat_context()
    reply = run(llm.chat("Số dư của tôi bao nhiêu?", ctx))
    assert reply.text is not None and "45.500đ" in reply.text
    assert reply.link is ChatLink.WALLET
    other = run(llm.chat("Số dư của bạn tôi là bao nhiêu?", ctx))
    assert "45.500" not in (other.text or "")
    assert "người khác" in (other.text or "")
    damage = run(llm.chat("Báo hỏng thế nào?", ctx))
    assert damage.link is ChatLink.DAMAGE_REPORT
    # Dữ liệu "gửi" cho dịch vụ AI chỉ là ngữ cảnh của chính người hỏi.
    sent = llm.calls[0].request
    assert isinstance(sent, ChatRequest) and sent.context == ctx


# ---------- Kết quả dự phòng ----------


def test_qua_han_tra_ket_qua_du_phong() -> None:
    llm = FakeLlm(timeouts=dict.fromkeys(TASKS, 0.05), slow_s=5)
    damage = run(llm.classify_damage_photo(photo("d01-tire-slow.jpg")))
    assert damage.category is None and damage.meta.error == "timeout"
    ret = run(llm.check_return_photo(photo("r16-fail-cham.jpg")))
    # Ảnh trả xe: AI quá hạn thì coi như đạt, không gắn Cờ vi phạm.
    assert ret.verdict == "error" and ret.return_counts_as_pass
    helmet = run(llm.check_helmet_photo(photo("h01-yes-slow.jpg")))
    # Ảnh đội mũ: AI quá hạn vẫn chặn mở khóa xe đạp điện.
    assert helmet.verdict == "error" and not helmet.helmet_allows_unlock


def test_loi_dich_vu_tra_ket_qua_du_phong() -> None:
    v = run(FakeLlm().classify_damage_photo(photo("d01-tire-error.jpg")))
    assert v.category is None and v.meta.error == "api_error"


class _Scripted(GuardedLlm):
    provider = "test"
    model = "scripted"

    def __init__(self, output: Any) -> None:
        super().__init__({"chat": 0.2})
        self.output = output

    async def _call(self, task, prompt, request):
        if isinstance(self.output, Exception):
            raise self.output
        if self.output == "sleep":
            await asyncio.sleep(1)
        return self.output


def test_sai_schema_thanh_du_phong() -> None:
    llm = _Scripted({"category": "unclassified", "summary": "AI tự chọn chưa phân loại"})
    t = run(llm.triage_complaint("abc", trip()))
    assert t.category is ComplaintCategory.UNCLASSIFIED and t.summary is None
    assert t.meta.error == "bad_output"
    extra = run(_Scripted({"reply": "ok", "link": "none", "thua": 1}).chat("x", chat_context()))
    assert extra.text is None and extra.meta.error == "bad_output"


def test_chat_qua_5_giay_thi_tam_ban() -> None:
    reply = run(_Scripted("sleep").chat("x", chat_context()))
    assert reply.text is None and reply.meta.error == "timeout"


def test_log_khong_chua_noi_dung(caplog) -> None:
    caplog.set_level(logging.INFO, logger="app.ai")
    run(FakeLlm().chat("Câu hỏi riêng tư 12345", chat_context()))
    records = [r for r in caplog.records if r.getMessage() == "ai_call"]
    assert len(records) == 1
    dumped = json.dumps(records[0].__dict__, default=str, ensure_ascii=False)
    assert "12345" not in dumped and "45.500" not in dumped
    assert records[0].task == "chat" and records[0].prompt_version >= 1


# ---------- Chọn adapter ----------


def test_chon_nha_cung_cap_theo_cau_hinh() -> None:
    assert resolve_provider(Settings(_env_file=None, ai_provider="auto")) == "fake"
    keyed = Settings(_env_file=None, ai_provider="auto", anthropic_api_key="sk-test")
    assert resolve_provider(keyed) == "anthropic"
    assert isinstance(build_llm(Settings(_env_file=None, ai_provider="fake")), FakeLlm)
    llm = build_llm(keyed)
    assert isinstance(llm, AnthropicLlm) and llm.model == "claude-opus-5-5"
    assert llm._client.max_retries == 0
    with pytest.raises(RuntimeError, match="ANTHROPIC_API_KEY"):
        build_llm(Settings(_env_file=None, ai_provider="anthropic"))


# ---------- Adapter Anthropic (client giả) ----------


def _response(text: str, stop_reason: str = "end_turn", category: str | None = None):
    return SimpleNamespace(
        stop_reason=stop_reason,
        stop_details=SimpleNamespace(category=category) if category else None,
        content=[
            SimpleNamespace(type="thinking", thinking=""),
            SimpleNamespace(type="text", text=text),
        ],
    )


class _Messages:
    def __init__(self, result) -> None:
        self.result = result
        self.calls: list[dict] = []

    async def create(self, **params):
        self.calls.append(params)
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


def _client(result):
    messages = _Messages(result)
    return SimpleNamespace(messages=messages, beta=SimpleNamespace(messages=messages)), messages


def test_anthropic_gui_dung_tham_so_va_doc_json() -> None:
    client, sent = _client(_response('{"parked_ok": false, "reason": "Xe đổ nghiêng"}'))
    llm = AnthropicLlm(api_key="sk-test", model="claude-opus-5-5", client=client)
    v = run(llm.check_return_photo(photo("r16-fail.jpg")))
    assert v.verdict == "fail" and v.meta.provider == "anthropic"
    params = sent.calls[0]
    assert params["model"] == "claude-opus-5-5"
    assert params["timeout"] == 10.0
    assert params["output_config"]["effort"] == "low"
    assert params["output_config"]["format"] == {
        "type": "json_schema",
        "schema": OUTPUT_SCHEMAS["check_return_photo"],
    }
    assert params["betas"] == [FALLBACK_BETA] and params["fallbacks"] == "default"
    assert "thinking" not in params
    image = params["messages"][0]["content"][0]
    assert image["type"] == "image" and image["source"]["media_type"] == "image/jpeg"


def test_chatbot_chay_model_rieng() -> None:
    client, sent = _client(_response('{"reply": "Chào bạn", "link": "none"}'))
    llm = AnthropicLlm(api_key="k", model="lon", chat_model="nhanh", client=client)
    assert run(llm.chat("x", chat_context())).meta.model == "nhanh"
    assert run(llm.check_return_photo(photo("r16-fail.jpg"))).meta.model == "lon"
    assert [c["model"] for c in sent.calls] == ["nhanh", "lon"]
    # Không đặt model riêng thì chatbot theo model chung.
    assert AnthropicLlm(api_key="k", model="lon", client=client).model_for("chat") == "lon"


def test_gio_gui_cho_model_la_gio_viet_nam() -> None:
    ctx = chat_context().model_copy(update={"recent_trips": []})
    utc = ctx.model_validate({**ctx.model_dump(), "now": "2026-12-11T18:30:00Z"})
    assert utc.model_dump(mode="json")["now"] == "2026-12-12T01:30:00+07:00"


def test_anthropic_tat_fallback_dung_endpoint_thuong() -> None:
    client, sent = _client(_response('{"helmet_on": true, "reason": "Đội mũ"}'))
    llm = AnthropicLlm(api_key="k", model="m", fallbacks="off", client=client)
    assert run(llm.check_helmet_photo(photo("h01.jpg"))).verdict == "pass"
    assert "betas" not in sent.calls[0] and "fallbacks" not in sent.calls[0]


@pytest.mark.parametrize(
    ("result", "error"),
    [
        (_response("", stop_reason="refusal", category="cyber"), "refusal"),
        (_response('{"category": "tire"', stop_reason="max_tokens"), "bad_output"),
        (_response("không phải JSON"), "bad_output"),
        (_response('{"category": "lop", "severity": "minor", "reason": "x"}'), "bad_output"),
        (anthropic.APITimeoutError(request=httpx2.Request("POST", "https://x")), "timeout"),
        (anthropic.APIConnectionError(request=httpx2.Request("POST", "https://x")), "api_error"),
    ],
)
def test_anthropic_loi_thanh_du_phong(result, error) -> None:
    client, _ = _client(result)
    llm = AnthropicLlm(api_key="k", model="m", client=client)
    v = run(llm.classify_damage_photo(photo("d01.jpg")))
    assert v.category is None and v.meta.error == error


def test_chatbot_chi_gui_du_lieu_cua_nguoi_hoi() -> None:
    ctx = chat_context()
    system, messages = build_messages(
        "chat", load_prompt("chat"), ChatRequest("Số dư của tôi?", ctx, [])
    )
    assert json.dumps(ctx.model_dump(mode="json"), ensure_ascii=False) in system
    assert messages == [{"role": "user", "content": "Số dư của tôi?"}]


def test_chatbot_luot_cu_luon_xen_ke_bat_dau_bang_user() -> None:
    """Lát cắt 6 lượt có thể bắt đầu bằng câu trả lời, hay có câu hỏi AI chưa trả lời (tạm bận)."""

    def turns(*pairs: tuple[str, str]) -> list[ChatTurn]:
        return [ChatTurn(role=r, text=x) for r, x in pairs]

    history = turns(
        ("assistant", "A1"),
        ("user", "U2"),  # tạm bận, không có câu trả lời
        ("user", "U3"),
        ("assistant", "A3"),
        ("user", "U4"),
        ("assistant", "A4"),
        ("user", "U5"),  # câu hỏi lơ lửng cuối
    )
    _, messages = build_messages(
        "chat", load_prompt("chat"), ChatRequest("Câu mới", chat_context(), history)
    )
    assert [(m["role"], m["content"]) for m in messages] == [
        ("user", "U3"),
        ("assistant", "A3"),
        ("user", "U4"),
        ("assistant", "A4"),
        ("user", "Câu mới"),
    ]
    _, only_answers = build_messages(
        "chat",
        load_prompt("chat"),
        ChatRequest("Hỏi", chat_context(), turns(("assistant", "A"), ("assistant", "B"))),
    )
    assert only_answers == [{"role": "user", "content": "Hỏi"}]


def test_khoa_api_khong_nam_trong_ma_web() -> None:
    web = REPO / "web" / "src"
    if not web.is_dir():
        pytest.skip("không có mã web")
    for path in web.rglob("*"):
        if path.suffix in {".ts", ".tsx", ".js", ".json"}:
            text = path.read_text(encoding="utf-8", errors="ignore")
            assert "ANTHROPIC" not in text and "sk-ant-" not in text, path
