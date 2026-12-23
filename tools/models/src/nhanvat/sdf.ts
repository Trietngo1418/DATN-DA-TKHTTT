// Nặn khối bằng trường khoảng cách (SDF): các khối tròn hòa vào nhau như đất sét, rồi lấy mặt bằng levelSet của
// manifold-3d. Quy ước: âm là trong khối, đơn vị mét. Pháp tuyến lấy từ đạo hàm của trường nên mặt mịn dù lưới thưa.
import { BufferAttribute, BufferGeometry } from "three";
import { Manifold } from "../csg.ts";

export type P = readonly [number, number, number];
export type Sdf = (x: number, y: number, z: number) => number;

export const sphere =
  (c: P, r: number): Sdf =>
  (x, y, z) =>
    Math.hypot(x - c[0], y - c[1], z - c[2]) - r;

/** Khối bầu dục (khoảng cách gần đúng, đủ cho mặt và phép hòa). */
export const egg =
  (c: P, r: P): Sdf =>
  (x, y, z) => {
    const px = x - c[0];
    const py = y - c[1];
    const pz = z - c[2];
    const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
    const k1 = Math.hypot(px / r[0] ** 2, py / r[1] ** 2, pz / r[2] ** 2);
    return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  };

/** Con lăn đất từ a tới b, hai đầu có bán kính riêng. */
export const roll =
  (a: P, b: P, ra: number, rb = ra): Sdf =>
  (x, y, z) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [x - a[0], y - a[1], z - a[2]];
    const l = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1e-9;
    const t = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l));
    return (
      Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t) - (ra + (rb - ra) * t)
    );
  };

/** Con lăn đất đi qua nhiều điểm, thuôn dần từ ra tới rb. */
export const noodle = (pts: readonly P[], ra: number, rb = ra): Sdf =>
  union(
    ...pts
      .slice(1)
      .map((p, i) =>
        roll(
          pts[i],
          p,
          ra + ((rb - ra) * i) / (pts.length - 1),
          ra + ((rb - ra) * (i + 1)) / (pts.length - 1),
        ),
      ),
  );

/** Vòng đất nằm ngang (trục đứng), bầu theo x và z. */
export const ring =
  (c: P, rx: number, rz: number, thick: number): Sdf =>
  (x, y, z) => {
    const px = x - c[0];
    const pz = z - c[2];
    const a = Math.atan2(pz / rz, px / rx);
    return Math.hypot(px - Math.cos(a) * rx, y - c[1], pz - Math.sin(a) * rz) - thick;
  };

export const union =
  (...f: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = Number.POSITIVE_INFINITY;
    for (const g of f) d = Math.min(d, g(x, y, z));
    return d;
  };

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

/** Hòa các khối, mối nối bo tròn khoảng `k` mét. */
export const blend =
  (k: number, ...f: Sdf[]): Sdf =>
  (x, y, z) => {
    let d = f[0](x, y, z);
    for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k);
    return d;
  };

/** Khoét `b` khỏi `a`, mép bo tròn. */
export const carve =
  (a: Sdf, b: Sdf, k: number): Sdf =>
  (x, y, z) =>
    -smin(-a(x, y, z), b(x, y, z), k);

/** Phần chung của hai khối, mép bo tròn. */
export const cut =
  (a: Sdf, b: Sdf, k: number): Sdf =>
  (x, y, z) =>
    -smin(-a(x, y, z), -b(x, y, z), k);

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const ease = (t: number) => t * t * (3 - 2 * t);
/** Nhiễu mềm −1…1. */
export function noise(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const u = ease(x - xi);
  const v = ease(y - yi);
  const w = ease(z - zi);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const at = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  return (
    mix(
      mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
      mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
      w,
    ) *
      2 -
    1
  );
}

/** Mặt nặn tay: lồi lõm nhẹ do ngón tay ấn, không phẳng như nhựa đúc. */
export const kneaded =
  (f: Sdf, amount = 1): Sdf =>
  (x, y, z) =>
    f(x, y, z) +
    amount * (0.0026 * noise(x * 13, y * 13, z * 13) + 0.0011 * noise(x * 34, y * 34, z * 34));

export type Tint = (x: number, y: number, z: number) => [number, number, number];

/** Lấy mặt của khối trong hộp [min, max], cạnh tam giác khoảng `edge` mét, rồi dời gốc về `pivot`. */
export function mold(
  f: Sdf,
  min: P,
  max: P,
  edge: number,
  pivot: P = [0, 0, 0],
  tint?: Tint,
): BufferGeometry {
  const solid = Manifold.levelSet(
    (p) => -f(p[0], p[1], p[2]),
    { min: [...min], max: [...max] },
    edge,
  ).simplify(edge * 0.2);
  const mesh = solid.getMesh();
  const n = mesh.numVert;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = tint ? new Float32Array(n * 3) : null;
  const e = 0.0015;
  for (let i = 0; i < n; i++) {
    const x = mesh.vertProperties[i * mesh.numProp];
    const y = mesh.vertProperties[i * mesh.numProp + 1];
    const z = mesh.vertProperties[i * mesh.numProp + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z);
    const gy = f(x, y + e, z) - f(x, y - e, z);
    const gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    pos.set([x - pivot[0], y - pivot[1], z - pivot[2]], i * 3);
    nor.set([gx / l, gy / l, gz / l], i * 3);
    if (col && tint) col.set(tint(x, y, z), i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("normal", new BufferAttribute(nor, 3));
  if (col) g.setAttribute("color", new BufferAttribute(col, 3));
  g.setIndex(new BufferAttribute(new Uint32Array(mesh.triVerts), 1));
  return g;
}
