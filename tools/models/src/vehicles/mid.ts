// Bản chi tiết vừa của xe đạp điện và xe đạp (đàn xe ở trang mở đầu, máy đứng cách 2–8 m): sinh từ chính bản
// đầy đủ để hình dáng khớp, rút gọn lưới bằng meshoptimizer, pháp tuyến có gãy cạnh; nan hoa (bản đầy đủ là
// texture trong suốt) thay bằng nan hoa hình học; vật liệu bỏ texture (giữ màu, độ nhám trung bình, phủ bóng)
// để GLB nhẹ. Bản rút gọn 1.500 tam giác (khối hộp, vòng xuyến) chỉ hợp khi nhìn từ xa.

import { MeshoptSimplifier } from "meshoptimizer";
import { BoxGeometry, BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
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

/**
 * Nan hoa hình học cho bánh bán kính `rim` (đầu nan ở vành), đùm bán kính `hub` rộng ±`flange`: `count` nan mỗi
 * bên, đan chéo kiểu ba chéo (đầu nan lệch so với hướng tâm). Tâm bánh ở gốc, trục bánh song song Z.
 */
function spokes(rim: number, hub: number, flange: number, count = 14): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const up = new Vector3(0, 1, 0);
  for (const side of [1, -1]) {
    for (let i = 0; i < count; i++) {
      const a = ((i + (side > 0 ? 0 : 0.5)) / count) * Math.PI * 2;
      const lead = (i % 2 ? 1 : -1) * 0.6; // ba chéo: đầu nan ở đùm lệch góc
      const p0 = new Vector3(Math.cos(a + lead) * hub, Math.sin(a + lead) * hub, side * flange);
      const p1 = new Vector3(Math.cos(a) * rim, Math.sin(a) * rim, 0);
      const d = p1.clone().sub(p0);
      const len = d.length();
      const g = new BoxGeometry(0.0022, len, 0.0022);
      const q = new Quaternion().setFromUnitVectors(up, d.normalize());
      g.applyMatrix4(new Matrix4().compose(p0.clone().lerp(p1, 0.5), q, new Vector3(1, 1, 1)));
      parts.push(g.toNonIndexed());
    }
  }
  const merged = mergeGeometries(
    parts.map((g) => {
      g.deleteAttribute("uv");
      return g;
    }),
  );
  if (!merged) throw new Error("Không gộp được nan hoa");
  return merged;
}

const SPOKE_MAT: PbrMaterial = {
  name: "spokes-mid",
  color: "#c9cbcd",
  roughness: 0.3,
  metalness: 1,
};

/** Bản chi tiết vừa của một mô hình xe đạp (đầy đủ → vừa). */
export async function midOf(
  full: ModelSpec,
  name: string,
  ratio: number,
  maxTriangles: number,
): Promise<ModelSpec> {
  await MeshoptSimplifier.ready;
  const walk = (node: SceneNode): SceneNode => {
    const parts: Part[] = [];
    for (const p of node.parts ?? []) {
      if (p.material.name === "spokes") {
        // Bánh nan hoa của bikes.ts: vành trong khoảng R − 0,03, đùm 0,02, mặt bích ±0,018.
        parts.push({ name: p.name, geometry: spokes(0.3, 0.022, 0.026), material: SPOKE_MAT });
        continue;
      }
      // Decal chữ, xích (texture trong suốt): bỏ decal; xích thành ống tối màu rút gọn.
      if (p.material.transparent && p.material.name !== "chain") continue;
      const geometry = simplified(
        p.geometry.clone().applyMatrix4(p.matrix ?? new Matrix4()),
        ratio,
        0.004,
      );
      const material =
        p.material.name === "chain"
          ? { name: "chain-mid", color: "#3a3b3d", roughness: 0.4, metalness: 1 }
          : flatMaterial(p.material);
      parts.push({ name: p.name, geometry, material });
    }
    return { ...node, parts, children: (node.children ?? []).map(walk) };
  };
  return { name, maxTriangles, roots: full.roots.map(walk), extras: { mid: true } };
}
