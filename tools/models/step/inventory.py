"""Kiểm kê cụm lắp STEP của xe: tên lá, hộp bao (mm), số tam giác ở độ lệch cho trước.

Chạy bằng venv của BanVe_Scooter (đã có OCP):
  ../../BanVe_Scooter/.venv/Scripts/python.exe step/inventory.py [deflection_mm]
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "..", "BanVe_Scooter", "scripts"))
import config as C  # noqa: E402
from OCP.Bnd import Bnd_Box  # noqa: E402
from OCP.BRepBndLib import BRepBndLib  # noqa: E402
from OCP.BRepMesh import BRepMesh_IncrementalMesh  # noqa: E402
from OCP.BRep import BRep_Tool  # noqa: E402
from OCP.TopAbs import TopAbs_FACE  # noqa: E402
from OCP.TopExp import TopExp_Explorer  # noqa: E402
from OCP.TopLoc import TopLoc_Location  # noqa: E402
from OCP.TopoDS import TopoDS  # noqa: E402
from tcvn.asm import load_assembly  # noqa: E402

defl = float(sys.argv[1]) if len(sys.argv) > 1 else 0.5
comps = load_assembly(C.step("mophongchuyendong.step"), depth=99)
total = 0
for c in comps:
    s = c["shape"]
    BRepMesh_IncrementalMesh(s, defl, False, 0.5, True)
    n = 0
    ex = TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        t = BRep_Tool.Triangulation_s(TopoDS.Face(ex.Current()), TopLoc_Location())
        if t is not None:
            n += t.NbTriangles()
        ex.Next()
    b = Bnd_Box()
    BRepBndLib.Add_s(s, b)
    a, z = b.CornerMin(), b.CornerMax()
    x0, y0, z0, x1, y1, z1 = a.X(), a.Y(), a.Z(), z.X(), z.Y(), z.Z()
    total += n
    print(f"{n:7d}  {c['path'][:70]:70s} X[{x0:.0f}..{x1:.0f}] Y[{y0:.0f}..{y1:.0f}] Z[{z0:.0f}..{z1:.0f}]")
print("tong", total, "la", len(comps))
