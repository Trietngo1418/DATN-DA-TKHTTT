// Vật thể lặp lại của Cơ sở N, mỗi loại một lưới vẽ nhiều bản (EXT_mesh_gpu_instancing).
// Cây tán nhiều khối gợn sóng có màu theo đỉnh (tối ở đáy và trong lòng tán, sáng ở ngọn) để tán có khối,
// ba loài, hai mức chi tiết (gần tuyến và ở xa); cau vua có thân phình, bẹ xanh, tàu lá có lá chét; hàng
// rào cắt tỉa; đèn đĩa; ghế đá; cột chắn. Đơn vị mét, gốc ở chân vật, Y lên.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Part, PbrMaterial } from "../gltf.ts";
import { M } from "../lib/materials.ts";
import { merge, roundedBox, tube } from "../lib/shapes.ts";
import { token } from "../tokens.ts";

export function rng(seed: number) {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gộp các lưới có chỉ mục, giữ position, normal và color. */
function mergeColored(parts: BufferGeometry[]): BufferGeometry {
  for (const g of parts)
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "color"].includes(name)) g.deleteAttribute(name);
  const m = mergeGeometries(parts, false);
  if (!m) throw new Error("Không gộp được lưới có màu theo đỉnh");
  return m;
}

/** Tô màu theo đỉnh bằng hàm của vị trí và pháp tuyến (RGB tuyến tính, 0–1). */
function paint(g: BufferGeometry, fn: (p: Vector3, n: Vector3) => [number, number, number]): void {
  const pos = g.getAttribute("position");
  const nor = g.getAttribute("normal");
  const col = new Float32Array(pos.count * 3);
  const p = new Vector3();
  const n = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    col.set(
      fn(p, n).map((v) => Math.max(0, Math.min(1, v))),
      i * 3,
    );
  }
  g.setAttribute("color", new BufferAttribute(col, 3));
}

/** Khối tán: cầu đa diện chia mịn, gợn theo nhiễu, đỉnh hàn lại để đổ bóng trơn. */
function blob(r: number, seed: number, detail: number, squash = 0.86): BufferGeometry {
  let g: BufferGeometry = new IcosahedronGeometry(1, detail);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 2.7 + seed * 1.3) * Math.sin(v.z * 3.3 - seed);
    const k = 1 + 0.13 * n + 0.05 * Math.sin(v.x * 7 + v.z * 5 + seed * 2.1);
    const flat = v.y < -0.3 ? 0.8 : 1;
    p.setXYZ(i, v.x * r * k, v.y * r * k * squash * flat, v.z * r * k);
  }
  g.computeVertexNormals();
  return g;
}

type Blob = [x: number, y: number, z: number, r: number];

/** Bố cục các khối tán của ba loài: tròn (xà cừ), xòe rộng (còng), cao (sao). Đơn vị bán kính tán. */
function crownLayout(species: number, count: number): Blob[] {
  const r = rng(101 + species * 13);
  const out: Blob[] = [];
  if (species === 0) {
    out.push([0, 0, 0, 1]);
    for (let i = 1; i < count; i++) {
      const a = (i / (count - 1)) * Math.PI * 2 + r() * 0.5;
      const up = -0.15 + r() * 0.75;
      const d = 0.62 * Math.sqrt(1 - Math.min(0.8, up * up));
      out.push([Math.cos(a) * d, up, Math.sin(a) * d, 0.52 + r() * 0.2]);
    }
  } else if (species === 1) {
    out.push([0, 0.12, 0, 0.82]);
    for (let i = 1; i < count; i++) {
      const a = (i / (count - 1)) * Math.PI * 2 + r() * 0.4;
      const d = 0.75 + r() * 0.35;
      out.push([Math.cos(a) * d, -0.08 + r() * 0.3, Math.sin(a) * d, 0.5 + r() * 0.2]);
    }
  } else {
    const levels = Math.max(3, count - 2);
    for (let i = 0; i < levels; i++) {
      const t = i / (levels - 1);
      out.push([(r() - 0.5) * 0.3, -0.25 + t * 1.5, (r() - 0.5) * 0.3, 0.78 - t * 0.36]);
    }
    for (let i = levels; i < count; i++) {
      const a = r() * Math.PI * 2;
      out.push([Math.cos(a) * 0.5, 0.1 + r() * 0.5, Math.sin(a) * 0.5, 0.46]);
    }
  }
  return out;
}

/** Gộp lưới giữ position, normal, uv, color (lưới thiếu uv hay color thì điền 0 và trắng). */
function mergeFull(parts: BufferGeometry[]): BufferGeometry {
  const norm = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    const n = g.getAttribute("position").count;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    if (!g.getAttribute("uv"))
      g.setAttribute("uv", new BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.getAttribute("color"))
      g.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "uv", "color"].includes(name)) g.deleteAttribute(name);
    return g;
  });
  const m = mergeGeometries(norm, false);
  if (!m) throw new Error("Không gộp được lưới tán cây");
  return m;
}

/**
 * Lớp thẻ lá phủ quanh một khối tán: mỗi thẻ là hình vuông dựng hai mặt (hai chiều quấn, pháp tuyến cùng
 * hướng ra ngoài tán, nên mặt sau không bị lật tối như vật liệu hai mặt). Pháp tuyến lấy theo hướng từ tâm
 * cả tán ra ngoài, nghiêng lên trời một chút: nắng loang mềm trên tán, không lộ mặt phẳng của từng thẻ.
 * Màu theo đỉnh: thẻ ở đáy và trong lòng tán tối hơn.
 */
function leafShell(
  c: Vector3,
  r: number,
  cards: number,
  crown: Vector3,
  y0: number,
  y1: number,
  rnd: () => number,
): BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const tmp = new Vector3();
  for (let i = 0; i < cards; i++) {
    // Điểm trên mặt cầu (phân bố đều), lùi vào trong một chút ngẫu nhiên.
    const zz = rnd() * 2 - 1;
    const t = rnd() * Math.PI * 2;
    const rr = Math.sqrt(1 - zz * zz);
    const dir = new Vector3(rr * Math.cos(t), zz * 0.86, rr * Math.sin(t));
    const p = c.clone().addScaledVector(dir, r * (0.62 + rnd() * 0.42));
    const size = r * (0.62 + rnd() * 0.36);
    // Trục của thẻ: hai véc-tơ ngẫu nhiên vuông góc nhau.
    const u = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    const v = new Vector3()
      .crossVectors(u, new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5))
      .normalize();
    if (v.lengthSq() < 1e-6) continue;
    const n = tmp
      .copy(p)
      .sub(crown)
      .normalize()
      .multiplyScalar(0.8)
      .add(new Vector3(0, 0.35, 0))
      .normalize();
    const h = Math.max(0, Math.min(1, (p.y - y0) / (y1 - y0)));
    const radial = Math.min(1, p.clone().setY(0).distanceTo(crown.clone().setY(0)) / (r * 1.6));
    const shade = (0.5 + 0.5 * h ** 0.8) * (0.8 + 0.2 * radial);
    const corners = [
      [-1, -1, 0, 1],
      [1, -1, 1, 1],
      [1, 1, 1, 0],
      [-1, 1, 0, 0],
    ];
    const vert = (k: number) => {
      const [a, b, s, w] = corners[k];
      return {
        p: p
          .clone()
          .addScaledVector(u, (a * size) / 2)
          .addScaledVector(v, (b * size) / 2),
        uv: [s, w],
      };
    };
    for (const order of [
      [0, 1, 2, 0, 2, 3],
      [0, 2, 1, 0, 3, 2],
    ]) {
      for (const k of order) {
        const q = vert(k);
        pos.push(q.p.x, q.p.y, q.p.z);
        nor.push(n.x, n.y, n.z);
        uv.push(q.uv[0], q.uv[1]);
        col.push(shade, shade, shade);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return g;
}

/**
 * Cây chuẩn cao khoảng 7–8 m, ba loài theo bố cục khối tán. `hi` là bản cho cây gần tuyến (nhiều khối,
 * nhiều thẻ lá), còn lại là bản ở xa. Gồm thân có cành vươn tới từng khối tán, lõi tán sẫm (che khe giữa
 * các thẻ lá) và lớp thẻ lá dùng texture lá, alpha cắt.
 */
export function treeGeometry(
  species: number,
  hi: boolean,
): { trunk: BufferGeometry; core: BufferGeometry; leaves: BufferGeometry } {
  const R = 2.5;
  const top = species === 2 ? 3.1 : 2.5;
  const cy = top + R * 0.7;
  const layout = crownLayout(species, hi ? 9 : 5);
  const ys = layout.map(([, y, , r]) => [cy + (y - r * 0.86) * R, cy + (y + r * 0.86) * R]);
  const y0 = Math.min(...ys.map((v) => v[0]));
  const y1 = Math.max(...ys.map((v) => v[1]));
  const crown = new Vector3(0, (y0 + y1) / 2, 0);
  const rnd = rng(500 + species * 37 + (hi ? 1 : 0));
  const cores: BufferGeometry[] = [];
  const shells: BufferGeometry[] = [];
  layout.forEach(([x, y, z, r], i) => {
    const c = new Vector3(x * R, cy + y * R, z * R);
    const core = blob(R * r * 0.44, species * 10 + i, hi ? 1 : 0).translate(c.x, c.y, c.z);
    paint(core, (p) => {
      const h = (p.y - y0) / (y1 - y0);
      const s = 0.3 + 0.35 * h;
      return [s, s, s];
    });
    cores.push(core);
    shells.push(leafShell(c, R * r, Math.round((hi ? 52 : 20) * r * r + 6), crown, y0, y1, rnd));
  });
  // Thân thon, cành từ thân vươn tới tâm của từng khối tán phụ.
  const trunkParts: BufferGeometry[] = [
    new LatheGeometry(
      [
        new Vector2(0.34, 0),
        new Vector2(0.22, 0.35),
        new Vector2(0.17, 1.2),
        new Vector2(0.14, top + 0.9),
      ],
      hi ? 10 : 6,
    ),
  ];
  layout.slice(1, hi ? 7 : 4).forEach(([x, y, z]) => {
    const end = new Vector3(x * R * 0.8, cy + y * R * 0.8, z * R * 0.8);
    const start = new Vector3(0, top - 0.2 + rnd() * 0.6, 0);
    const mid = start
      .clone()
      .lerp(end, 0.5)
      .add(new Vector3(0, 0.4, 0));
    // Cây ở xa: cành bốn cạnh, hai đoạn (khuất trong tán, bớt tam giác GPU vẽ).
    trunkParts.push(tube([start, mid, end], hi ? 0.08 : 0.07, hi ? 5 : 4, hi ? 3 : 2, false));
  });
  return { trunk: merge(trunkParts), core: mergeColored(cores), leaves: mergeFull(shells) };
}

/** Một tàu lá cau vua: sống lá vòm rồi rủ, hai hàng lá chét hẹp rủ xuống; trục +X. */
function frond(len: number, seed: number): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const spine = (t: number): [number, number, number] => [
    len * t,
    len * (0.5 * t - 0.92 * t * t) + seed * 0.015,
    0,
  ];
  const dark: [number, number, number] = [0.42, 0.5, 0.36];
  const light: [number, number, number] = [0.95, 1, 0.7];
  const mix = (t: number) => dark.map((d, i) => d + (light[i] - d) * t);
  const tri = (a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) => {
    pos.push(...a, ...b, ...c);
    col.push(...ca, ...cb, ...cc);
  };
  // Sống lá: dải mảnh hai mặt.
  const seg = 10;
  for (let i = 0; i < seg; i++) {
    const a = spine(i / seg);
    const b = spine((i + 1) / seg);
    const w = 0.035 * (1 - i / seg) + 0.01;
    tri([a[0], a[1], -w], [a[0], a[1], w], [b[0], b[1], w], mix(0.1), mix(0.1), mix(0.1));
    tri([a[0], a[1], -w], [b[0], b[1], w], [b[0], b[1], -w], mix(0.1), mix(0.1), mix(0.1));
  }
  // Lá chét: tam giác hẹp, dài nhất ở giữa tàu, rủ xuống ở ngọn.
  const n = 22;
  for (let i = 1; i <= n; i++) {
    const t = 0.1 + (0.9 * i) / (n + 1);
    const p = spine(t);
    const q = spine(t + 0.035);
    const ll = 0.16 + 0.78 * Math.sin(Math.PI * t) ** 0.6;
    for (const s of [-1, 1]) {
      const tip = [p[0] + ll * 0.25, p[1] - ll * 0.42 - 0.04, s * ll * 0.86];
      const order = s > 0 ? [p, q, tip] : [q, p, tip];
      tri(order[0], order[1], order[2], mix(0.25), mix(0.25), mix(0.9));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** Cau vua cao khoảng 9 m: thân xám phình ở gốc và giữa, bẹ xanh, mười hai tàu lá. */
export function palmGeometry(): {
  trunk: BufferGeometry;
  shaft: BufferGeometry;
  fronds: BufferGeometry;
} {
  const h = 7.4;
  const trunk = new LatheGeometry(
    [
      new Vector2(0.36, 0),
      new Vector2(0.27, 0.5),
      new Vector2(0.22, 1.6),
      new Vector2(0.25, 3.4),
      new Vector2(0.21, 5.4),
      new Vector2(0.17, h),
    ],
    12,
  );
  const shaft = new LatheGeometry(
    [
      new Vector2(0.17, h),
      new Vector2(0.2, h + 0.35),
      new Vector2(0.17, h + 1.1),
      new Vector2(0.09, h + 1.5),
    ],
    12,
  );
  const r = rng(91);
  const leaves: BufferGeometry[] = [];
  for (let k = 0; k < 12; k++) {
    const g = frond(3.1 + r() * 0.6, k).applyMatrix4(
      new Matrix4()
        .makeTranslation(0, h + 1.25, 0)
        .multiply(new Matrix4().makeRotationY((k / 12) * Math.PI * 2 + r() * 0.3))
        .multiply(new Matrix4().makeRotationZ(0.2 + (k % 3) * 0.22 + r() * 0.15)),
    );
    leaves.push(g);
  }
  const fronds = mergeGeometries(leaves, false);
  if (!fronds) throw new Error("Không gộp được tàu lá");
  return { trunk, shaft, fronds };
}

/** Đoạn hàng rào cắt tỉa dài 2 m: khối bo gợn nhẹ, đáy tối. */
export function hedgeGeometry(height = 0.9, width = 0.8): BufferGeometry {
  let g: BufferGeometry = new BoxGeometry(2.08, height, width, 8, 3, 3);
  g.deleteAttribute("normal");
  g.deleteAttribute("uv");
  g = mergeVertices(g);
  const p = g.getAttribute("position");
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Bo các cạnh trên và gợn bề mặt.
    const ey = Math.max(0, v.y / (height / 2));
    const ez = Math.abs(v.z) / (width / 2);
    const round = 1 - 0.14 * ey * ez;
    const bump = 0.035 * Math.sin(v.x * 9 + v.z * 13) * Math.sin(v.y * 11 + v.x * 3);
    p.setXYZ(i, v.x, v.y * round + bump * ey + height / 2, v.z * round + bump);
  }
  g.computeVertexNormals();
  paint(g, (q, n) => {
    const s = (0.45 + 0.55 * (q.y / height)) * (0.85 + 0.15 * (n.y * 0.5 + 0.5));
    return [s, s, s * 0.92];
  });
  return g;
}

/** Bụi cây tròn thấp. */
export function shrubGeometry(): BufferGeometry {
  const g = mergeColored(
    (
      [
        [0, 0.45, 0, 0.55],
        [0.4, 0.38, 0.1, 0.4],
        [-0.35, 0.36, -0.15, 0.42],
      ] as Blob[]
    ).map(([x, y, z, r], i) => {
      const b = blob(r, 40 + i, 1, 0.8).translate(x, y, z);
      paint(b, (p) => {
        const s = 0.42 + 0.58 * Math.min(1, p.y / 0.9);
        return [s, s, s * 0.9];
      });
      return b;
    }),
  );
  return g;
}

/** Đèn đĩa cao 7 m như ở Cơ sở N: cột thon, chân đế, vành đĩa lớn có các mô-đun đèn bên dưới. */
export function lampGeometry(): { body: BufferGeometry; lens: BufferGeometry } {
  const body = merge([
    new CylinderGeometry(0.2, 0.26, 0.5, 16).translate(0, 0.25, 0),
    new CylinderGeometry(0.06, 0.11, 6.4, 12).translate(0, 3.7, 0),
    new CylinderGeometry(0.16, 0.06, 0.25, 12).translate(0, 6.98, 0),
    // Vành đĩa: mặt trên phẳng, mép vát.
    new CylinderGeometry(0.78, 0.7, 0.1, 40).translate(0, 7.15, 0),
    new CylinderGeometry(0.3, 0.78, 0.06, 40).translate(0, 7.23, 0),
  ]);
  const lens = new CylinderGeometry(0.64, 0.64, 0.02, 40).translate(0, 7.09, 0);
  return { body, lens };
}

/** Ghế đá có tựa: mặt ngồi và tựa bằng gỗ, chân đá. */
export function benchGeometry(): { wood: BufferGeometry; stone: BufferGeometry } {
  const wood = merge([
    roundedBox(1.7, 0.06, 0.46, 0.02, 0.012, 1).translate(0, 0.46, 0),
    roundedBox(1.7, 0.32, 0.05, 0.02, 0.012, 1).translate(0, 0.72, -0.2),
  ]);
  const stone = merge([
    roundedBox(0.12, 0.43, 0.44, 0.03, 0.01, 1).translate(-0.7, 0.215, 0),
    roundedBox(0.12, 0.43, 0.44, 0.03, 0.01, 1).translate(0.7, 0.215, 0),
  ]);
  return { wood, stone };
}

/** Cột chắn thấp bo đầu. */
export function bollardGeometry(): BufferGeometry {
  return merge([
    new CylinderGeometry(0.09, 0.1, 0.75, 16).translate(0, 0.375, 0),
    new CylinderGeometry(0.06, 0.095, 0.06, 16).translate(0, 0.78, 0),
  ]);
}

/** Chậu lớn tròn bằng đá mài (sảnh N1): chân thắt, thân phình, miệng có gờ bo; mặt đất trong chậu ở 0,84 m. */
export function planterGeometry(): BufferGeometry {
  return new LatheGeometry(
    [
      new Vector2(0.001, 0.02),
      new Vector2(0.3, 0),
      new Vector2(0.36, 0.05),
      new Vector2(0.38, 0.14),
      new Vector2(0.55, 0.32),
      new Vector2(0.72, 0.58),
      new Vector2(0.8, 0.8),
      new Vector2(0.84, 0.86),
      new Vector2(0.84, 0.92),
      new Vector2(0.8, 0.95),
      new Vector2(0.75, 0.92),
      new Vector2(0.73, 0.86),
      new Vector2(0.001, 0.84),
    ],
    24,
  );
}

/**
 * Bụi hoa (trang, hoa giấy, chuỗi ngọc cắt bụi): thân là hai khối lá gợn tô màu theo đỉnh, nửa trên phủ thẻ
 * chùm hoa (texture hoa trắng ngà, alpha cắt). Màu hoa của từng bụi đi qua màu riêng của bản vẽ. Cao khoảng
 * 0,9 m, gốc ở chân bụi.
 */
export function flowerBushGeometry(): { body: BufferGeometry; blooms: BufferGeometry } {
  const lobes: Blob[] = [
    [0, 0.44, 0, 0.52],
    [0.32, 0.36, -0.14, 0.38],
  ];
  const body = mergeColored(
    lobes.map(([x, y, z, r], i) => {
      const b = blob(r, 60 + i, 1, 0.82).translate(x, y, z);
      paint(b, (p) => {
        const k = 0.38 + 0.62 * Math.min(1, p.y / 0.9);
        return [k, k, k * 0.9];
      });
      return b;
    }),
  );
  const rnd = rng(77);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  lobes.forEach(([x, y, z, r], li) => {
    const c = new Vector3(x, y, z);
    for (let i = 0; i < (li === 0 ? 20 : 11); i++) {
      // Hướng ở nửa trên khối lá (chùm hoa mọc ở ngọn).
      const up = -0.05 + rnd() * 1.05;
      const t = rnd() * Math.PI * 2;
      const rr = Math.sqrt(Math.max(0, 1 - up * up));
      const dir = new Vector3(rr * Math.cos(t), up, rr * Math.sin(t)).normalize();
      const p = c.clone().addScaledVector(dir, r * (0.82 + rnd() * 0.2));
      const size = r * (0.8 + rnd() * 0.4);
      const n = dir
        .clone()
        .add(new Vector3(0, 0.4, 0))
        .normalize();
      const a = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
      const b = new Vector3().crossVectors(n, a);
      const corner = (ca: number, cb: number) =>
        p
          .clone()
          .addScaledVector(a, (ca * size) / 2)
          .addScaledVector(b, (cb * size) / 2);
      const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const quv = [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ];
      const shade = 0.8 + 0.2 * Math.min(1, p.y / 0.9);
      for (const order of [
        [0, 1, 2, 0, 2, 3],
        [0, 2, 1, 0, 3, 2],
      ])
        for (const k of order) {
          pos.push(q[k].x, q[k].y, q[k].z);
          nor.push(n.x, n.y, n.z);
          uv.push(quv[k][0], quv[k][1]);
          col.push(shade, shade, shade);
        }
    }
  });
  const blooms = new BufferGeometry();
  blooms.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  blooms.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  blooms.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  blooms.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return { body, blooms };
}

/**
 * Cây bàng (sân trong giảng đường, phối cảnh): thân thẳng, cành mọc ngang thành bốn, năm tầng thưa dần lên
 * ngọn; mỗi tầng là tán dẹt gồm lõi sẫm và thẻ lá nằm gần ngang. Cao khoảng 8 m, tầng dưới vươn 3,4 m.
 */
export function bangTreeGeometry(): {
  trunk: BufferGeometry;
  core: BufferGeometry;
  leaves: BufferGeometry;
} {
  const top = 7.6;
  const tiers = [
    [3.0, 3.4],
    [4.3, 2.8],
    [5.5, 2.1],
    [6.6, 1.4],
    [7.5, 0.75],
  ];
  const rnd = rng(313);
  const trunkParts: BufferGeometry[] = [
    new LatheGeometry(
      [new Vector2(0.3, 0), new Vector2(0.2, 0.3), new Vector2(0.16, 1.6), new Vector2(0.1, top)],
      8,
    ),
  ];
  const cores: BufferGeometry[] = [];
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  tiers.forEach(([y, r], ti) => {
    const arms = r > 1 ? 5 : 3;
    const turn = rnd() * Math.PI * 2;
    for (let k = 0; k < arms; k++) {
      const a = turn + (k / arms) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      trunkParts.push(
        tube(
          [
            new Vector3(0, y - 0.15, 0),
            new Vector3(dx * r * 0.45, y - 0.05, dz * r * 0.45),
            new Vector3(dx * r * 0.85, y + 0.2, dz * r * 0.85),
          ],
          0.07 * Math.min(1, r / 2) + 0.03,
          4,
          2,
          false,
        ),
      );
    }
    const core = blob(r * 0.72, 90 + ti, 1, 0.24).translate(0, y + 0.22, 0);
    paint(core, () => [0.34, 0.34, 0.34]);
    cores.push(core);
    const cards = Math.round(8 + 30 * (r / 3.4) ** 2);
    for (let i = 0; i < cards; i++) {
      const t = rnd() * Math.PI * 2;
      const d = r * (0.2 + 0.8 * Math.sqrt(rnd()));
      const p = new Vector3(Math.cos(t) * d, y + 0.12 + rnd() * 0.38, Math.sin(t) * d);
      const size = 0.9 + rnd() * 0.5;
      const n = new Vector3((rnd() - 0.5) * 0.9, 1, (rnd() - 0.5) * 0.9).normalize();
      const a = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
      const b = new Vector3().crossVectors(n, a);
      // Pháp tuyến bóng đổ: ngửa lên, nghiêng ra ngoài theo vị trí trong tầng.
      const sn = new Vector3(p.x, 0, p.z)
        .normalize()
        .multiplyScalar(0.45)
        .add(new Vector3(0, 1, 0))
        .normalize();
      const shade = (0.55 + 0.45 * (d / r)) * (0.85 + 0.15 * (ti / (tiers.length - 1)));
      const corner = (ca: number, cb: number) =>
        p
          .clone()
          .addScaledVector(a, (ca * size) / 2)
          .addScaledVector(b, (cb * size) / 2);
      const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      const quv = [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ];
      for (const order of [
        [0, 1, 2, 0, 2, 3],
        [0, 2, 1, 0, 3, 2],
      ])
        for (const k of order) {
          pos.push(q[k].x, q[k].y, q[k].z);
          nor.push(sn.x, sn.y, sn.z);
          uv.push(quv[k][0], quv[k][1]);
          col.push(shade, shade, shade);
        }
    }
  });
  const leaves = new BufferGeometry();
  leaves.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  leaves.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  leaves.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  leaves.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
  return { trunk: merge(trunkParts), core: mergeColored(cores), leaves };
}

/** Ma trận đặt một vật: vị trí (x, z) trên mặt đất, xoay quanh Y, cỡ. */
export function place(x: number, z: number, yaw = 0, s = 1, sy = s, y = 0): Matrix4 {
  return new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new Matrix4().makeRotationY(yaw))
    .multiply(new Matrix4().makeScale(s, sy, s));
}

/** Đèn báo của Dock sạc: bạc hà phát sáng. */
const DOCK_LED: PbrMaterial = {
  name: "c-dock-led",
  color: token("mint"),
  roughness: 0.3,
  metalness: 0,
  emissive: token("mint"),
  emissiveStrength: 2.2,
};

/**
 * Dock sạc của mọi Bãi xe (Cơ sở N, ký túc xá): đế, thân than chì, nắp teal, dải đèn bạc hà quay về +x. Gốc ở
 * chân Dock trên mặt bãi; `prefix` đặt tên các phần (vd. `bai_giang_duong_dock_1`).
 */
export function dockParts(prefix: string): Part[] {
  return [
    {
      name: `${prefix}_base`,
      geometry: roundedBox(0.5, 0.06, 0.4, 0.08, 0.02).translate(0, 0.03, 0),
      material: M.graphite,
    },
    {
      name: `${prefix}_body`,
      geometry: roundedBox(0.26, 1.05, 0.2, 0.06, 0.02).translate(0, 0.585, 0),
      material: M.graphite,
    },
    {
      name: `${prefix}_cap`,
      geometry: roundedBox(0.28, 0.08, 0.22, 0.06, 0.02).translate(0, 1.14, 0),
      material: M.teal,
    },
    {
      name: `${prefix}_led`,
      geometry: roundedBox(0.02, 0.22, 0.12, 0.01, 0.004).translate(0.131, 0.82, 0),
      material: DOCK_LED,
    },
  ];
}
