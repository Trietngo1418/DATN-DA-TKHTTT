"""Ghép ảnh vệ tinh Esri World Imagery làm mặt đất của trang mở đầu (web/public/modau/dat-*.webp).

Ba lớp: cả vùng (9,4 m mỗi điểm ảnh), hành lang N - B - A (gần 3 m), quanh Cơ sở N (0,6 m). Tọa độ góc của từng lớp ghi
ở `web/src/three/modau/dat.json` theo khung cảnh (mét, +x đông, +z nam). Nguồn: Esri, Vantor, Earthstar Geographics,
and the GIS User Community. Chạy: python tools/models/ve_tinh.py
"""
import io
import json
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
URL = "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/%d/%d/%d"
LON0, LAT0 = 106.640577, 10.706015  # gốc cảnh (web/src/three/geo.ts)
RAD = math.pi / 180
M_LAT = 111132.92 - 559.82 * math.cos(2 * LAT0 * RAD)
E2 = 0.00669437999014
M_LON = RAD * 6378137 * math.cos(LAT0 * RAD) / math.sqrt(1 - E2 * math.sin(LAT0 * RAD) ** 2)

# tên, mức phóng, vùng (x0, z0, x1, z1), cạnh tối đa, chất lượng webp
LAYERS = [
    ("vung", 14, (-9000, -16000, 14000, 8000), 2560, 72),
    ("tuyen", 16, (-1200, -9900, 7400, 1900), 4096, 72),
    ("n", 18, (-650, -650, 650, 750), 2400, 78),
]


# Đám mây trên ảnh: tâm (x, z), bán kính, độ dời tới mảng phố lấy đắp (m).
CLOUDS = [
    (1720, -5000, 520, -900, -900),
    (1780, -4350, 520, 1050, 150),
    (1650, -5750, 420, 900, 0),
    (2650, -3750, 330, 700, 200),
]


def world(x, z, zoom):
    """Điểm cảnh (m) -> tọa độ điểm ảnh Mercator ở mức phóng `zoom`."""
    lon, lat = LON0 + x / M_LON, LAT0 - z / M_LAT
    n = 256 * 2**zoom
    s = math.asinh(math.tan(lat * RAD))
    return (lon + 180) / 360 * n, (1 - s / math.pi) / 2 * n


def tile(args):
    zoom, tx, ty = args
    for _ in range(4):
        try:
            with urllib.request.urlopen(URL % (zoom, ty, tx), timeout=20) as r:
                return tx, ty, Image.open(io.BytesIO(r.read())).convert("RGB")
        except OSError:
            continue
    sys.exit(f"Không tải được ô {zoom}/{ty}/{tx}")


meta = {}
for name, zoom, (x0, z0, x1, z1), cap, quality in LAYERS:
    (l, t), (r, b) = world(x0, z0, zoom), world(x1, z1, zoom)
    jobs = [
        (zoom, i, j)
        for i in range(int(l) // 256, int(r) // 256 + 1)
        for j in range(int(t) // 256, int(b) // 256 + 1)
    ]
    out = Image.new("RGB", (round(r - l), round(b - t)))
    with ThreadPoolExecutor(12) as ex:
        for tx, ty, im in ex.map(tile, jobs):
            out.paste(im, (round(tx * 256 - l), round(ty * 256 - t)))
    k = min(1, cap / max(out.size))
    if k < 1:
        out = out.resize((round(out.width * k), round(out.height * k)), Image.LANCZOS)
    # Mây và bóng mây che phố: đắp bằng mảng phố cách đó `dx`, `dz` m, viền mờ.
    for cx, cz, rad, dx, dz in CLOUDS if name != "n" else []:
        f = out.width / (x1 - x0)
        px, pz, pr = (cx - x0) * f, (cz - z0) * f, rad * f
        box = (round(px - pr), round(pz - pr), round(px + pr), round(pz + pr))
        src = tuple(v + round(d * f) for v, d in zip(box, (dx, dz, dx, dz)))
        size = (box[2] - box[0], box[3] - box[1])
        mask = Image.new("L", size, 0)
        ImageDraw.Draw(mask).ellipse((pr * 0.12, pr * 0.12, pr * 1.88, pr * 1.88), fill=255)
        mask = mask.filter(ImageFilter.GaussianBlur(pr * 0.08))
        out.paste(out.crop(src), box[:2], mask)
    path = ROOT / "web/public/modau" / f"dat-{name}.webp"
    out.save(path, quality=quality, method=5)
    meta[name] = {"box": [x0, z0, x1, z1], "size": list(out.size)}
    print(name, len(jobs), "ô", out.size, path.stat().st_size // 1024, "KB")
text = json.dumps(meta, indent=2) + "\n"
(ROOT / "web/src/three/modau/dat.json").write_text(text, encoding="utf-8", newline="\n")
