// Đường nội bộ nhìn từ tầm xe: mảng nhựa đường có góc bo ở nút giao, vỉa hè cao hơn lòng đường, bó vỉa đá
// từng viên có mép vát, rãnh thoát nước bê tông, vạch mép đường, ta-luy cỏ sau bó vỉa, nắp thu nước.
// Tọa độ vào là điểm ảnh mặt bằng (plan.ts), hình dựng ra theo hệ cảnh (mét).
import { BufferAttribute, BufferGeometry, ShapeUtils, Vector2 } from "three";
import { fillet, JOIN, ROAD_N } from "../ktx/canal.ts";
import { hash, Mb, type Rgb } from "./kit.ts";
import {
  JUNCTION,
  LECH_3_7,
  PAVED,
  PX,
  planToScene,
  ROADS,
  SOUTH_EDGE_Z,
  sceneToPlan,
  type V2,
} from "./plan.ts";

/** Cao độ các lớp mặt đất (m). */
export const LV = { road: 0.08, line: 0.095, walk: 0.14, curb: 0.155, lawn: 0.19 };

type Tri = [V2, V2, V2];

export function triangulate(p: V2[]): Tri[] {
  const v = p.map(([x, y]) => new Vector2(x, y));
  if (ShapeUtils.isClockWise(v)) v.reverse();
  return ShapeUtils.triangulateShape(v, []).map(
    (f) => f.map((i) => [v[i].x, v[i].y] as V2) as unknown as Tri,
  );
}

const area = (p: V2[]) =>
  p.reduce((a, q, i) => {
    const n = p[(i + 1) % p.length];
    return a + q[0] * n[1] - n[0] * q[1];
  }, 0) / 2;

/** Cắt đa giác lồi theo nửa mặt phẳng bên trái cạnh a→b (dấu `side`). */
function clip(p: V2[], a: V2, b: V2, side: 1 | -1): V2[] {
  const d = (q: V2) => ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) * side;
  const out: V2[] = [];
  for (let i = 0; i < p.length; i++) {
    const q = p[i];
    const n = p[(i + 1) % p.length];
    const dq = d(q);
    const dn = d(n);
    if (dq >= 0) out.push(q);
    if ((dq > 0 && dn < 0) || (dq < 0 && dn > 0)) {
      const t = dq / (dq - dn);
      out.push([q[0] + (n[0] - q[0]) * t, q[1] + (n[1] - q[1]) * t]);
    }
  }
  return out;
}

/** Hiệu của các đa giác lồi `subject` trừ các tam giác `holes`. */
export function subtract(subject: V2[][], holes: V2[][]): V2[][] {
  let cur = subject;
  for (const h0 of holes) {
    const h = area(h0) > 0 ? h0 : [...h0].reverse();
    const bx = [Math.min(...h.map((q) => q[0])), Math.max(...h.map((q) => q[0]))];
    const by = [Math.min(...h.map((q) => q[1])), Math.max(...h.map((q) => q[1]))];
    const next: V2[][] = [];
    for (const p of cur) {
      if (
        p.every((q) => q[0] <= bx[0]) ||
        p.every((q) => q[0] >= bx[1]) ||
        p.every((q) => q[1] <= by[0]) ||
        p.every((q) => q[1] >= by[1])
      ) {
        next.push(p);
        continue;
      }
      let rest = p;
      for (let i = 0; i < h.length && rest.length > 2; i++) {
        const a = h[i];
        const b = h[(i + 1) % h.length];
        const out = clip(rest, a, b, -1);
        if (out.length > 2 && Math.abs(area(out)) > 1e-4) next.push(out);
        rest = clip(rest, a, b, 1);
      }
    }
    cur = next;
  }
  return cur;
}

/** Đa giác lồi trên mặt bằng → lưới phẳng ở độ cao `y` (hệ cảnh, mặt ngửa lên). */
export function flat(polys: V2[][], y: number): BufferGeometry {
  const pos: number[] = [];
  for (const p of polys) {
    const s = p.map(planToScene);
    for (let i = 1; i + 1 < s.length; i++) {
      const [a, b, c] = [s[0], s[i], s[i + 1]];
      const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (Math.abs(cr) < 1e-6) continue;
      for (const q of cr > 0 ? [a, c, b] : [a, b, c]) pos.push(q[0], y, q[1]);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  const n = new Float32Array(pos.length);
  for (let i = 1; i < n.length; i += 3) n[i] = 1;
  g.setAttribute("normal", new BufferAttribute(n, 3));
  return g;
}

/** Góc nút giao: [điểm góc, hướng vào vỉa hè x, y, bán kính] (điểm ảnh mặt bằng). */
const CORNERS: [V2, number, number, number][] = [
  [[399.5, 173], -1, 1, 9],
  [[413.5, 173], 1, 1, 9],
  [[517, 173], -1, 1, 9],
  [[532, 142], 1, -1, 5],
  [[532, 150], 1, 1, 5],
  [[532, 383.5], 1, -1, 5],
];

/**
 * Đoạn nhựa nối đường từ cầu (`ROAD_N` ở canal.ts) với đầu nam đường vào trường, qua sân lát cạnh N1: tim đường
 * tiếp tuyến với cả hai đầu, bề rộng đổi dần. Trả về tim (điểm ảnh mặt bằng) và nửa bề rộng (điểm ảnh).
 */
export const LINK: { p: V2; h: number }[] = (() => {
  const road = fillet(ROAD_N as [number, number][], 9).map(
    ([x, z]): V2 => [x + LECH_3_7[0], z + LECH_3_7[1]],
  );
  const i = road.findIndex(([, z]) => z < SOUTH_EDGE_Z);
  const [a, b] = [road[i - 1], road[i]];
  const t = (a[1] - SOUTH_EDGE_Z) / (a[1] - b[1]);
  const p0: V2 = [a[0] + (b[0] - a[0]) * t, SOUTH_EDGE_Z];
  const l0 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d0: V2 = [(b[0] - a[0]) / l0, (b[1] - a[1]) / l0];
  const rd = ROADS[2];
  const p1 = planToScene(rd.pts[0]);
  const q = planToScene(rd.pts[1]);
  const l1 = Math.hypot(q[0] - p1[0], q[1] - p1[1]);
  const d1: V2 = [(q[0] - p1[0]) / l1, (q[1] - p1[1]) / l1];
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const [h0, h1] = [3.5 + JOIN.wide, (rd.w * PX) / 2];
  const out: { p: V2; h: number }[] = [
    // Đầu nam thò qua mép 3 m rồi bị cắt đúng mép cùng mọi mặt đất khác.
    { p: sceneToPlan([p0[0] - d0[0] * 3, p0[1] - d0[1] * 3]), h: h0 / PX },
  ];
  const N = 16;
  for (let k = 0; k <= N; k++) {
    const u = k / N;
    const [u2, u3] = [u * u, u * u * u];
    const [a0, b0, a1, b1] = [
      2 * u3 - 3 * u2 + 1,
      (u3 - 2 * u2 + u) * L,
      -2 * u3 + 3 * u2,
      (u3 - u2) * L,
    ];
    const at = (j: 0 | 1) => p0[j] * a0 + d0[j] * b0 + p1[j] * a1 + d1[j] * b1;
    out.push({ p: sceneToPlan([at(0), at(1)]), h: (h0 + (h1 - h0) * u * u * (3 - 2 * u)) / PX });
  }
  return out;
})();

/** Các mảnh nhựa đường (lồi): từng đoạn đường, nút giao phía nam, bốn góc bo. */
export function asphaltPieces(): V2[][] {
  const out: V2[][] = [];
  ROADS.forEach((rd, k) => {
    if (rd.kind) return;
    for (let i = 1; i < rd.pts.length; i++) {
      const a = rd.pts[i - 1];
      let b = rd.pts[i];
      if (k === 0) b = [532, b[1]]; // đường bắc dừng ở mép đông đường vào
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n: V2 = [(-(b[1] - a[1]) / L) * (rd.w / 2), ((b[0] - a[0]) / L) * (rd.w / 2)];
      out.push([
        [a[0] + n[0], a[1] + n[1]],
        [a[0] - n[0], a[1] - n[1]],
        [b[0] - n[0], b[1] - n[1]],
        [b[0] + n[0], b[1] + n[1]],
      ]);
      // Nêm ở khúc gãy giữa hai đoạn.
      if (i > 1) {
        const p = rd.pts[i - 2];
        const l = Math.hypot(a[0] - p[0], a[1] - p[1]);
        const m: V2 = [(-(a[1] - p[1]) / l) * (rd.w / 2), ((a[0] - p[0]) / l) * (rd.w / 2)];
        out.push([a, [a[0] + m[0], a[1] + m[1]], [a[0] + n[0], a[1] + n[1]]]);
        out.push([a, [a[0] - m[0], a[1] - m[1]], [a[0] - n[0], a[1] - n[1]]]);
      }
    }
  });
  for (const t of triangulate(JUNCTION)) out.push(t);
  for (const [c, sx, sy, R] of CORNERS) {
    const N = 8;
    const arc = Array.from({ length: N + 1 }, (_, i): V2 => {
      const a = (i / N) * (Math.PI / 2);
      return [c[0] + sx * (R - R * Math.sin(a)), c[1] + sy * (R - R * Math.cos(a))];
    });
    for (let i = 0; i < N; i++) out.push([c, arc[i], arc[i + 1]]);
  }
  // Đoạn nối từ cầu: tứ giác chung cạnh, pháp tuyến theo tiếp tuyến tại điểm nên mép liền.
  const rib = LINK.map(({ p, h }, i): [V2, V2] => {
    const a = LINK[Math.max(0, i - 1)].p;
    const b = i === LINK.length - 1 ? ROADS[2].pts[1] : LINK[i + 1].p;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n: V2 = i === LINK.length - 1 ? [-1, 0] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return [
      [p[0] + n[0] * h, p[1] + n[1] * h],
      [p[0] - n[0] * h, p[1] - n[1] * h],
    ];
  });
  for (let i = 1; i < rib.length; i++)
    out.push([rib[i - 1][0], rib[i - 1][1], rib[i][1], rib[i][0]]);
  return out;
}

/** Khu lát lục giác: không kẻ vạch mép đường. */
const HEX_ZONE: V2[] = [
  [397, 289],
  [517.6, 289],
  [517.6, 352],
  [397, 352],
];
const inside = (q: V2, p: V2[]): boolean => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > q[1] !== yj > q[1] && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

export const inPaved = (q: V2) => inside(q, PAVED[0]) || inside(q, PAVED[1]);

/** Vỉa hè và sân lát: nền lát trong khuôn viên trừ lòng đường. */
export function walkPolys(extra: V2[][] = []): V2[][] {
  const base = PAVED.slice(0, 2).flatMap((p) => triangulate(p) as V2[][]);
  return subtract(base, [
    ...asphaltPieces().flatMap((p) => (p.length > 3 ? (triangulate(p) as V2[][]) : [p])),
    ...extra,
  ]);
}

export type Street = {
  curb: Mb;
  gutter: Mb;
  line: Mb;
  verge: Mb;
  grate: Mb;
};

/**
 * Chạy dọc mọi mép nhựa đường: đoạn nào phía ngoài là vỉa hè hoặc cỏ thì đặt bó vỉa. `skip` trả "none" (không
 * có gì), "low" (bó vỉa hạ thấp ở lối vào bãi xe) hoặc "full".
 */
export function street(kind: (q: V2) => "none" | "low" | "full"): Street {
  const o: Street = {
    curb: new Mb(),
    gutter: new Mb(),
    line: new Mb(),
    verge: new Mb(),
    grate: new Mb(),
  };
  const pieces = asphaltPieces();
  const junction = JUNCTION;
  const block = 1.0 / PX; // một viên bó vỉa dài 1 m
  let serial = 0;
  for (const p of pieces) {
    const s = area(p) > 0 ? 1 : -1;
    for (let e = 0; e < p.length; e++) {
      const a = p[e];
      const b = p[(e + 1) % p.length];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.05) continue;
      const u: V2 = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      const n: V2 = [u[1] * s, -u[0] * s]; // ra ngoài mảnh nhựa
      const k = Math.max(1, Math.round(L / block));
      for (let i = 0; i < k; i++) {
        let t0 = (L * i) / k;
        let t1 = (L * (i + 1)) / k;
        const out = (t: number): V2 => [
          a[0] + u[0] * t + n[0] * 0.25,
          a[1] + u[1] * t + n[1] * 0.25,
        ];
        const bare = (t: number) => {
          const q0 = out(t);
          return !pieces.some((q) => q !== p && inside(q0, q));
        };
        const e = (t1 - t0) * 0.01;
        // Mép ngắn (góc bo, đoạn cong) xét ở giữa viên; mép thẳng xét cả hai đầu.
        const long = L > 6;
        const [b0, b1] = long ? [bare(t0 + e), bare(t1 - e)] : [true, bare((t0 + t1) / 2)];
        if (long ? !b0 && !b1 : !b1) continue;
        // Viên nằm vắt qua chỗ mép thẳng nhập vào góc bo: cắt đúng điểm nhập, vạch không thò ra lòng đường.
        if (long && b0 !== b1) {
          let [x, y] = [t0 + e, t1 - e];
          for (let j = 0; j < 12; j++) {
            const mid = (x + y) / 2;
            if (bare(mid) === b0) x = mid;
            else y = mid;
          }
          if (b0) t1 = x;
          else t0 = x;
          if (t1 - t0 < 0.1) continue;
        }
        const m = out((t0 + t1) / 2);
        if (m[0] < 253.5 || m[1] > 399.6) continue;
        const kd = kind(m);
        if (kd === "none") continue;
        serial++;
        const P = (t: number, d: number, y: number): [number, number, number] => {
          const [x, z] = planToScene([
            a[0] + u[0] * t + (n[0] * d) / PX,
            a[1] + u[1] * t + (n[1] * d) / PX,
          ]);
          return [x, y, z];
        };
        const nrm = (d: number, y: number): [number, number, number] => {
          const [x0, z0] = planToScene([0, 0]);
          const [x1, z1] = planToScene(n);
          return [((x1 - x0) / PX) * d, y, ((z1 - z0) / PX) * d];
        };
        const g = 0.005 / PX;
        const [s0, s1] = [t0 + (L > 1 ? g : 0), t1 - (L > 1 ? g : 0)];
        const tone = 0.8 + 0.2 * hash(serial, 3, 5);
        const c: Rgb = [tone, tone, tone * 0.985];
        const lo: Rgb = [tone * 0.55, tone * 0.54, tone * 0.52];
        const H = kd === "low" ? 0.128 : LV.curb;
        // Vòng quanh theo chiều nào thì mặt cũng phải ngửa ra ngoài: `strip` tự chọn chiều.
        const strip = (
          mb: Mb,
          d0: number,
          y0: number,
          d1: number,
          y1: number,
          na: [number, number, number],
          nb: [number, number, number],
          ca: Rgb,
          cb: Rgb,
          uv = 1.2,
          ext = 0,
        ) => {
          const [e0, e1x] = [s0 - ext, s1 + ext];
          const q = [P(e0, d0, y0), P(e1x, d0, y0), P(e1x, d1, y1), P(e0, d1, y1)];
          const ids = [
            mb.v(q[0], na, [(t0 * PX) / uv, d0 / uv], ca),
            mb.v(q[1], na, [(t1 * PX) / uv, d0 / uv], ca),
            mb.v(q[2], nb, [(t1 * PX) / uv, (d1 + y1 - y0) / uv], cb),
            mb.v(q[3], nb, [(t0 * PX) / uv, (d1 + y1 - y0) / uv], cb),
          ];
          const e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]];
          const e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
          const f = [
            e1[1] * e2[2] - e1[2] * e2[1],
            e1[2] * e2[0] - e1[0] * e2[2],
            e1[0] * e2[1] - e1[1] * e2[0],
          ];
          const up = f[0] * (na[0] + nb[0]) + f[1] * (na[1] + nb[1]) + f[2] * (na[2] + nb[2]) > 0;
          mb.i.push(
            ...(up
              ? [ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]]
              : [ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]]),
          );
        };
        const face = nrm(-1, 0.12);
        const top = nrm(0, 1);
        const soft = LV.road + 0.004;
        strip(o.curb, 0, soft - 0.02, 0.018, H - 0.028, face, face, lo, c);
        strip(o.curb, 0.018, H - 0.028, 0.05, H, face, top, c, c);
        strip(o.curb, 0.05, H, 0.28, H, top, top, c, c);
        const paved = inPaved([m[0] + n[0] * 0.6, m[1] + n[1] * 0.6]);
        if (!paved) strip(o.curb, 0.28, H, 0.285, 0.06, nrm(1, 0.1), nrm(1, 0.1), c, lo);
        // Rãnh bê tông sát bó vỉa, hơi trũng.
        const gt = 0.84 + 0.16 * hash(Math.floor(serial / 2), 9, 5);
        const gd: Rgb = [gt * 0.62, gt * 0.62, gt * 0.6];
        const gl: Rgb = [gt, gt, gt * 0.98];
        strip(o.gutter, -0.34, soft + 0.002, -0.02, soft, top, top, gl, gl);
        strip(o.gutter, -0.03, soft + 0.001, 0.012, soft + 0.012, top, face, gl, gd);
        if (
          !inside(m, junction) &&
          !inside(m, HEX_ZONE) &&
          !junction.some((q) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 2)
        )
          // Đoạn ngắn ở chỗ cong: vạch chồm sang nhau vài cm cho liền nét.
          strip(
            o.line,
            -0.66,
            LV.line,
            -0.54,
            LV.line,
            top,
            top,
            [1, 1, 1],
            [1, 1, 1],
            1.2,
            (L < 4 ? 0.09 : 0.008) / PX,
          );
        if (!paved) {
          // Ta-luy cỏ sau bó vỉa đổ dần về nền.
          const w = 0.86 + 0.14 * hash(serial, 1, 8);
          strip(
            o.verge,
            0.28,
            H - 0.02,
            1.1,
            H - 0.02,
            top,
            top,
            [w * 0.7, w * 0.7, w * 0.7],
            [w, w, w],
            3.2,
          );
          strip(o.verge, 1.1, H - 0.02, 3.4, 0.022, top, top, [w, w, w], [w, w, w], 3.2);
        }
        if (serial % 19 === 7 && L > 5) {
          // Nắp thu nước: khung và song gang trên rãnh.
          const tm = (t0 + t1) / 2;
          const w = 0.42 / PX;
          const y = LV.line + 0.004;
          const q = (t: number, d: number) => P(tm + t * w, d, y);
          const add = (t: number, d0: number, d1: number, wd: number, col: Rgb) => {
            const v = [q(t - wd, d0), q(t + wd, d0), q(t + wd, d1), q(t - wd, d1)];
            const cr =
              (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]);
            if (cr > 0) v.reverse();
            o.grate.quad(v[0], v[1], v[2], v[3], { n: [0, 1, 0], c: col });
          };
          add(0, -0.33, -0.02, 1, [0.12, 0.12, 0.13]);
          for (let j = 0; j < 9; j++) add(-0.88 + j * 0.22, -0.31, -0.04, 0.055, [1, 1, 1]);
        }
      }
    }
  }
  return o;
}
