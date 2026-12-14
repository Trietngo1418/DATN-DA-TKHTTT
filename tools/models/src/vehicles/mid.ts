// Bản chi tiết vừa của xe đạp điện và xe đạp (đàn xe ở trang mở đầu, máy đứng cách 2–8 m): sinh từ chính bản
// đầy đủ để hình dáng khớp, rút gọn lưới bằng meshoptimizer, pháp tuyến có gãy cạnh; nan hoa và lỗ tổ ong của
// lốp (hình mảnh) giữ nguyên lưới; vật liệu bỏ texture (giữ màu, độ nhám trung bình, phủ bóng) để GLB nhẹ.
// Bản rút gọn 1.500 tam giác chỉ hợp khi nhìn từ xa.

import { MeshoptSimplifier } from "meshoptimizer";
import { BufferAttribute, BufferGeometry, Matrix4 } from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { ModelSpec, Part, PbrMaterial, SceneNode } from "../gltf.ts";

/** Độ nhám trung bình của các bản đồ vân (như chi tiết CAD của scooter). */
const GRAIN: Record<string, number> = {
  "grain-soft": 0.34,
  "grain-matte": 0.62,
  brushed: 0.32,
  "rubber-grain": 0.86,
};

function flatMaterial(m: PbrMaterial): PbrMaterial {
  const { roughnessMap, normalMap, normalScale, map, emissiveMap, transparent, ...rest } = m;
  const roughness = roughnessMap ? (GRAIN[roughnessMap.name] ?? m.roughness) : m.roughness;
  return { ...rest, name: `${m.name}-mid`, roughness };
}

/** Rút gọn một lưới: hàn đỉnh trùng, giữ `ratio` số tam giác (sai số tối đa `error` theo cỡ lưới). */
function simplified(geo: BufferGeometry, ratio: number, error: number): BufferGeometry {
  const src = geo.getAttribute("position");
  const pos = new Float32Array(src.count * 3);
  for (let i = 0; i < src.count; i++) pos.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3);
  const index = geo.getIndex();
  const raw = index
    ? Uint32Array.from(index.array)
    : Uint32Array.from({ length: src.count }, (_, i) => i);
  const remap = MeshoptSimplifier.generatePositionRemap(pos, 3);
  let idx: Uint32Array<ArrayBufferLike> = Uint32Array.from(raw, (i) => remap[i]);
  const target = Math.max(12, Math.floor((idx.length * ratio) / 3) * 3);
  if (target < idx.length)
    [idx] = MeshoptSimplifier.simplify(idx, pos, 3, target, error, ["Permissive"]);
  const out = new BufferGeometry();
  out.setAttribute("position", new BufferAttribute(pos, 3));
  out.setIndex(new BufferAttribute(idx, 1));
  return toCreasedNormals(out, (40 * Math.PI) / 180);
}

/** Phần giữ nguyên lưới ở bản vừa (theo tên phần của bản đầy đủ). */
const KEEP = /_(spokes|holes)$/;

/** Bản chi tiết vừa của một mô hình xe đạp (đầy đủ → vừa). */
export async function midOf(
  full: ModelSpec,
  name: string,
  ratio: number,
  maxTriangles: number,
  error = 0.004,
): Promise<ModelSpec> {
  await MeshoptSimplifier.ready;
  const walk = (node: SceneNode): SceneNode => {
    const parts: Part[] = [];
    for (const p of node.parts ?? []) {
      if (KEEP.test(p.name)) {
        // Nan hoa, lỗ tổ ong của lốp: hình mảnh, rút gọn là mất hẳn; giữ nguyên lưới.
        parts.push({ ...p, material: flatMaterial(p.material) });
        continue;
      }
      // Decal chữ, nhãn QR (texture trong suốt): bỏ.
      if (p.material.transparent) continue;
      const geometry = simplified(
        p.geometry.clone().applyMatrix4(p.matrix ?? new Matrix4()),
        ratio,
        error,
      );
      parts.push({ name: p.name, geometry, material: flatMaterial(p.material) });
    }
    return { ...node, parts, children: (node.children ?? []).map(walk) };
  };
  return { name, maxTriangles, roots: full.roots.map(walk), extras: { mid: true } };
}
