// Mũ bảo hiểm nửa đầu có lưỡi trai ngắn (kiểu phổ biến ở Việt Nam), đi kèm xe đạp điện của đội xe: dùng cho
// màn chụp ảnh đội mũ (FR-48) trong bản thử cổng b 13/12/2026. Vỏ nhựa trắng bóng, sọc giữa màu xanh ngọc của
// đội xe, chữ UEH hai bên hông, viền cao su đen, lót mút đen, quai cài thả dưới.
//
// Cỡ mũ người lớn cỡ M: dài 0,27 m, rộng 0,23 m, cao 0,14 m. Hệ trục: mét, Y lên, trán hướng +X, gốc ở tâm vành.
import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import type { ModelSpec, PbrMaterial } from "../gltf.ts";
import { decal, merge, tr, tube } from "../lib/shapes.ts";
import { wordDecal } from "../lib/textures.ts";
import { mat } from "./ktx.ts";

const A = 0.138; // nửa dài (trước – sau)
const B = 0.145; // cao vỏ từ vành tới đỉnh, tính theo elip
const C = 0.118; // nửa rộng
/** Góc vành theo hướng quanh đầu: trán cao (vành ngắn), gáy thấp (vành ôm xuống). th = 0 là trán. */
const rimPhi = (th: number) => Math.PI * (0.47 + 0.07 * (1 - Math.cos(th)) * 0.5);

/** Điểm trên vỏ theo hướng th (quanh trục đứng) và phi (từ đỉnh xuống), phình thêm `k`. */
function shellPt(th: number, phi: number, k = 1): Vector3 {
  return new Vector3(
    A * k * Math.sin(phi) * Math.cos(th) - 0.008,
    B * k * Math.cos(phi) - 0.075,
    C * k * Math.sin(phi) * Math.sin(th),
  );
}

/** Mặt vỏ trên dải hướng th0–th1, từ đỉnh tới vành (t = 0–tEnd của rimPhi). */
function shellPatch(
  th0: number,
  th1: number,
  k: number,
  nTh: number,
  nPhi: number,
  tEnd = 1,
  inward = false,
): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= nTh; i++) {
    const th = th0 + ((th1 - th0) * i) / nTh;
    for (let j = 0; j <= nPhi; j++) {
      const t = (j / nPhi) * tEnd;
      const p = shellPt(th, rimPhi(th) * t, k);
      pos.push(p.x, p.y, p.z);
      uv.push(i / nTh, t);
    }
  }
  const row = nPhi + 1;
  for (let i = 0; i < nTh; i++)
    for (let j = 0; j < nPhi; j++) {
      const a = i * row + j;
      const b = a + row;
      if (inward) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Lưỡi trai: dải cong theo vành trán, chìa ra trước, chúc nhẹ xuống; hai mặt. */
function visor(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const n = 24;
  const span = (62 * Math.PI) / 180;
  const ring: [Vector3, Vector3][] = [];
  for (let i = 0; i <= n; i++) {
    const th = -span + (2 * span * i) / n;
    const base = shellPt(th, rimPhi(th) * 0.93, 1.01);
    const out = new Vector3(Math.cos(th), 0, Math.sin(th) * 0.85).normalize();
    const reach = 0.058 * Math.cos((th / span) * Math.PI * 0.5) ** 0.6;
    ring.push([
      base,
      base
        .clone()
        .addScaledVector(out, reach)
        .add(new Vector3(0, -0.016 - reach * 0.12, 0)),
    ]);
  }
  for (const [off, flip] of [
    [0.0025, false],
    [-0.0025, true],
  ] as const)
    for (let i = 0; i < n; i++) {
      const [a0, a1] = ring[i];
      const [b0, b1] = ring[i + 1];
      const q = flip ? [a0, b0, a1, a1, b0, b1] : [a0, a1, b0, b0, a1, b1];
      for (const p of q) {
        pos.push(p.x, p.y + off, p.z);
        uv.push(0, 0);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

const MM = {
  shell: mat("mu-shell", "#f4f3ef", 0.18, 0, { clearcoat: 1, clearcoatRoughness: 0.05 }),
  stripe: mat("mu-stripe", "#005f69", 0.22, 0, { clearcoat: 1, clearcoatRoughness: 0.06 }),
  trim: mat("mu-trim", "#141414", 0.6),
  liner: mat("mu-liner", "#1f1f21", 0.95, 0, { doubleSided: true }),
  visor: mat("mu-visor", "#1a1b1d", 0.35, 0, { doubleSided: true }),
  strap: mat("mu-strap", "#202124", 0.8),
  buckle: mat("mu-buckle", "#2a2b2e", 0.4),
  word: mat("mu-word", "#ffffff", 0.3, 0, {
    map: wordDecal("mu-tex-ueh", "UEH", "#005f69", 128),
    transparent: true,
  }),
} satisfies Record<string, PbrMaterial>;

export function muModel(): ModelSpec {
  const shell = shellPatch(0, Math.PI * 2, 1, 96, 36);
  // Sọc giữa trán – gáy: dải vỏ hẹp phình nhẹ lên trên mặt vỏ.
  const stripe = merge([
    shellPatch(-0.11, 0.11, 1.006, 8, 36, 0.96),
    shellPatch(Math.PI - 0.11, Math.PI + 0.11, 1.006, 8, 36, 0.96),
  ]);
  const liner = shellPatch(0, Math.PI * 2, 0.9, 64, 24, 1, true);
  // Viền cao su theo mép vành.
  const rimPts = Array.from({ length: 73 }, (_, i) => {
    const th = (i / 72) * Math.PI * 2;
    return shellPt(th, rimPhi(th), 0.98);
  });
  const rim = tube(rimPts, 0.0085, 10, 144, false);
  // Hai quai từ sau tai thả xuống, gặp nhau ở khóa cài dưới cằm (đang mở, thả lỏng).
  const strapPts = (s: number) => {
    const th = s * (Math.PI / 2 + 0.25);
    const top = shellPt(th, rimPhi(th), 0.96);
    return [
      top,
      top.clone().add(new Vector3(0.01, -0.07, -s * 0.012)),
      new Vector3(0.03, -0.2, s * 0.05),
      new Vector3(0.045, -0.23, s * 0.022),
    ];
  };
  const straps = merge([
    tube(strapPts(1), 0.0055, 8, 40, true),
    tube(strapPts(-1), 0.0055, 8, 40, true),
  ]);
  const buckle = merge([
    tube([new Vector3(0.04, -0.235, 0.03), new Vector3(0.05, -0.24, 0.0)], 0.009, 10, 4, true),
    tube(
      [new Vector3(0.05, -0.238, -0.004), new Vector3(0.056, -0.232, -0.03)],
      0.008,
      10,
      4,
      true,
    ),
  ]);
  // Chữ UEH hai bên hông, áp tiếp tuyến với vỏ.
  const words = [1, -1].map((s) => {
    const th = s * (Math.PI / 2 - 0.05);
    const p = shellPt(th, rimPhi(th) * 0.62, 1.012);
    return decal(0.1, 0.034).applyMatrix4(tr(p.x, p.y, p.z, -0.42, s === 1 ? 0 : Math.PI, 0));
  });
  return {
    name: "mu",
    maxTriangles: 40_000,
    roots: [
      {
        name: "mu_bao_hiem",
        parts: [
          { name: "mu_shell", geometry: shell, material: MM.shell },
          { name: "mu_stripe", geometry: stripe, material: MM.stripe },
          { name: "mu_liner", geometry: liner, material: MM.liner },
          { name: "mu_rim", geometry: rim, material: MM.trim },
          { name: "mu_visor", geometry: visor(), material: MM.visor },
          { name: "mu_straps", geometry: straps, material: MM.strap },
          { name: "mu_buckle", geometry: buckle, material: MM.buckle },
          { name: "mu_word", geometry: merge(words), material: MM.word },
        ],
      },
    ],
  };
}
