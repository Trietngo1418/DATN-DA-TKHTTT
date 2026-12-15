"""Đo độ trễ thật của cổng AI (story 9.1; NFR-18, Câu hỏi mở 4 của spine).

Chạy: `uv run python -m app.integrations.ai.latency [--model claude-sonnet-5-5] [--memlog]`

Gửi lần lượt 20 câu hỏi chatbot mẫu và 10 ảnh mẫu (trộn ba loại chấm ảnh) qua adapter thật,
in trung vị và p95 của `chat` so với mốc 5 giây, của các hàm ảnh so với mốc 10 giây.
`--memlog` ghi kết quả vào `.memlog.md` của kiến trúc. Lời gọi quá hạn được tính đúng bằng
timeout (5 hoặc 10 giây) và đếm vào cột lỗi. Cần `ANTHROPIC_API_KEY`; `--allow-fake` chỉ để
thử script.
"""

import argparse
import asyncio
import csv
import json
import math
import statistics
import sys
from dataclasses import dataclass
from pathlib import Path

from app.core import clock
from app.core.config import get_settings
from app.integrations.ai import build_llm, resolve_provider
from app.integrations.ai.port import TIMEOUTS, ChatContext, LlmPort, Photo

# backend/app/integrations/ai/latency.py -> parents[3] là backend/, parents[4] là gốc repo.
BACKEND = Path(__file__).resolve().parents[3]
FIXTURES = BACKEND / "tests" / "fixtures" / "ai"
MEMLOG = (
    BACKEND.parent
    / "_bmad-output/planning-artifacts/architecture"
    / "architecture-ueh-escooter-sharing-2026-11-28/.memlog.md"
)
IMAGE_TASKS = ("damage", "return", "helmet")
MEDIA_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}


@dataclass
class Stats:
    name: str
    limit_s: float
    samples_ms: list[int]
    errors: int

    @property
    def median_s(self) -> float:
        return statistics.median(self.samples_ms) / 1000 if self.samples_ms else 0.0

    @property
    def p95_s(self) -> float:
        # Hạng gần nhất: với 20 mẫu là mẫu thứ 19 sau khi xếp tăng.
        if not self.samples_ms:
            return 0.0
        ordered = sorted(self.samples_ms)
        return ordered[math.ceil(0.95 * len(ordered)) - 1] / 1000

    @property
    def passed(self) -> bool:
        return bool(self.samples_ms) and self.p95_s <= self.limit_s

    def line(self) -> str:
        if not self.samples_ms:
            return f"{self.name:<8} không có mẫu"
        verdict = "đạt" if self.passed else "VƯỢT"
        return (
            f"{self.name:<8} n={len(self.samples_ms):<3} trung vị {self.median_s:5.2f} s  "
            f"p95 {self.p95_s:5.2f} s  mốc {self.limit_s:.0f} s: {verdict}  lỗi {self.errors}"
        )


def sample_images(limit: int, data_dir: Path = FIXTURES) -> list[tuple[str, Path]]:
    """Lấy xen kẽ ảnh của ba loại chấm ảnh đang có trên đĩa, tối đa `limit` ảnh."""
    pools: list[list[tuple[str, Path]]] = []
    for task in IMAGE_TASKS:
        with (data_dir / f"{task}.csv").open(encoding="utf-8", newline="") as f:
            files = [r["file"] for r in csv.DictReader(f)]
        paths = [data_dir / "images" / task / name for name in files]
        pools.append([(task, p) for p in paths if p.is_file()])
    picked: list[tuple[str, Path]] = []
    while len(picked) < limit and any(pools):
        for pool in pools:
            if pool and len(picked) < limit:
                picked.append(pool.pop(0))
    return picked


async def measure(llm: LlmPort, n_chat: int, n_images: int) -> tuple[Stats, Stats]:
    data = json.loads((FIXTURES / "chat_questions.json").read_text(encoding="utf-8"))
    context = ChatContext.model_validate(data["context"])
    chat_ms: list[int] = []
    chat_err = 0
    for question in data["questions"][:n_chat]:
        reply = await llm.chat(question, context)
        chat_ms.append(reply.meta.latency_ms)
        chat_err += reply.meta.error is not None

    image_ms: list[int] = []
    image_err = 0
    for task, path in sample_images(n_images):
        photo = Photo(
            filename=path.name,
            media_type=MEDIA_TYPES.get(path.suffix.lower(), "image/jpeg"),
            data=path.read_bytes(),
        )
        if task == "damage":
            meta = (await llm.classify_damage_photo(photo)).meta
        elif task == "return":
            meta = (await llm.check_return_photo(photo)).meta
        else:
            meta = (await llm.check_helmet_photo(photo)).meta
        image_ms.append(meta.latency_ms)
        image_err += meta.error is not None
    return (
        Stats("chat", TIMEOUTS["chat"], chat_ms, chat_err),
        Stats("ảnh", TIMEOUTS["check_return_photo"], image_ms, image_err),
    )


def memlog_line(model: str, effort: str, chat: Stats, images: Stats) -> str:
    def part(s: Stats, label: str) -> str:
        if not s.samples_ms:
            return f"{label}: chưa có mẫu"
        verdict = "đạt" if s.passed else "vượt"
        return (
            f"{label} {len(s.samples_ms)} lần: trung vị {s.median_s:.2f} s, p95 {s.p95_s:.2f} s "
            f"(mốc {s.limit_s:.0f} s, {verdict}; lỗi {s.errors})"
        )

    text = (
        f"- (event) {clock.now():%Y-%m-%d} story 9.1 đo độ trễ thật qua LlmPort, model {model}, "
        f"effort {effort}: {part(chat, 'chat')}; {part(images, 'chấm ảnh')}."
    )
    if chat.samples_ms and not chat.passed:
        text += (
            " p95 của chat vượt 5 giây: đo lại bằng --model với model nhanh hơn rồi đổi"
            " AI_CHAT_MODEL (cổng 3 đã chốt chatbot dùng model nhanh hơn khi vượt)."
        )
    return text


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="app.integrations.ai.latency")
    parser.add_argument("--model", help="đo mọi hàm với model này thay cho cấu hình")
    parser.add_argument("--chat", type=int, default=20, help="số câu hỏi chatbot (tối đa 20)")
    parser.add_argument("--images", type=int, default=10, help="số ảnh mẫu")
    parser.add_argument("--memlog", action="store_true", help="ghi kết quả vào memlog kiến trúc")
    parser.add_argument("--allow-fake", action="store_true", help="cho chạy với FakeLlm")
    args = parser.parse_args(argv)
    for stream in (sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")

    settings = get_settings()
    if args.model:
        settings = settings.model_copy(update={"ai_model": args.model, "ai_chat_model": args.model})
    if resolve_provider(settings) == "fake" and not args.allow_fake:
        print("Cần ANTHROPIC_API_KEY trong .env để đo model thật.", file=sys.stderr)
        return 2
    llm = build_llm(settings)
    chat, images = asyncio.run(measure(llm, args.chat, args.images))
    print(
        f"Độ trễ qua LlmPort: {llm.provider}, effort {settings.ai_effort}; "
        f"chat {llm.model_for('chat')}, ảnh {llm.model}"
    )
    print(chat.line())
    print(images.line())
    if args.memlog:
        line = memlog_line(
            f"{llm.model_for('chat')} (chat), {llm.model} (ảnh)", settings.ai_effort, chat, images
        )
        with MEMLOG.open("a", encoding="utf-8", newline="\n") as f:
            f.write(line + "\n")
        print(f"Đã ghi memlog: {MEMLOG}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
