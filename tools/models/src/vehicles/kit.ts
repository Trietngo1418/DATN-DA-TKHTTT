// Bộ dựng hình cho xe đạp và xe đạp điện (làm lại 22/12/2026): ống quét theo đường, khối tiện, vỏ nhựa vuốt có đầu
// bo, chắn bùn có bề dày, giỏ lưới, nan hoa đan tiếp tuyến. Pháp tuyến tính theo mặt cong nên ít tam giác vẫn mượt.
//
// Mức chi tiết: mọi hàm lấy số đoạn qua `seg`. Bản đầy đủ và bản vừa (đàn xe ở trang mở đầu) dựng từ cùng một mã,
// chỉ khác hệ số trong `withDetail`, nên hai bản luôn cùng dáng.
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { PbrMaterial } from "../gltf.ts";
import { merge } from "../lib/shapes.ts";

export const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

let quality = 1;
let small = true;
/** Dựng hình với hệ số số đoạn `q`; `detail` bật chi tiết nhỏ (bản đầy đủ). `make` phải chạy đồng bộ. */
export function withDetail<T>(q: number, detail: boolean, make: () => T): T {
  const old = [quality, small] as const;
  [quality, small] = [q, detail];
  try {
    return make();
  } finally {
    [quality, small] = old;
  }
}
/** Chi tiết nhỏ (ốc, rãnh, đường chỉ) chỉ có ở bản đầy đủ. */
export const fine = () => small;
const seg = (n: number, min = 3) => Math.max(min, Math.round(n * quality));

/** Vật liệu bỏ texture cho bản vừa: giữ màu, độ kim loại, lớp phủ bóng. */
export function flat(m: PbrMaterial): PbrMaterial {
  const { roughnessMap, normalMap, normalScale, map, emissiveMap, transparent, ...rest } = m;
  const rough: Record<string, number> = { "grain-soft": 0.34, "rubber-grain": 0.86 };
  return {
    ...rest,
    name: `${m.name}-mid`,
    roughness: roughnessMap ? (rough[roughnessMap.name] ?? 0.5) : m.roughness,
  };
}

/**
 * Đường cong trơn đơn điệu qua các mốc [t, a, b] (Hermite, độ dốc điều hòa): không có bậc phẳng ở từng mốc như nội
 * suy từng đoạn, nên tiết diện đổi đều dọc thân.
 */
export function curve(stops: [number, number, number][]): (t: number) => [number, number] {
  const n = stops.length;
  const slope = (c: 1 | 2) => {
    const d = stops.slice(1).map((s, i) => (s[c] - stops[i][c]) / (s[0] - stops[i][0]));
    return stops.map((_, i) => {
      if (i === 0) return d[0];
      if (i === n - 1) return d[n - 2];
      return d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
    });
  };
  const m = [slope(1), slope(2)];
  return (t) => {
    let i = 1;
    while (i < n - 1 && t > stops[i][0]) i++;
    const [p, q] = [stops[i - 1], stops[i]];
    const h = q[0] - p[0];
    const x = Math.min(1, Math.max(0, (t - p[0]) / h));
    return ([1, 2] as const).map(
      (c) =>
        p[c] * (1 + 2 * x) * (1 - x) ** 2 +
        m[c - 1][i - 1] * h * x * (1 - x) ** 2 +
        q[c] * x * x * (3 - 2 * x) +
        m[c - 1][i] * h * x * x * (x - 1),
    ) as [number, number];
  };
}

/** Lưới từ các hàng đỉnh (mỗi hàng là một vòng kín), nắp hai đầu tùy chọn; tự lật cho mặt ngoài hướng ra. */
function rings(rows: Vector3[][], caps: boolean): BufferGeometry {
  const m = rows[0].length;
  const pos: number[] = [];
  const idx: number[] = [];
  for (const row of rows) for (const p of row) pos.push(p.x, p.y, p.z);
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      idx.push(a, b, a + m, b, b + m, a + m);
    }
  if (caps)
    for (const [r, flip] of [
      [0, true],
      [rows.length - 1, false],
    ] as const) {
      // Nắp có đỉnh riêng để mép sắc, không kéo pháp tuyến của thành ống.
      const base = pos.length / 3;
      const c = rows[r].reduce((s, p) => s.add(p), v(0, 0)).multiplyScalar(1 / m);
      for (const p of rows[r]) pos.push(p.x, p.y, p.z);
      pos.push(c.x, c.y, c.z);
      for (let j = 0; j < m; j++) {
        const a = base + j;
        const b = base + ((j + 1) % m);
        if (flip) idx.push(base + m, b, a);
        else idx.push(base + m, a, b);
      }
    }
  let vol = 0;
  const P = (i: number) => v(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  for (let t = 0; t < idx.length; t += 3) vol += P(idx[t]).dot(P(idx[t + 1]).cross(P(idx[t + 2])));
  if (vol < 0) for (let t = 0; t < idx.length; t += 3) [idx[t], idx[t + 1]] = [idx[t + 1], idx[t]];
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Đầu ống: `true` bo cầu, `false` cắt phẳng, `"open"` để hở (đầu nằm khuất trong khối khác). */
type End = boolean | "open";
type Radius = number | ((t: number) => number);

/** Ống theo dãy điểm gãy (đã đủ dày): khung chuyển song song nên không xoắn; `closed` nối đầu với cuối. */
export function polyTube(
  pts: Vector3[],
  radius: Radius,
  radial = 10,
  closed = false,
  round: End = true,
): BufferGeometry {
  const n = pts.length;
  const k = seg(radial, radial > 7 ? 5 : radial > 5 ? 4 : 3);
  const R = (t: number) => (typeof radius === "number" ? radius : radius(t));
  const tan = pts.map((p, i) => {
    const a = closed ? pts[(i + n - 1) % n] : pts[Math.max(0, i - 1)];
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const d = b.clone().sub(p);
    const e = p.clone().sub(a);
    if (d.lengthSq() > 0) d.normalize();
    if (e.lengthSq() > 0) e.normalize();
    return d.add(e).normalize();
  });
  let N = Math.abs(tan[0].z) < 0.9 ? v(0, 0, 1) : v(0, 1, 0);
  const rows: Vector3[][] = [];
  const ring = (p: Vector3, T: Vector3, r: number) => {
    const B = T.clone().cross(N);
    return Array.from({ length: k }, (_, j) => {
      const a = (j / k) * Math.PI * 2;
      return p
        .clone()
        .addScaledVector(N, Math.cos(a) * r)
        .addScaledVector(B, Math.sin(a) * r);
    });
  };
  const cap = round === true && !closed && fine() ? [0.35, 0.8] : [];
  pts.forEach((p, i) => {
    const T = tan[i];
    N = N.clone().addScaledVector(T, -N.dot(T)).normalize();
    const r = R(i / (n - 1));
    if (i === 0)
      for (const c of cap)
        rows.push(ring(p.clone().addScaledVector(T, -r * Math.sqrt(1 - c * c)), T, r * c));
    rows.push(ring(p, T, r));
    if (i === n - 1)
      for (const c of [...cap].reverse())
        rows.push(ring(p.clone().addScaledVector(T, r * Math.sqrt(1 - c * c)), T, r * c));
  });
  if (closed) rows.push(rows[0].map((p) => p.clone()));
  return rings(rows, !closed && round !== "open");
}

/** Ống cong trơn qua các điểm, bán kính có thể đổi dọc ống. */
export function sweep(
  pts: Vector3[],
  radius: Radius,
  segs = 20,
  radial = 10,
  round: End = true,
): BufferGeometry {
  const c = new CatmullRomCurve3(pts, false, "centripetal");
  return polyTube(c.getSpacedPoints(seg(segs, 4)), radius, radial, false, round);
}

/** Thanh thẳng, thon từ `r0` tới `r1`. */
export const bar = (a: Vector3, b: Vector3, r0: number, r1 = r0, radial = 10, round: End = false) =>
  polyTube([a, b], (t) => r0 + (r1 - r0) * t, radial, false, round);

/**
 * Khối tiện: biên dạng [bán kính, vị trí dọc trục] quay quanh trục từ `at` theo hướng `dir`. Chỗ biên dạng gãy quá
 * 38° giữ cạnh sắc, chỗ thoải được làm mượt; vòng quanh trục luôn mượt.
 */
export function turn(
  profile: [number, number][],
  at: Vector3,
  dir: Vector3,
  segs = 24,
): BufferGeometry {
  const k = seg(segs, 6);
  // Pháp tuyến theo chiều dọc của từng đoạn biên dạng (mặt ngoài nằm bên phải hướng đi, trục hướng lên).
  const normals = profile.slice(1).map(([r1, y1], i) => {
    const [r0, y0] = profile[i];
    const l = Math.hypot(r1 - r0, y1 - y0) || 1;
    return [(y1 - y0) / l, -(r1 - r0) / l] as const;
  });
  const at0 = (i: number, j: number): readonly [number, number] => {
    const a = normals[i];
    const b = normals[j];
    if (!b || a[0] * b[0] + a[1] * b[1] < Math.cos((38 * Math.PI) / 180)) return a;
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const vert = (r: number, y: number, n: readonly [number, number], j: number, w: number) => {
    const a = (j / k) * Math.PI * 2;
    pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
    nor.push(Math.cos(a) * n[0], n[1], Math.sin(a) * n[0]);
    uv.push(j / k, w);
  };
  normals.forEach((_, i) => {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    const n0 = at0(i, i - 1);
    const n1 = at0(i, i + 1);
    const w0 = i / normals.length;
    const w1 = (i + 1) / normals.length;
    for (let j = 0; j < k; j++) {
      if (r0 > 1e-6) {
        vert(r0, y0, n0, j, w0);
        vert(r1, y1, n1, j, w1);
        vert(r0, y0, n0, j + 1, w0);
      }
      if (r1 > 1e-6) {
        vert(r1, y1, n1, j, w1);
        vert(r1, y1, n1, j + 1, w1);
        vert(r0, y0, n0, j + 1, w0);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  const q = new Quaternion().setFromUnitVectors(v(0, 1, 0), dir.clone().normalize());
  return g.applyMatrix4(new Matrix4().compose(at, q, v(1, 1, 1)));
}

/** Trụ hai đầu vát mép, tâm ở `c`, dài `len` dọc `dir`. */
export function drum(c: Vector3, dir: Vector3, r: number, len: number, segs = 20, bevel = 0.0015) {
  const b = Math.min(bevel, r * 0.5, len * 0.4);
  const h = len / 2;
  const prof: [number, number][] = fine()
    ? [
        [0, -h],
        [r - b, -h],
        [r, -h + b],
        [r, h - b],
        [r - b, h],
        [0, h],
      ]
    : [
        [0, -h],
        [r, -h],
        [r, h],
        [0, h],
      ];
  // Ốc, đầu trục nhỏ ở bản vừa: sáu cạnh là đủ.
  return turn(prof, c, dir, !fine() && r < 0.02 ? 6 : segs);
}

export const Z = v(0, 0, 1);
export const X = v(1, 0, 0);
export const Y = v(0, 1, 0);

/** Hộp bo tròn mọi cạnh, pháp tuyến mượt, tâm ở gốc. */
export function softBox(x: number, y: number, z: number, r: number, segs = 2): BufferGeometry {
  // Bản vừa: khối nhỏ hơn 12 cm nhìn từ vài mét không thấy mép bo, dùng hộp thường.
  if (!fine() && Math.max(x, y, z) < 0.12) return new BoxGeometry(x, y, z);
  return new RoundedBoxGeometry(x, y, z, seg(segs, 1), Math.min(r, x / 2, y / 2, z / 2) * 0.999);
}

/** Tấm đùn từ hình phẳng XY, mép bo `bevel`, dày `depth` tính cả bo, giữa ở z = 0. */
export function plate(shape: Shape, depth: number, round: number, curve = 8, steps = 2) {
  // Bản vừa: mép bo dưới 2 mm không thấy được từ vài mét.
  const bevel = !fine() && round <= 0.002 ? 0 : round;
  const g = new ExtrudeGeometry(shape, {
    depth: Math.max(1e-4, depth - 2 * bevel),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: seg(steps, 1),
    curveSegments: seg(curve, 3),
  }).translate(0, 0, -(depth - 2 * bevel) / 2);
  const out = toCreasedNormals(g, (fine() ? 50 : 62) * (Math.PI / 180));
  // Hai mặt lớn luôn phẳng: pháp tuyến của mép bo không được loang vào giữa tấm.
  const p = out.getAttribute("position");
  const nn = out.getAttribute("normal");
  const [a, b, c] = [v(0, 0), v(0, 0), v(0, 0)];
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    if (Math.abs(a.z - b.z) > 1e-6 || Math.abs(a.z - c.z) > 1e-6) continue;
    const s = Math.sign(b.sub(a).cross(c.sub(a)).z);
    for (let j = 0; j < 3; j++) nn.setXYZ(i + j, 0, 0, s);
  }
  return out;
}

/** Đa giác bo góc bán kính `r` (mỗi góc một bán kính nếu là điểm ba số). */
export function roundedPoly(pts: readonly (readonly number[])[], r: number): Shape {
  const s = new Shape();
  const n = pts.length;
  pts.forEach((p, i) => {
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const cut = (q: readonly number[]) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = Math.min(p[2] ?? r, l * 0.48) / l;
      return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k] as const;
    };
    const [x0, y0] = cut(a);
    const [x1, y1] = cut(b);
    if (i === 0) s.moveTo(x0, y0);
    else s.lineTo(x0, y0);
    s.quadraticCurveTo(p[0], p[1], x1, y1);
  });
  s.closePath();
  return s;
}

type Half = (t: number) => [number, number];

/**
 * Vỏ nhựa vuốt theo đường cong trong mặt XY: tiết diện siêu elip mũ `pow`, nửa cỡ [trong mặt XY, theo Z]. Hai đầu bo
 * tròn trong khoảng `cap0`, `cap1` mét (0 là cắt phẳng).
 */
export function body(
  pts: Vector3[],
  half: Half,
  o: { segs?: number; radial?: number; pow?: number; cap0?: number; cap1?: number } = {},
): BufferGeometry {
  const { segs = 28, radial = 28, pow = 3, cap0 = 0, cap1 = 0 } = o;
  const curve = new CatmullRomCurve3(pts, false, "centripetal");
  const len = curve.getLength();
  const k = seg(radial, 8);
  const rows: Vector3[][] = [];
  const stops: [number, number][] = [];
  const c0 = cap0 / len;
  const c1 = cap1 / len;
  const steps = seg(5, 2);
  if (cap0 > 0)
    for (let i = 0; i < steps; i++) {
      const a = ((i + 0.35) / steps) * (Math.PI / 2);
      stops.push([c0 * (1 - Math.cos(a)), Math.sin(a)]);
    }
  const n = seg(segs, 4);
  for (let i = 0; i <= n; i++) stops.push([c0 + ((1 - c0 - c1) * i) / n, 1]);
  if (cap1 > 0)
    for (let i = steps - 1; i >= 0; i--) {
      const a = ((i + 0.35) / steps) * (Math.PI / 2);
      stops.push([1 - c1 * (1 - Math.cos(a)), Math.sin(a)]);
    }
  const e = 2 / pow;
  const sp = (x: number) => Math.sign(x) * Math.abs(x) ** e;
  for (const [t, s] of stops) {
    const p = curve.getPointAt(Math.min(1, Math.max(0, t)));
    const T = curve.getTangentAt(Math.min(1, Math.max(0, t)));
    const N = v(T.y, -T.x).normalize();
    const [a, b] = half(t);
    rows.push(
      Array.from({ length: k }, (_, j) => {
        const th = ((j + 0.5) / k) * Math.PI * 2;
        const q = p.clone().addScaledVector(N, a * s * sp(Math.cos(th)));
        q.z += b * s * sp(Math.sin(th));
        return q;
      }),
    );
  }
  return rings(rows, true);
}

/** Khối từ các vòng đỉnh tự tính (yên xe): nắp hai đầu. */
export const skin = (rows: Vector3[][]) => rings(rows, true);
export const steps = seg;

/**
 * Chắn bùn có bề dày ôm quanh tâm `c` từ góc `a0` tới `a1` (độ): `at(a)` trả [bán kính sống lưng, nửa bề rộng, bán
 * kính mép dưới của thành bên]. Mép gập vào trong như tôn dập.
 */
export function fender(
  c: Vector3,
  a0: number,
  a1: number,
  at: (a: number) => [number, number, number],
  o: { segs?: number; across?: number; pow?: number; thick?: number } = {},
): BufferGeometry {
  const { segs = 34, across = 12, pow = 3, thick = 0.003 } = o;
  const n = seg(segs, Math.min(9, segs - 2));
  const m = seg(across, 6);
  const e = 2 / pow;
  const rows: Vector3[][] = [];
  for (let i = 0; i <= n; i++) {
    const deg = a0 + ((a1 - a0) * i) / n;
    const a = (deg * Math.PI) / 180;
    const [top, half, low] = at(deg);
    const prof = (d: number) =>
      Array.from({ length: m + 1 }, (_, j) => {
        const f = Math.PI * (1 - j / m);
        const cf = Math.cos(f);
        const z = Math.sign(cf) * Math.abs(cf) ** e * (half - d);
        const r = low + (top - d - low) * Math.max(0, Math.sin(f)) ** e;
        return v(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, c.z + z);
      });
    rows.push([...prof(0), ...prof(thick).reverse()]);
  }
  return rings(rows, true);
}

/** Vòng chữ nhật bo góc nằm ngang ở độ cao `y` (đường tâm của vành giỏ). */
export function loop(
  x0: number,
  x1: number,
  half: number,
  r: number,
  y: number | ((x: number) => number),
  n = 5,
): Vector3[] {
  const h = typeof y === "number" ? () => y : y;
  const out: Vector3[] = [];
  const k = seg(n, 2);
  for (const [cx, cz, a] of [
    [x1 - r, half - r, 0],
    [x0 + r, half - r, 1],
    [x0 + r, -half + r, 2],
    [x1 - r, -half + r, 3],
  ])
    for (let i = 0; i <= k; i++) {
      const th = ((a + i / k) * Math.PI) / 2;
      const x = cx + Math.cos(th) * r;
      out.push(v(x, h(x), cz + Math.sin(th) * r));
    }
  return out;
}

export type BasketSpec = {
  /** Miệng và đáy: [x sau, x trước, nửa bề rộng]. */
  top: [number, number, number];
  bottom: [number, number, number];
  y0: number;
  /** Độ cao miệng giỏ theo x. */
  y1: (x: number) => number;
  /** Số nan dọc theo hai chiều. */
  nx: number;
  nz: number;
  wire: number;
  rim: number;
  /** Tỉ lệ độ cao của các vòng ngang giữa giỏ. */
  mid: number[];
};

/** Giỏ lưới thép vát đáy: hai vành miệng, vòng ngang, nan chữ U chạy từ miệng qua đáy sang bên kia. */
export function wireBasket(b: BasketSpec): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const mix = (a: number, c: number, t: number) => a + (c - a) * t;
  const level = (t: number, y: (x: number) => number, r: number) => {
    const x0 = mix(b.bottom[0], b.top[0], t);
    const x1 = mix(b.bottom[1], b.top[1], t);
    return polyTube(loop(x0, x1, mix(b.bottom[2], b.top[2], t), 0.045, y), r, 7, true);
  };
  parts.push(level(1, b.y1, b.rim));
  if (fine()) parts.push(level(0.9, (x) => mix(b.y0, b.y1(x), 0.9), b.wire));
  for (const t of b.mid) parts.push(level(t, (x) => mix(b.y0, b.y1(x), t), b.wire));
  parts.push(level(0, () => b.y0, b.wire * 1.2));
  const drop = 0.018;
  // Nan chạy theo chiều dọc xe: thành sau, đáy, thành trước.
  for (let i = 0; i < b.nz; i++) {
    const s = ((i + 0.5) / b.nz) * 2 - 1;
    const zt = s * (b.top[2] - 0.012);
    const zb = s * (b.bottom[2] - 0.008);
    parts.push(
      polyTube(
        [
          v(b.top[0], b.y1(b.top[0]), zt),
          v(b.bottom[0], b.y0 + drop, zb),
          v(b.bottom[0] + drop, b.y0, zb),
          v(b.bottom[1] - drop, b.y0, zb),
          v(b.bottom[1], b.y0 + drop, zb),
          v(b.top[1], b.y1(b.top[1]), zt),
        ],
        b.wire,
        5,
        false,
        "open",
      ),
    );
  }
  for (let i = 0; i < b.nx; i++) {
    const s = (i + 0.5) / b.nx;
    const xt = mix(b.top[0], b.top[1], s);
    const xb = mix(b.bottom[0], b.bottom[1], s);
    const w = b.bottom[2];
    parts.push(
      polyTube(
        [
          v(xt, b.y1(xt), b.top[2]),
          v(xb, b.y0 + drop, w),
          v(xb, b.y0, w - drop),
          v(xb, b.y0, -w + drop),
          v(xb, b.y0 + drop, -w),
          v(xt, b.y1(xt), -b.top[2]),
        ],
        b.wire,
        5,
        false,
        "open",
      ),
    );
  }
  return merge(parts);
}

/**
 * Nan hoa đan ba chéo: `count` nan cả bánh, xen kẽ hai mặt bích (bán kính `hub`, cách giữa ±`flange`), đầu nan có
 * mũ ốc ở vành. Lăng trụ bốn cạnh pháp tuyến tròn, đủ mảnh và nhẹ.
 */
export function spokes(rim: number, hub: number, flange: number, count: number): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const side = i % 2 ? -1 : 1;
    const lead = i % 4 < 2 ? 1 : -1;
    const h = a + lead * 1.12;
    const p0 = v(Math.cos(h) * hub, Math.sin(h) * hub, side * flange);
    const p1 = v(Math.cos(a) * rim, Math.sin(a) * rim, side * 0.003);
    parts.push(polyTube([p0, p1], fine() ? 0.0011 : 0.0014, 4, false, "open"));
    if (fine()) parts.push(polyTube([p1.clone().lerp(p0, 0.065), p1], 0.0024, 4, false, "open"));
  }
  return merge(parts);
}

/** Chữ UEH dạng nét khối (mặt phẳng XY hướng +Z), cao `h`, tâm ở gốc: sắc nét ở mọi khoảng cách. */
export function ueh(h: number): BufferGeometry {
  const w = 0.74;
  const t = 0.21;
  const gap = 0.2;
  const U = new Shape();
  const r = w / 2;
  U.moveTo(0, 1);
  U.lineTo(0, r);
  U.absarc(r, r, r, Math.PI, Math.PI * 2, false);
  U.lineTo(w, 1);
  U.lineTo(w - t, 1);
  U.lineTo(w - t, r);
  U.absarc(r, r, r - t, 0, -Math.PI, true);
  U.lineTo(t, 1);
  U.closePath();
  const poly = (pts: number[][]) => {
    const s = new Shape();
    pts.forEach(([x, y], i) => {
      if (i) s.lineTo(x, y);
      else s.moveTo(x, y);
    });
    s.closePath();
    return s;
  };
  const e = w * 0.88;
  const E = poly([
    [0, 0],
    [e, 0],
    [e, t * 0.92],
    [t, t * 0.92],
    [t, 0.5 - t * 0.44],
    [e * 0.92, 0.5 - t * 0.44],
    [e * 0.92, 0.5 + t * 0.44],
    [t, 0.5 + t * 0.44],
    [t, 1 - t * 0.92],
    [e, 1 - t * 0.92],
    [e, 1],
    [0, 1],
  ]);
  const H = poly([
    [0, 0],
    [t, 0],
    [t, 0.5 - t * 0.46],
    [w - t, 0.5 - t * 0.46],
    [w - t, 0],
    [w, 0],
    [w, 1],
    [w - t, 1],
    [w - t, 0.5 + t * 0.46],
    [t, 0.5 + t * 0.46],
    [t, 1],
    [0, 1],
  ]);
  const total = w * 2 + e + gap * 2;
  const g = merge([
    new ShapeGeometry(U, seg(8, 4)),
    new ShapeGeometry(E, 1).translate(w + gap, 0, 0),
    new ShapeGeometry(H, 1).translate(w + e + gap * 2, 0, 0),
  ]);
  return g.translate(-total / 2, -0.5, 0).scale(h, h, h);
}

/** Bản sao đối xứng qua mặt phẳng giữa xe (z → −z), giữ mặt ngoài hướng ra. */
export function mirrored(g: BufferGeometry): BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g.clone();
  for (const name of ["position", "normal", "uv"]) {
    const a = src.getAttribute(name);
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) {
      const j = i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i;
      for (let c = 0; c < a.itemSize; c++)
        out[i * a.itemSize + c] = a.getComponent(j, c) * (c === 2 ? -1 : 1);
    }
    src.setAttribute(name, new BufferAttribute(out, a.itemSize));
  }
  return src;
}
/** Hình ở bên phải và bản đối xứng bên trái. */
export const both = (g: BufferGeometry) => merge([g, mirrored(g)]);
/** Chữ dán hai hông xe tại (x, y, ±z): bên trái xoay nửa vòng chứ không lật gương, để đọc xuôi cả hai bên. */
export const bothSides = (make: () => BufferGeometry, x: number, y: number, z: number) =>
  merge([make().translate(x, y, z), make().rotateY(Math.PI).translate(x, y, -z)]);
