"""Chuyển cụm lắp STEP của xe scooter (thiết kế của nhóm, SolidWorks) thành lưới tam giác cho đường ống GLB.

Đầu vào: `#12 xe điện (1)/#12 xe điện/Step_1/Step_1/mophongchuyendong.step` (cụm mô phỏng chuyển động).
Đầu ra: `tools/models/data/scooter-n05.mesh.bin` + `.json` (mỗi chi tiết lá: tên, đường dẫn, đoạn đỉnh và chỉ mục).

Hệ trục đầu ra: mét, Y lên, đầu xe hướng +X, gốc ở giữa hai điểm chạm đất của bánh, Z là bề ngang xe.
Trong file STEP: mm, Z lên, đầu xe hướng +Y. Cụm lắp đang nghiêng nhẹ (giảm xóc sau nén), nên xe được
xoay quanh trục ngang cho hai bánh cùng chạm đất.

Chạy bằng venv của BanVe_Scooter (đã có OCP):
  ../../BanVe_Scooter/.venv/Scripts/python.exe step/export_mesh.py
"""
import json
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "..", "BanVe_Scooter", "scripts"))
import config as C  # noqa: E402
from OCP.BRep import BRep_Tool  # noqa: E402
from OCP.BRepMesh import BRepMesh_IncrementalMesh  # noqa: E402
from OCP.TopAbs import TopAbs_FACE, TopAbs_REVERSED  # noqa: E402
from OCP.TopExp import TopExp_Explorer  # noqa: E402
from OCP.TopLoc import TopLoc_Location  # noqa: E402
from OCP.TopoDS import TopoDS  # noqa: E402
from tcvn.asm import load_assembly  # noqa: E402

OUT = os.path.join(HERE, "..", "data")

# Độ lệch dây cung (mm) theo chi tiết: chi tiết lộ ra cận cảnh mịn, chi tiết nhỏ hoặc khuất thô hơn
# để cả xe nằm trong ngân sách tam giác. Khớp theo chuỗi con trong đường dẫn cây lắp.
DEFLECTION = [
    ("vdsvmsd", 2.5, 1.0),  # chùm chìa khóa
    ("Brake.step", 1.2, 0.8),  # tay phanh
    ("Off road tire", 0.9, 0.7),
    ("Drum brake", 0.8, 0.7),
    ("Compression Spring", 0.8, 0.7),
    ("Bearing", 1.0, 0.9),
    ("Screw", 1.0, 0.9),
    ("Wheel assembly", 0.6, 0.6),
    ("IEC320", 0.8, 0.8),
    ("Switch", 0.6, 0.8),
    ("E30561", 0.6, 0.8),
    ("mx grip", 0.5, 0.6),
    ("Shock Absorber", 0.6, 0.6),
]
DEFAULT_DEFLECTION = (0.3, 0.4)  # (mm, rad)


# Bản mịn cho cận cảnh trang mở đầu (`--hero`): chia lưới theo góc nhỏ để ống, tay nắm, vành, lò xo tròn thật.
HERO = "--hero" in sys.argv
NAME = "scooter-hero" if HERO else "scooter-n05"
HERO_DEFLECTION = [
    ("vdsvmsd", 0.6, 0.5),
    ("Brake.step", 0.25, 0.3),
    ("Off road tire", 0.5, 0.45),
    ("Compression Spring", 0.15, 0.22),
    ("Bearing", 0.3, 0.25),
    ("Screw", 0.2, 0.3),
    ("IEC320", 0.3, 0.35),
]


def deflection(path: str) -> tuple[float, float]:
    if HERO:
        for key, d, a in HERO_DEFLECTION:
            if key in path:
                return d, a
        return 0.12, 0.16
    for key, d, a in DEFLECTION:
        if key in path:
            return d, a
    return DEFAULT_DEFLECTION


def leaf_mesh(shape, defl):
    BRepMesh_IncrementalMesh(shape, defl[0], False, defl[1], True)
    pos, idx = [], []
    ex = TopExp_Explorer(shape, TopAbs_FACE)
    while ex.More():
        face = TopoDS.Face(ex.Current())
        loc = TopLoc_Location()
        tri = BRep_Tool.Triangulation_s(face, loc)
        if tri is not None:
            trsf = loc.Transformation()
            base = len(pos)
            for i in range(1, tri.NbNodes() + 1):
                p = tri.Node(i).Transformed(trsf)
                pos.append((p.X(), p.Y(), p.Z()))
            flip = face.Orientation() == TopAbs_REVERSED
            for i in range(1, tri.NbTriangles() + 1):
                a, b, c = tri.Triangle(i).Get()
                if flip:
                    b, c = c, b
                idx.append((base + a - 1, base + b - 1, base + c - 1))
        ex.Next()
    return np.array(pos, dtype=np.float64).reshape(-1, 3), np.array(idx, dtype=np.uint32).reshape(-1, 3)


def main():
    comps = load_assembly(C.step("mophongchuyendong.step"), depth=99)
    leaves = []
    for c in comps:
        p, i = leaf_mesh(c["shape"], deflection(c["path"]))
        if len(i) == 0:
            continue
        leaves.append(dict(name=c["name"], path=c["path"], pos=p, idx=i))

    # Hai lốp: chi tiết lớn nhất của cụm bánh; điểm thấp nhất của mỗi lốp là điểm chạm đất.
    tires = sorted(
        (lf for lf in leaves if "scooter wheel" in lf["path"]),
        key=lambda lf: -len(lf["idx"]),
    )[:2]
    lows = []
    for t in tires:
        p = t["pos"]
        lows.append(p[np.argmin(p[:, 2])])
    lows.sort(key=lambda q: q[1])  # theo Y: sau rồi trước
    rear, front = lows
    tilt = math.atan2(front[2] - rear[2], front[1] - rear[1])  # góc nghiêng trong mặt Y–Z
    cos, sin = math.cos(-tilt), math.sin(-tilt)
    mid = (rear + front) / 2
    allp = np.concatenate([lf["pos"] for lf in leaves])
    cx = (allp[:, 0].min() + allp[:, 0].max()) / 2

    def convert(p):
        y = p[:, 1] - mid[1]
        z = p[:, 2] - mid[2]
        y2 = y * cos - z * sin
        z2 = y * sin + z * cos
        # STEP (X ngang, Y tới, Z lên) -> (X tới, Y lên, Z ngang): giữ hệ tay phải.
        return np.stack([y2, z2, p[:, 0] - cx], axis=1) / 1000.0

    os.makedirs(OUT, exist_ok=True)
    blob = bytearray()
    meta = []
    for lf in leaves:
        p = convert(lf["pos"]).astype(np.float32)
        i = lf["idx"].astype(np.uint32)
        po = len(blob)
        blob += p.tobytes()
        io = len(blob)
        blob += i.tobytes()
        meta.append(
            dict(
                name=lf["name"],
                path=lf["path"],
                positions=[po, int(p.shape[0])],
                indices=[io, int(i.size)],
                min=[round(float(v), 5) for v in p.min(axis=0)],
                max=[round(float(v), 5) for v in p.max(axis=0)],
            )
        )
    with open(os.path.join(OUT, f"{NAME}.mesh.bin"), "wb") as f:
        f.write(blob)
    with open(os.path.join(OUT, f"{NAME}.mesh.json"), "w", encoding="utf-8") as f:
        json.dump(
            dict(
                source="mophongchuyendong.step",
                note="Sinh bằng tools/models/step/export_mesh.py; đừng sửa tay.",
                tiltDeg=round(math.degrees(tilt), 3),
                parts=meta,
            ),
            f,
            ensure_ascii=False,
            indent=1,
        )
    tris = sum(len(lf["idx"]) for lf in leaves)
    allc = convert(allp)
    print(f"{len(leaves)} chi tiết, {tris} tam giác, nghiêng {math.degrees(tilt):.2f}°, {len(blob)/1024:.0f} KB")
    print("hộp bao (m):", allc.min(axis=0).round(3), allc.max(axis=0).round(3))


if __name__ == "__main__":
    main()
