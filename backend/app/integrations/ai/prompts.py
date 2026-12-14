"""Prompt có số phiên bản ở `backend/prompts/<hàm>.md` (AD-20).

Đầu tệp là khối khai báo giữa hai dòng `---`, bắt buộc có `version: <số nguyên>`; phần còn lại là
system prompt. Sửa nội dung prompt thì tăng `version`: phiên bản được ghi vào mọi kết quả AI và
vào `model_run` của script đánh giá, để số trong báo cáo truy được về đúng prompt.
"""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

# backend/app/integrations/ai/prompts.py -> parents[3] là backend/.
PROMPTS_DIR = Path(__file__).resolve().parents[3] / "prompts"


@dataclass(frozen=True)
class Prompt:
    name: str
    version: int
    system: str


def parse_prompt(name: str, text: str) -> Prompt:
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        raise ValueError(f"prompt {name}: thiếu khối khai báo mở đầu bằng ---")
    try:
        end = lines.index("---", 1)
    except ValueError as e:
        raise ValueError(f"prompt {name}: khối khai báo chưa đóng bằng ---") from e
    header: dict[str, str] = {}
    for line in lines[1:end]:
        key, sep, value = line.partition(":")
        if sep:
            header[key.strip()] = value.strip()
    version = header.get("version", "")
    if not version.isdigit() or int(version) < 1:
        raise ValueError(f"prompt {name}: version phải là số nguyên dương, đang là {version!r}")
    body = "\n".join(lines[end + 1 :]).strip()
    if not body:
        raise ValueError(f"prompt {name}: nội dung rỗng")
    return Prompt(name=name, version=int(version), system=body)


@lru_cache
def load_prompt(name: str) -> Prompt:
    path = PROMPTS_DIR / f"{name}.md"
    return parse_prompt(name, path.read_text(encoding="utf-8"))
