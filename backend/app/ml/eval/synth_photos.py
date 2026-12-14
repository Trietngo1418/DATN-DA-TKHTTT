"""Bộ ảnh tổng hợp có nhãn cho script đánh giá Ảnh đội mũ và Ảnh trả xe (story 9.4, 9.5; NFR-21).

Chưa có ảnh chụp thật (ảnh có người cần người đó đồng ý), nên script vẽ 30 cảnh mỗi loại bằng
Pillow theo đúng cột `mo_ta` của `tests/fixtures/ai/<helmet|return>.csv`: người đội hay không đội
mũ bảo hiểm (mũ lưỡi trai, mũ len, nón lá, cầm mũ trên tay…), xe đứng thẳng trong bãi hay đổ,
nghiêng, chắn lối. Không tải ảnh nào từ mạng. Cùng tên tệp thì luôn ra cùng ảnh.

Giới hạn: đây là hình vẽ phẳng, không phải ảnh chụp. Mô hình thật chấm hình vẽ khác chấm ảnh chụp
trong khuôn viên, nên con số đo trên bộ này chỉ là mốc kiểm tra khung, chưa thay được bộ ảnh thật.
`FakeLlm` chấm theo tên tệp nên luôn đạt 100% trên bộ này.

Chạy: `uv run python -m app.ml.eval.synth_photos --task helmet --out <thư mục>`
"""

import argparse
import csv
import random
import shutil
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

from PIL import Image, ImageDraw, ImageFilter

PhotoTask = Literal["helmet", "return"]
W, H = 640, 480
SS = 2  # vẽ gấp đôi rồi thu nhỏ cho nét mượt

SKIN = (224, 182, 150)
HAIR = (35, 28, 24)
INK = (25, 25, 25)
TEAL = (0, 95, 105)


def _c(*xs: float) -> list[float]:
    return [x * SS for x in xs]


# ---------- Nền ----------


def _sky(d: ImageDraw.ImageDraw, w: int, h: int, top=(196, 222, 240), bottom=(236, 242, 246)):
    for y in range(h):
        t = y / max(h - 1, 1)
        col = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        d.line([(0, y), (w, y)], fill=col)


def _ground(d: ImageDraw.ImageDraw, w: int, h: int, y0: int, color=(176, 176, 170)) -> None:
    d.rectangle([0, y0, w, h], fill=color)


def _bay_lines(d: ImageDraw.ImageDraw, w: int, h: int, y0: int) -> None:
    for x in range(-200 * SS, w + 200 * SS, 150 * SS):
        d.line([(x, h), (x + 120 * SS, y0)], fill=(245, 245, 245), width=5 * SS)
    d.line([(0, y0 + 18 * SS), (w, y0 + 18 * SS)], fill=(245, 245, 245), width=4 * SS)


def _p_sign(d: ImageDraw.ImageDraw, x: float, y: float) -> None:
    d.line(_c(x, y, x, y + 120), fill=(90, 90, 90), width=4 * SS)
    d.rounded_rectangle(_c(x - 22, y - 40, x + 22, y + 4), radius=6 * SS, fill=(30, 90, 200))
    d.text((x * SS - 9 * SS, y * SS - 34 * SS), "P", fill=(255, 255, 255), font_size=30 * SS)


def _building(d: ImageDraw.ImageDraw, x0: float, x1: float, top: float, bottom: float) -> None:
    d.rectangle(_c(x0, top, x1, bottom), fill=(214, 210, 200))
    for wy in range(int(top) + 14, int(bottom) - 10, 26):
        for wx in range(int(x0) + 12, int(x1) - 18, 30):
            d.rectangle(_c(wx, wy, wx + 18, wy + 14), fill=(120, 150, 170))


def _rack(d: ImageDraw.ImageDraw, x: float, ground: float) -> None:
    d.arc(
        _c(x - 30, ground - 110, x + 30, ground - 50), 180, 360, fill=(120, 120, 125), width=6 * SS
    )
    d.line(_c(x - 30, ground - 80, x - 30, ground), fill=(120, 120, 125), width=6 * SS)
    d.line(_c(x + 30, ground - 80, x + 30, ground), fill=(120, 120, 125), width=6 * SS)


# ---------- Người và mũ ----------


@dataclass
class Person:
    view: Literal["front", "side", "low"] = "front"
    headwear: str | None = None
    helmet_color: tuple[int, int, int] = (200, 30, 40)
    held: str | None = None  # hand, chest, handlebar, ground, seat_only
    mask: bool = False
    sunglasses: bool = False
    headphones: bool = False
    uniform: bool = False
    long_hair: bool = False
    smile: bool = False
    closeup: bool = False
    shirt: tuple[int, int, int] = (90, 120, 160)


def _helmet_shape(
    d: ImageDraw.ImageDraw, cx: float, cy: float, rx: float, ry: float, kind: str, color
) -> None:
    """Mũ bảo hiểm đội trên đầu có tâm (cx, cy), bán kính đầu rx, ry."""
    dark = tuple(max(0, v - 70) for v in color)
    if kind == "helmet_full":
        d.chord(
            _c(cx - rx * 1.3, cy - ry * 1.3, cx + rx * 1.3, cy + ry * 0.9), 180, 360, fill=color
        )
        d.rectangle(_c(cx - rx * 1.3, cy - ry * 0.25, cx - rx * 0.85, cy + ry * 0.55), fill=color)
        d.rectangle(_c(cx + rx * 0.85, cy - ry * 0.25, cx + rx * 1.3, cy + ry * 0.55), fill=color)
    elif kind == "helmet_sport":
        d.chord(
            _c(cx - rx * 1.35, cy - ry * 1.35, cx + rx * 1.2, cy + ry * 0.4), 180, 360, fill=color
        )
        d.polygon(
            _c(
                cx - rx * 1.35,
                cy - ry * 0.48,
                cx - rx * 1.8,
                cy - ry * 0.2,
                cx - rx * 1.2,
                cy - ry * 0.25,
            ),
            fill=color,
        )
        for k in range(3):
            x = cx - rx * 0.6 + k * rx * 0.55
            d.ellipse(_c(x - rx * 0.16, cy - ry * 1.05, x + rx * 0.16, cy - ry * 0.7), fill=dark)
        d.line(
            _c(cx - rx * 1.2, cy - ry * 0.55, cx + rx * 1.1, cy - ry * 0.55),
            fill=(250, 250, 250),
            width=3 * SS,
        )
    else:
        d.chord(
            _c(cx - rx * 1.25, cy - ry * 1.3, cx + rx * 1.25, cy + ry * 0.5), 180, 360, fill=color
        )
        d.rectangle(_c(cx - rx * 1.25, cy - ry * 0.42, cx + rx * 1.25, cy - ry * 0.3), fill=dark)
        if kind == "helmet_bike":
            for k in range(4):
                x = cx - rx * 0.75 + k * rx * 0.5
                d.ellipse(
                    _c(x - rx * 0.12, cy - ry * 1.1, x + rx * 0.12, cy - ry * 0.65), fill=dark
                )
    # quai cài dưới cằm
    d.line(_c(cx - rx * 0.95, cy - ry * 0.3, cx - rx * 0.2, cy + ry * 1.0), fill=INK, width=3 * SS)
    d.line(_c(cx + rx * 0.95, cy - ry * 0.3, cx + rx * 0.2, cy + ry * 1.0), fill=INK, width=3 * SS)
    if kind == "helmet_visor":
        d.rounded_rectangle(
            _c(cx - rx * 1.05, cy - ry * 0.32, cx + rx * 1.05, cy + ry * 0.2),
            radius=10 * SS,
            fill=(150, 190, 215),
            outline=dark,
            width=2 * SS,
        )


def _loose_helmet(d: ImageDraw.ImageDraw, cx: float, cy: float, r: float, color) -> None:
    """Mũ bảo hiểm không đội: chỏm, vành, quai buông thõng."""
    dark = tuple(max(0, v - 70) for v in color)
    d.chord(_c(cx - r, cy - r, cx + r, cy + r * 0.9), 180, 360, fill=color)
    d.rectangle(_c(cx - r, cy - r * 0.08, cx + r, cy + r * 0.08), fill=dark)
    d.line(_c(cx - r * 0.6, cy, cx - r * 0.5, cy + r * 0.8), fill=INK, width=3 * SS)
    d.line(_c(cx + r * 0.6, cy, cx + r * 0.5, cy + r * 0.8), fill=INK, width=3 * SS)


def _other_hat(
    d: ImageDraw.ImageDraw, cx: float, cy: float, rx: float, ry: float, kind: str
) -> None:
    if kind == "cap":
        d.chord(
            _c(cx - rx * 1.02, cy - ry * 1.08, cx + rx * 1.02, cy + ry * 0.2),
            180,
            360,
            fill=(30, 60, 140),
        )
        d.ellipse(
            _c(cx - rx * 0.2, cy - ry * 0.55, cx + rx * 1.7, cy - ry * 0.3), fill=(25, 50, 120)
        )
    elif kind == "bucket":
        d.chord(
            _c(cx - rx * 1.0, cy - ry * 1.2, cx + rx * 1.0, cy + ry * 0.1),
            180,
            360,
            fill=(190, 170, 120),
        )
        d.polygon(
            _c(
                cx - rx * 1.0,
                cy - ry * 0.5,
                cx + rx * 1.0,
                cy - ry * 0.5,
                cx + rx * 1.55,
                cy - ry * 0.15,
                cx - rx * 1.55,
                cy - ry * 0.15,
            ),
            fill=(175, 155, 105),
        )
    elif kind == "beanie":
        d.chord(
            _c(cx - rx * 1.05, cy - ry * 1.35, cx + rx * 1.05, cy + ry * 0.3),
            180,
            360,
            fill=(170, 40, 60),
        )
        d.rectangle(
            _c(cx - rx * 1.05, cy - ry * 0.55, cx + rx * 1.05, cy - ry * 0.25), fill=(140, 30, 50)
        )
        for k in range(6):
            x = cx - rx * 0.8 + k * rx * 0.32
            d.line(_c(x, cy - ry * 1.1, x, cy - ry * 0.6), fill=(140, 30, 50), width=2 * SS)
        d.ellipse(
            _c(cx - rx * 0.22, cy - ry * 1.62, cx + rx * 0.22, cy - ry * 1.2), fill=(240, 240, 240)
        )
    elif kind == "conical":
        d.polygon(
            _c(cx, cy - ry * 2.0, cx - rx * 2.3, cy - ry * 0.45, cx + rx * 2.3, cy - ry * 0.45),
            fill=(232, 214, 160),
        )
        for k in range(1, 5):
            t = k / 5
            d.line(
                _c(
                    cx - rx * 2.3 * t,
                    cy - ry * (2.0 - 1.55 * t),
                    cx + rx * 2.3 * t,
                    cy - ry * (2.0 - 1.55 * t),
                ),
                fill=(200, 180, 120),
                width=SS,
            )
        d.line(
            _c(cx - rx * 0.8, cy - ry * 0.45, cx, cy + ry * 1.0), fill=(240, 240, 240), width=2 * SS
        )
        d.line(
            _c(cx + rx * 0.8, cy - ry * 0.45, cx, cy + ry * 1.0), fill=(240, 240, 240), width=2 * SS
        )


def _person(img: Image.Image, p: Person, *, dark: bool = False) -> None:
    d = ImageDraw.Draw(img)
    s = 1.35 if p.closeup else 1.0
    cx = W / 2 + (20 if p.view == "side" else 0)
    cy = 205 if p.view != "low" else 170
    rx, ry = 52 * s, 66 * s
    shirt = (25, 45, 95) if p.uniform else p.shirt
    if p.headwear == "hood":
        d.ellipse(
            _c(cx - rx * 1.6, cy - ry * 1.45, cx + rx * 1.6, cy + ry * 1.5), fill=(70, 75, 80)
        )
    # thân
    shoulder = 150 * s if p.view != "low" else 190
    d.polygon(
        _c(
            cx - shoulder,
            H,
            cx - shoulder * 0.85,
            cy + ry * 1.25,
            cx + shoulder * 0.85,
            cy + ry * 1.25,
            cx + shoulder,
            H,
        ),
        fill=shirt,
    )
    if p.uniform:
        d.text(
            ((cx + 40) * SS, (cy + ry * 1.6) * SS), "UEH", fill=(250, 250, 250), font_size=22 * SS
        )
    d.rectangle(_c(cx - 20 * s, cy + ry * 0.7, cx + 20 * s, cy + ry * 1.3), fill=SKIN)
    if p.long_hair:
        d.rounded_rectangle(
            _c(cx - rx * 1.1, cy - ry * 0.6, cx + rx * 1.1, cy + ry * 1.5),
            radius=30 * SS,
            fill=HAIR,
        )
    # đầu
    d.ellipse(_c(cx - rx, cy - ry, cx + rx, cy + ry), fill=SKIN)
    if p.view == "side":
        d.polygon(
            _c(
                cx + rx * 0.9,
                cy - ry * 0.1,
                cx + rx * 1.25,
                cy + ry * 0.2,
                cx + rx * 0.9,
                cy + ry * 0.3,
            ),
            fill=SKIN,
        )
    covered = p.headwear is not None and (p.headwear.startswith("helmet") or p.headwear == "hood")
    if not covered:
        d.chord(_c(cx - rx, cy - ry, cx + rx, cy + ry * 0.2), 180, 360, fill=HAIR)
    # mặt
    eyes = [cx + rx * 0.45] if p.view == "side" else [cx - rx * 0.38, cx + rx * 0.38]
    for ex in eyes:
        d.ellipse(_c(ex - 6 * s, cy - 8 * s, ex + 6 * s, cy + 4 * s), fill=INK)
    if p.sunglasses:
        for ex in eyes:
            d.rounded_rectangle(
                _c(ex - 20 * s, cy - 14 * s, ex + 20 * s, cy + 10 * s),
                radius=6 * SS,
                fill=(15, 15, 15),
            )
        if len(eyes) == 2:
            d.line(
                _c(eyes[0] + 20 * s, cy - 6 * s, eyes[1] - 20 * s, cy - 6 * s),
                fill=(15, 15, 15),
                width=3 * SS,
            )
    mx = cx + (rx * 0.35 if p.view == "side" else 0)
    if p.mask:
        d.rounded_rectangle(
            _c(mx - rx * 0.75, cy + ry * 0.1, mx + rx * 0.75, cy + ry * 0.8),
            radius=16 * SS,
            fill=(130, 190, 210),
        )
    elif p.smile:
        d.arc(
            _c(mx - 22 * s, cy + 18 * s, mx + 22 * s, cy + 46 * s),
            10,
            170,
            fill=(140, 40, 40),
            width=4 * SS,
        )
    else:
        d.line(
            _c(mx - 16 * s, cy + 34 * s, mx + 16 * s, cy + 34 * s), fill=(140, 40, 40), width=3 * SS
        )
    # đội gì trên đầu
    if p.headwear and p.headwear.startswith("helmet"):
        _helmet_shape(d, cx, cy, rx, ry, p.headwear, p.helmet_color)
    elif p.headwear in ("cap", "bucket", "beanie", "conical"):
        _other_hat(d, cx, cy, rx, ry, p.headwear)
    if p.headphones:
        d.arc(
            _c(cx - rx * 1.1, cy - ry * 1.25, cx + rx * 1.1, cy + ry * 0.6),
            190,
            350,
            fill=(20, 20, 20),
            width=8 * SS,
        )
        for ex in (cx - rx * 1.05, cx + rx * 1.05):
            d.rounded_rectangle(
                _c(ex - 14, cy - 22, ex + 14, cy + 24), radius=8 * SS, fill=(20, 20, 20)
            )
    # mũ bảo hiểm không đội
    if p.held == "hand":
        d.line(
            _c(cx + shoulder * 0.8, cy + ry * 1.4, cx + shoulder * 1.1, H - 70),
            fill=shirt,
            width=26 * SS,
        )
        _loose_helmet(d, cx + shoulder * 1.15, H - 70, 48, p.helmet_color)
    elif p.held == "chest":
        _loose_helmet(d, cx, cy + ry * 2.25, 60, p.helmet_color)
        d.ellipse(_c(cx - 75, cy + ry * 2.3, cx - 45, cy + ry * 2.7), fill=SKIN)
        d.ellipse(_c(cx + 45, cy + ry * 2.3, cx + 75, cy + ry * 2.7), fill=SKIN)


def _helmet_scene(spec: dict[str, Any]) -> Image.Image:
    img = Image.new("RGB", (W * SS, H * SS))
    d = ImageDraw.Draw(img)
    bg = spec.get("bg", "plain")
    dark = spec.get("dark", False)
    if bg == "parking":
        _sky(d, W * SS, H * SS)
        _ground(d, W * SS, H * SS, 300 * SS)
        _bay_lines(d, W * SS, H * SS, 300 * SS)
        for x in (60, 560):
            _rack(d, x, 330)
        _p_sign(d, 590, 150)
    elif bg == "building":
        _sky(d, W * SS, H * SS)
        _building(d, 30, 250, 30, 340)
        _building(d, 400, 620, 60, 340)
        _ground(d, W * SS, H * SS, 340 * SS)
        d.text((60 * SS, 40 * SS), "N1", fill=(60, 60, 60), font_size=26 * SS)
    elif bg == "sky":
        _sky(d, W * SS, H * SS, top=(120, 170, 220), bottom=(200, 225, 240))
    else:
        _sky(d, W * SS, H * SS, top=(232, 228, 220), bottom=(214, 208, 198))
    held = spec.get("held")
    if held == "seat_only":
        _seat_with_helmet(d, spec.get("helmet_color", (200, 30, 40)))
    else:
        person = Person(**{k: v for k, v in spec.items() if k in Person.__dataclass_fields__})
        _person(img, person, dark=dark)
        if held == "handlebar":
            _handlebar_helmet(d, person.helmet_color)
        elif held == "ground":
            _ground(d, W * SS, H * SS, 430 * SS, color=(150, 150, 145))
            _loose_helmet(d, 520, 440, 45, person.helmet_color)
    return _finish(img, spec)


def _seat_with_helmet(d: ImageDraw.ImageDraw, color) -> None:
    _ground(d, W * SS, H * SS, 380 * SS)
    d.line(_c(330, 470, 330, 300), fill=(60, 60, 65), width=10 * SS)
    d.rounded_rectangle(_c(240, 270, 420, 305), radius=16 * SS, fill=(30, 30, 30))
    _loose_helmet(d, 330, 255, 70, color)


def _handlebar_helmet(d: ImageDraw.ImageDraw, color) -> None:
    d.line(_c(60, 400, 330, 380), fill=(50, 50, 55), width=12 * SS)
    d.line(_c(300, 383, 300, H), fill=(50, 50, 55), width=12 * SS)
    d.line(_c(100, 396, 100, 430), fill=INK, width=3 * SS)
    _loose_helmet(d, 100, 440, 42, color)


# ---------- Xe ----------


def _wheel(d: ImageDraw.ImageDraw, x: float, y: float, r: float) -> None:
    d.ellipse([x - r, y - r, x + r, y + r], outline=(20, 20, 20), width=int(r * 0.22))
    d.ellipse([x - r * 0.15, y - r * 0.15, x + r * 0.15, y + r * 0.15], fill=(120, 120, 120))


def _vehicle_layer(
    kind: str, *, kickstand: bool = True, color=TEAL
) -> tuple[Image.Image, tuple[float, float]]:
    """Xe nhìn ngang trên lớp RGBA; trả cả điểm chạm đất giữa hai bánh."""
    w, h = 420 * SS, 300 * SS
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    g = 280 * SS
    if kind == "scooter":
        r = 30 * SS
        _wheel(d, 70 * SS, g - r, r)
        _wheel(d, 330 * SS, g - r, r)
        d.rounded_rectangle(
            [70 * SS, g - r - 22 * SS, 320 * SS, g - r - 6 * SS], radius=6 * SS, fill=color
        )
        d.line([330 * SS, g - r, 305 * SS, 40 * SS], fill=color, width=12 * SS)
        d.line([280 * SS, 40 * SS, 330 * SS, 40 * SS], fill=(30, 30, 30), width=10 * SS)
        d.rectangle([150 * SS, g - r - 20 * SS, 230 * SS, g - r - 8 * SS], fill=(40, 40, 40))
        if kickstand:
            d.line([170 * SS, g - r - 8 * SS, 140 * SS, g], fill=(40, 40, 40), width=6 * SS)
    else:
        r = 58 * SS
        rear, front = (90 * SS, g - r), (330 * SS, g - r)
        _wheel(d, *rear, r)
        _wheel(d, *front, r)
        bb = (200 * SS, g - r + 8 * SS)
        seat = (180 * SS, 100 * SS)
        head = (300 * SS, 95 * SS)
        frame = color if kind == "ebike" else (200, 60, 40)
        wide = 9 * SS
        for a, b in ((rear, bb), (rear, seat), (bb, seat), (seat, head), (bb, head), (head, front)):
            d.line([a, b], fill=frame, width=wide)
        d.rounded_rectangle(
            [seat[0] - 34 * SS, seat[1] - 14 * SS, seat[0] + 26 * SS, seat[1] + 2 * SS],
            radius=6 * SS,
            fill=(25, 25, 25),
        )
        d.line([head, (head[0] - 10 * SS, head[1] - 30 * SS)], fill=(40, 40, 40), width=7 * SS)
        d.line(
            [(head[0] - 40 * SS, head[1] - 32 * SS), (head[0] + 10 * SS, head[1] - 32 * SS)],
            fill=(30, 30, 30),
            width=8 * SS,
        )
        d.ellipse(
            [bb[0] - 18 * SS, bb[1] - 18 * SS, bb[0] + 18 * SS, bb[1] + 18 * SS],
            outline=(60, 60, 60),
            width=4 * SS,
        )
        if kind == "ebike":
            d.rounded_rectangle(
                [225 * SS, 150 * SS, 275 * SS, 185 * SS], radius=6 * SS, fill=(30, 30, 30)
            )
        if kickstand:
            d.line([bb[0] - 10 * SS, bb[1], bb[0] - 40 * SS, g], fill=(40, 40, 40), width=6 * SS)
    return layer, (w / 2, g)


def _place(
    img: Image.Image,
    layer: Image.Image,
    anchor: tuple[float, float],
    at: tuple[float, float],
    *,
    scale: float = 1.0,
    angle: float = 0.0,
    squash: float = 1.0,
) -> None:
    """Đặt lớp xe sao cho điểm chạm đất `anchor` nằm ở `at` (toạ độ ảnh, chưa nhân SS)."""
    lw, lh = layer.size
    layer = layer.resize((int(lw * scale), int(lh * scale * squash)))
    ax, ay = anchor[0] * scale, anchor[1] * scale * squash
    if angle:
        # Đệm quanh lớp trước khi xoay để phần xe không bị cắt.
        pad = max(layer.size)
        padded = Image.new("RGBA", (layer.width + 2 * pad, layer.height + 2 * pad), (0, 0, 0, 0))
        padded.paste(layer, (pad, pad))
        ax, ay = ax + pad, ay + pad
        layer = padded.rotate(angle, center=(ax, ay), resample=Image.Resampling.BICUBIC)
    img.paste(layer, (int(at[0] * SS - ax), int(at[1] * SS - ay)), layer)


def _return_scene(spec: dict[str, Any]) -> Image.Image:
    portrait = spec.get("portrait", False)
    w, h = (H, W) if portrait else (W, H)
    img = Image.new("RGB", (w * SS, h * SS))
    d = ImageDraw.Draw(img)
    ground_y = h * 0.55
    bg = spec.get("bg", "bay")
    _sky(d, w * SS, h * SS)
    ground_colors = {"grass": (110, 160, 80), "road": (85, 85, 90), "sidewalk": (190, 180, 165)}
    _ground(d, w * SS, h * SS, int(ground_y * SS), color=ground_colors.get(bg, (176, 176, 170)))
    if bg in ("bay", "far"):
        _bay_lines(d, w * SS, h * SS, int(ground_y * SS))
        _p_sign(d, w - 60, ground_y - 110)
    if bg == "rack":
        for x in range(40, w, 110):
            _rack(d, x, ground_y + 80)
    if bg == "dock":
        d.rounded_rectangle(
            _c(w - 130, ground_y - 150, w - 70, ground_y + 70),
            radius=8 * SS,
            fill=(235, 235, 235),
            outline=(90, 90, 90),
            width=3 * SS,
        )
        d.ellipse(_c(w - 112, ground_y - 120, w - 88, ground_y - 96), fill=(40, 170, 90))
        d.line(_c(w - 100, ground_y - 40, w - 170, ground_y + 40), fill=(20, 20, 20), width=4 * SS)
    if bg == "wall":
        d.rectangle(_c(0, 0, w, ground_y), fill=(170, 90, 70))
        for y in range(0, int(ground_y), 22):
            d.line(_c(0, y, w, y), fill=(140, 70, 55), width=2 * SS)
    if bg == "door":
        _building(d, 0, w, 0, ground_y)
        d.rectangle(
            _c(w / 2 - 110, ground_y - 200, w / 2 + 110, ground_y),
            fill=(150, 190, 210),
            outline=(70, 70, 70),
            width=5 * SS,
        )
        d.line(_c(w / 2, ground_y - 200, w / 2, ground_y), fill=(70, 70, 70), width=5 * SS)
        d.text(
            ((w / 2 - 16) * SS, (ground_y - 236) * SS), "N1", fill=(40, 40, 40), font_size=26 * SS
        )
    if bg == "sidewalk":
        d.line(_c(0, ground_y + 150, w, ground_y + 150), fill=(120, 120, 120), width=8 * SS)
        for x in range(30, w, 120):
            d.polygon(
                _c(x, ground_y + 70, x + 40, ground_y + 90, x, ground_y + 110), fill=(240, 240, 240)
            )
    if bg == "road":
        for x in range(0, w, 90):
            d.line(_c(x, ground_y + 90, x + 50, ground_y + 90), fill=(245, 245, 245), width=6 * SS)
    if bg == "grass":
        d.rectangle(_c(0, ground_y + 120, w, ground_y + 170), fill=(200, 195, 185))
    if spec.get("planter"):
        d.rounded_rectangle(
            _c(w - 200, ground_y - 40, w - 40, ground_y + 60), radius=6 * SS, fill=(150, 150, 145)
        )
        d.ellipse(_c(w - 210, ground_y - 150, w - 30, ground_y - 10), fill=(60, 130, 60))
    img = img.convert("RGBA")
    vehicle = spec.get("vehicle")
    neighbours = spec.get("neighbours", 0)
    for k in range(neighbours):
        layer, anchor = _vehicle_layer("bike", color=(120, 120, 130))
        _place(img, layer, anchor, (90 + k * 200, ground_y + 60), scale=0.55)
    if vehicle:
        layer, anchor = _vehicle_layer(vehicle, kickstand=spec.get("kickstand", True))
        state = spec.get("state", "upright")
        x, y = spec.get("at", (w / 2, ground_y + 110))
        scale = spec.get("scale", 0.95)
        if state == "upright":
            _place(img, layer, anchor, (x, y), scale=scale)
        elif state == "fallen":
            # Xe nằm trên mặt đất, nhìn từ trên xuống: thân xe dẹt lại và hơi chéo.
            _place(
                img,
                layer,
                anchor,
                (x, y + 30),
                scale=scale,
                angle=spec.get("angle", 8),
                squash=0.32,
            )
        elif state == "lean":
            _place(img, layer, anchor, (x, y), scale=scale, angle=spec.get("angle", 40))
        elif state == "flip":
            # Đổ ngửa: lật ngược, tay lái chạm đất, bánh xe chổng lên trời.
            _place(img, layer, (layer.width / 2, 36 * SS), (x, y + 20), scale=scale, angle=180)
    img = img.convert("RGB")
    return _finish(img, spec)


# ---------- Hậu kỳ ----------


def _finish(img: Image.Image, spec: dict[str, Any]) -> Image.Image:
    if spec.get("rain"):
        d = ImageDraw.Draw(img)
        rnd = random.Random(7)
        for _ in range(260):
            x, y = rnd.uniform(0, img.width), rnd.uniform(0, img.height)
            d.line([x, y, x - 8 * SS, y + 26 * SS], fill=(200, 210, 225), width=SS)
    img = img.resize((img.width // SS, img.height // SS), Image.Resampling.LANCZOS)
    if spec.get("dark"):
        img = Image.blend(img, Image.new("RGB", img.size, (10, 12, 30)), 0.55)
    if spec.get("blur"):
        img = img.filter(ImageFilter.GaussianBlur(3))
    return img


# ---------- Cảnh theo từng tệp mẫu ----------

RED, BLACK, WHITE, BLUE, YELLOW = (
    (200, 30, 40),
    (30, 30, 30),
    (235, 235, 235),
    (40, 90, 200),
    (240, 190, 30),
)

HELMET_SCENES: dict[str, dict[str, Any]] = {
    "h01-yes.jpg": {"headwear": "helmet_half"},
    "h02-yes.jpg": {"headwear": "helmet_bike", "helmet_color": BLUE},
    "h03-yes.jpg": {"headwear": "helmet_half", "bg": "parking", "closeup": True},
    "h04-yes.jpg": {"headwear": "helmet_full", "view": "side", "helmet_color": WHITE},
    "h05-yes.jpg": {"headwear": "helmet_half", "mask": True, "helmet_color": YELLOW},
    "h06-yes.jpg": {"headwear": "helmet_half", "sunglasses": True},
    "h07-yes.jpg": {"headwear": "helmet_half", "dark": True},
    "h08-yes.jpg": {"headwear": "helmet_half", "helmet_color": BLACK, "uniform": True},
    "h09-yes.jpg": {"headwear": "helmet_half", "blur": True, "helmet_color": BLUE},
    "h10-yes.jpg": {"headwear": "helmet_visor", "helmet_color": WHITE},
    "h11-yes.jpg": {"headwear": "helmet_half", "long_hair": True, "helmet_color": (230, 120, 160)},
    "h12-yes.jpg": {"headwear": "helmet_half", "view": "low", "bg": "sky"},
    "h13-yes.jpg": {"headwear": "helmet_sport", "helmet_color": (20, 160, 90), "view": "side"},
    "h14-yes.jpg": {
        "headwear": "helmet_half",
        "smile": True,
        "closeup": True,
        "helmet_color": YELLOW,
    },
    "h15-yes.jpg": {"headwear": "helmet_half", "bg": "building"},
    "h16-no.jpg": {},
    "h17-no.jpg": {"held": "hand"},
    "h18-no.jpg": {"headwear": "cap"},
    "h19-no.jpg": {"headwear": "bucket"},
    "h20-no.jpg": {"held": "handlebar", "bg": "parking"},
    "h21-no.jpg": {"headwear": "beanie"},
    "h22-no.jpg": {"mask": True},
    "h23-no.jpg": {"held": "seat_only", "bg": "parking"},
    "h24-no.jpg": {"headwear": "hood"},
    "h25-no.jpg": {"headphones": True},
    "h26-no.jpg": {"held": "ground", "helmet_color": BLACK},
    "h27-no.jpg": {"dark": True},
    "h28-no.jpg": {"headwear": "conical"},
    "h29-no.jpg": {"held": "chest", "helmet_color": BLUE},
    "h30-no.jpg": {"view": "side"},
}

RETURN_SCENES: dict[str, dict[str, Any]] = {
    "r01-pass.jpg": {"vehicle": "scooter"},
    "r02-pass.jpg": {"vehicle": "bike", "bg": "rack"},
    "r03-pass.jpg": {"vehicle": "ebike", "bg": "dock", "at": (260, 374)},
    "r04-pass.jpg": {"vehicle": "scooter", "scale": 1.15},
    "r05-pass.jpg": {"vehicle": "bike"},
    "r06-pass.jpg": {"vehicle": "scooter", "dark": True},
    "r07-pass.jpg": {"vehicle": "ebike", "bg": "far", "scale": 0.5, "neighbours": 2},
    "r08-pass.jpg": {"vehicle": "scooter", "blur": True},
    "r09-pass.jpg": {"vehicle": "bike", "bg": "rack", "neighbours": 2, "at": (330, 374)},
    "r10-pass.jpg": {"vehicle": "scooter", "bg": "grass", "at": (320, 350)},
    "r11-pass.jpg": {"vehicle": "ebike", "scale": 1.1},
    "r12-pass.jpg": {"vehicle": "scooter", "rain": True},
    "r13-pass.jpg": {"vehicle": "bike", "bg": "wall"},
    "r14-pass.jpg": {"vehicle": "scooter", "scale": 0.8},
    "r15-pass.jpg": {"vehicle": "ebike", "portrait": True, "scale": 0.75, "at": (240, 470)},
    "r16-fail.jpg": {"vehicle": "scooter", "state": "fallen"},
    "r17-fail.jpg": {"vehicle": "bike", "state": "fallen", "angle": -6},
    "r18-fail.jpg": {
        "vehicle": "ebike",
        "state": "lean",
        "angle": -35,
        "planter": True,
        "kickstand": False,
        "at": (300, 374),
    },
    "r19-fail.jpg": {"vehicle": "scooter", "bg": "sidewalk", "at": (320, 400)},
    "r20-fail.jpg": {
        "vehicle": "bike",
        "bg": "wall",
        "state": "lean",
        "angle": -30,
        "kickstand": False,
    },
    "r21-fail.jpg": {"vehicle": "scooter", "state": "flip"},
    "r22-fail.jpg": {"vehicle": "ebike", "bg": "door", "at": (320, 380)},
    "r23-fail.jpg": {"bg": "sidewalk"},
    "r24-fail.jpg": {"vehicle": "scooter", "bg": "grass", "state": "fallen", "at": (320, 330)},
    "r25-fail.jpg": {"vehicle": "bike", "state": "fallen", "neighbours": 2, "at": (300, 360)},
    "r26-fail.jpg": {"vehicle": "ebike", "bg": "sidewalk", "state": "fallen", "angle": 12},
    "r27-fail.jpg": {"vehicle": "scooter", "bg": "road", "at": (320, 360)},
    "r28-fail.jpg": {"vehicle": "bike", "state": "lean", "angle": -45, "kickstand": False},
    "r29-fail.jpg": {"vehicle": "scooter", "state": "fallen", "angle": -14},
    "r30-fail.jpg": {"vehicle": "ebike", "bg": "rack", "state": "fallen", "angle": 6},
}

SCENES: dict[
    PhotoTask, tuple[dict[str, dict[str, Any]], Callable[[dict[str, Any]], Image.Image]]
] = {
    "helmet": (HELMET_SCENES, _helmet_scene),
    "return": (RETURN_SCENES, _return_scene),
}


_BAD_SPOTS = {"sidewalk", "door", "road"}  # vỉa hè, chắn cửa, lòng đường: trả sai chỗ


def scene_label(task: PhotoTask, spec: dict[str, Any]) -> str:
    """Nhãn suy từ chính nội dung cảnh vẽ, để đối chiếu với cột `label` của CSV."""
    if task == "helmet":
        return "pass" if str(spec.get("headwear", "")).startswith("helmet_") else "fail"
    upright = spec.get("vehicle") and spec.get("state") is None
    return "pass" if upright and spec.get("bg") not in _BAD_SPOTS else "fail"


@dataclass
class SynthSet:
    data_dir: Path
    files: list[Path] = field(default_factory=list)


def generate(task: PhotoTask, data_dir: Path, fixtures: Path) -> SynthSet:
    """Vẽ 30 ảnh của `task` vào `<data_dir>/images/<task>/` và chép tệp nhãn CSV sang cạnh đó, để
    `app.ml.eval.llm.run_eval(task, llm, data_dir)` chấm như bộ ảnh thật.

    Báo lỗi nếu cảnh vẽ và CSV lệch nhau: thiếu hay thừa cảnh, hoặc cảnh vẽ ra khác nhãn."""
    scenes, draw = SCENES[task]
    with (fixtures / f"{task}.csv").open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    files = {r["file"] for r in rows}
    if files != scenes.keys():
        raise ValueError(
            f"cảnh vẽ lệch CSV: thiếu {sorted(files - scenes.keys())}, "
            f"thừa {sorted(scenes.keys() - files)}"
        )
    wrong = [r["file"] for r in rows if scene_label(task, scenes[r["file"]]) != r["label"]]
    if wrong:
        raise ValueError(f"cảnh vẽ khác nhãn CSV: {wrong}")
    out = data_dir / "images" / task
    out.mkdir(parents=True, exist_ok=True)
    shutil.copy(fixtures / f"{task}.csv", data_dir / f"{task}.csv")
    result = SynthSet(data_dir)
    for r in rows:
        path = out / r["file"]
        draw(scenes[r["file"]]).save(path, "JPEG", quality=85)
        result.files.append(path)
    return result


def main(argv: list[str] | None = None) -> int:
    from app.ml.eval.llm import FIXTURES

    parser = argparse.ArgumentParser(prog="app.ml.eval.synth_photos")
    parser.add_argument("--task", required=True, choices=list(SCENES))
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    s = generate(args.task, args.out, FIXTURES)
    print(f"Đã vẽ {len(s.files)} ảnh vào {args.out / 'images' / args.task}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
