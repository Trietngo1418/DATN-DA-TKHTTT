// Quảng trường giữa tòa N1 và cổng, dựng theo ảnh thật của UEH (imports/photos): ảnh flycam thẳng đứng và chéo cho mặt bằng,
// ảnh "chữ UEH" cho mặt đứng: tường cong ốp đá xám có hàng rào lá đỏ, bậc ôm hai bên tường có tay vịn inox, bồn đá sẫm, hồ mép
// cong có ba đảo cây và vòi phun, chữ UEH chân xanh ngọc trên bệ granite, chậu hoa giấy, cột đèn cao, đường lát lục giác hoa cúc.
// Bãi quảng trường nằm trên dải lát giữa chân bậc và hồ (thêm so với ngoài đời), nên cụm bậc lùi về phía N1 chừng 4 m.
import { BufferAttribute, type BufferGeometry, ExtrudeGeometry, Shape } from "three";
import type { Tex } from "../gltf.ts";
import { makePng } from "../lib/textures.ts";
import { Frame, hash, Mb, type Rgb, type V3 } from "./kit.ts";
import { TERRACE_H as H, PX, planToScene, type V2 } from "./plan.ts";
import { LV } from "./street.ts";

/** Trục đối xứng của quảng trường và mép bắc hồ trên mặt bằng (điểm ảnh flycam). */
const AX = 467;
const AY = 256;
const o = planToScene([AX, AY]);
const s = planToScene([AX, AY + 1]);
/** Khung mét: x sang đông, z về phía đại lộ, gốc giữa mép bắc hồ. */
const F = new Frame([o[0], 0, o[1]], [s[0] - o[0], s[1] - o[1]]);
/** Mét trong khung quảng trường → điểm mặt bằng. */
export const mp = (x: number, z: number): V2 => [AX + x / PX, AY + z / PX];

/** Mặt tường cong (z tại x), cong ra phía hồ. */
const wallZ = (x: number) => -13.76 - 2.14 * (x / 14.1) ** 2;
const EDGE = 14.1;
const LANDING = 0.6;

const g = (k: number): Rgb => [k, k * 0.985, k * 0.955];

/** Vỉa đá lát đường phía nam: viên lục giác lệch cỡ, màu đất nung nhạt xen xám, cỏ mọc ở mạch (ảnh 360 quảng trường). */
export function hexStones(name = "tex-hex", size = 512): Tex {
  const n = 4;
  const jit = (i: number, j: number, k: number) =>
    (hash(((i % n) + n) % n, ((j % n) + n) % n, k) - 0.5) * 0.24;
  return makePng(name, size, size, (px, py) => {
    const u = (px / size) * n;
    const v = (py / size) * n;
    let d1 = 9;
    let d2 = 9;
    let id = 0;
    for (let j = Math.floor(v) - 2; j <= v + 2; j++)
      for (let i = Math.floor(u) - 2; i <= u + 2; i++) {
        const cx = i + 0.5 + (((j % 2) + 2) % 2) * 0.5 + jit(i, j, 5);
        const cy = j + 0.5 + jit(i, j, 6);
        const d = Math.hypot(u - cx, (v - cy) * 1.05);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = hash(((i % n) + n) % n, ((j % n) + n) % n, 7);
        } else if (d < d2) d2 = d;
      }
    const grain = 0.94 + 0.12 * hash(px, py, 8);
    const gap = d2 - d1;
    // Mạch rộng mọc cỏ, mép viên sứt nhẹ; đa số viên màu đào nhạt, có viên nâu cũ.
    const rough = 0.05 * hash(px >> 3, py >> 3, 10);
    if (gap < 0.12 + rough) {
      const t = grain * (0.72 + 0.5 * hash(px >> 1, py >> 1, 9));
      return [104 * t, 122 * t, 54 * t, 255];
    }
    const base = id < 0.22 ? [146, 122, 102] : id < 0.6 ? [204, 182, 160] : [190, 166, 144];
    const k = grain * (0.93 + 0.14 * id) * (gap < 0.19 + rough ? 0.84 : 1);
    return [
      Math.min(255, base[0] * k),
      Math.min(255, base[1] * k),
      Math.min(255, base[2] * k),
      255,
    ];
  });
}

/** Chữ có chân kiểu logo UEH; trả về nét ngoài (và lỗ) trong ô rộng w cao h, gốc giữa đáy. */
function serif(ch: "U" | "E" | "H", w: number, h: number): Shape {
  const T = w * 0.27; // thân
  const S = h * 0.085; // chân
  const E = w * 0.085; // chân nhô ra ngoài thân
  const x0 = -w / 2;
  const x1 = w / 2;
  const sh = new Shape();
  const m = (x: number, y: number) => sh.moveTo(x, y);
  const l = (x: number, y: number) => sh.lineTo(x, y);
  /** Góc lượn giữa thân và chân. */
  const q = (cx: number, cy: number, x: number, y: number) => sh.quadraticCurveTo(cx, cy, x, y);
  const R = E * 0.9;
  if (ch === "H") {
    const a = x0 + E;
    const b = a + T;
    const c = x1 - E - T;
    const d = x1 - E;
    const y1 = h * 0.45;
    const y2 = h * 0.555;
    m(x0, 0);
    l(b + E, 0);
    l(b + E, S * 0.6);
    q(b, S * 0.7, b, S + R);
    l(b, y1);
    l(c, y1);
    l(c, S + R);
    q(c, S * 0.7, c - E, S * 0.6);
    l(c - E, 0);
    l(x1, 0);
    l(x1, S * 0.6);
    q(d, S * 0.7, d, S + R);
    l(d, h - S - R);
    q(d, h - S * 0.7, x1, h - S * 0.6);
    l(x1, h);
    l(c - E, h);
    l(c - E, h - S * 0.6);
    q(c, h - S * 0.7, c, h - S - R);
    l(c, y2);
    l(b, y2);
    l(b, h - S - R);
    q(b, h - S * 0.7, b + E, h - S * 0.6);
    l(b + E, h);
    l(x0, h);
    l(x0, h - S * 0.6);
    q(a, h - S * 0.7, a, h - S - R);
    l(a, S + R);
    q(a, S * 0.7, x0, S * 0.6);
  } else if (ch === "E") {
    const a = x0 + E;
    const b = a + T;
    const y1 = h * 0.45;
    const y2 = h * 0.55;
    m(x0, 0);
    l(x1 - w * 0.03, 0);
    l(x1, h * 0.3);
    l(x1 - w * 0.06, h * 0.3);
    q(x1 - w * 0.14, S * 1.15, x1 - w * 0.42, S * 1.05);
    l(b, S * 1.05);
    l(b, y1);
    q(x1 - w * 0.31, y1, x1 - w * 0.27, h * 0.34);
    l(x1 - w * 0.2, h * 0.34);
    l(x1 - w * 0.2, h * 0.66);
    l(x1 - w * 0.27, h * 0.66);
    q(x1 - w * 0.31, y2, b, y2);
    l(b, h - S * 1.05);
    l(x1 - w * 0.44, h - S * 1.05);
    q(x1 - w * 0.17, h - S * 1.15, x1 - w * 0.12, h * 0.73);
    l(x1 - w * 0.06, h * 0.73);
    l(x1 - w * 0.07, h);
    l(x0, h);
    l(x0, h - S * 0.6);
    q(a, h - S * 0.7, a, h - S - R);
    l(a, S + R);
    q(a, S * 0.7, x0, S * 0.6);
  } else {
    const a = x0 + E;
    const b = a + T;
    const d = x1 - E * 1.1;
    const c = d - T * 0.62;
    m(x0, h);
    l(x0, h - S * 0.6);
    q(a, h - S * 0.7, a, h - S - R);
    l(a, h * 0.34);
    sh.bezierCurveTo(a, h * 0.06, x0 + w * 0.3, -h * 0.02, x0 + w * 0.52, -h * 0.02);
    sh.bezierCurveTo(x1 - w * 0.2, -h * 0.02, d, h * 0.1, d, h * 0.36);
    l(d, h - S - R);
    q(d, h - S * 0.7, x1, h - S * 0.6);
    l(x1, h);
    l(c - E, h);
    l(c - E, h - S * 0.6);
    q(c, h - S * 0.7, c, h - S - R);
    l(c, h * 0.37);
    sh.bezierCurveTo(c, h * 0.16, x1 - w * 0.28, h * 0.09, x0 + w * 0.6, h * 0.09);
    sh.bezierCurveTo(x0 + w * 0.46, h * 0.09, b, h * 0.16, b, h * 0.36);
    l(b, h - S - R);
    q(b, h - S * 0.7, b + E, h - S * 0.6);
    l(b + E, h);
  }
  sh.closePath();
  return sh;
}

const strip = (geo: BufferGeometry, cx: number, y: number, z: number): BufferGeometry => {
  const out = geo.index ? geo.toNonIndexed() : geo;
  out.translate(cx, y, z).applyMatrix4(F.matrix());
  const n = out.getAttribute("position").count;
  out.setAttribute("color", new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return out;
};

export type Plaza = {
  /** Đá xám sáng (tường, bậc, thành hồ), granite sẫm (bồn, bệ chữ), inox (tay vịn), cột đèn, bóng đèn. */
  stone: Mb;
  granite: Mb;
  steel: Mb;
  pole: Mb;
  lens: Mb;
  concrete: Mb;
  trunk: Mb;
  foam: Mb;
  /** Mặt đất trồng, cỏ. */
  soil: Mb;
  lawn: Mb;
  yellow: Mb;
  grey: Mb;
  /** Mặt đá thẻ xám của lối dốc và thềm bắc; mặt đá be của dốc bắc. */
  setts: Mb;
  sand: Mb;
  /** Mái căng: vải be, vải sẫm. */
  cloth: Mb;
  /** Cây kim loại trang trí (trắng, đỏ). */
  metal: Mb;
  letters: BufferGeometry[];
  /** Hàng rào lá đỏ, hàng rào xanh: từng đoạn 2 m (tâm x, z; cao; góc). */
  rust: V2[][];
  green: { a: V2; b: V2; y: number }[];
  /** Bụi lá, bụi hoa giấy, khóm lá vàng: điểm mặt bằng, cao độ, cỡ. */
  leaf: [V2, number, number][];
  bloom: [V2, number, number][];
  gold: [V2, number, number][];
  /** Bụi cắt tròn dưới chân tường: điểm, cao độ, cỡ, đỏ hay xanh. */
  balls: [V2, number, number, boolean][];
};

/** Gốc cau vua trên vỉa hè hai bên khối quảng trường (mét), cách nhau 6,2 m như ảnh flycam. */
export const palmAt = (sd: -1 | 1, i: number): [number, number] => [sd * 28.3, -37.6 + 6.2 * i];

/** Chiều quay của đa giác: 1 hoặc −1. */
const turn = (p: [number, number][]): number => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return Math.sign(a);
};

/** Tứ giác quay mặt về phía `n`, tự đổi chiều đỉnh khi dựng nửa đối xứng. */
function up3(mb: Mb, a: V3, b: V3, c: V3, d: V3, n: V3, col: Rgb, uv?: [number, number][]): void {
  const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  const k =
    (u[1] * v[2] - u[2] * v[1]) * n[0] +
    (u[2] * v[0] - u[0] * v[2]) * n[1] +
    (u[0] * v[1] - u[1] * v[0]) * n[2];
  if (k > 0) mb.quad(a, b, c, d, { n, c: col, uv });
  else mb.quad(d, c, b, a, { n, c: col, uv: uv && [uv[3], uv[2], uv[1], uv[0]] });
}

export function plaza(): Plaza {
  const stone = new Mb();
  const granite = new Mb();
  const steel = new Mb();
  const pole = new Mb();
  const lens = new Mb();
  const concrete = new Mb();
  const trunk = new Mb();
  const foam = new Mb();
  const soil = new Mb();
  const lawn = new Mb();
  const yellow = new Mb();
  const grey = new Mb();
  const setts = new Mb();
  const sand = new Mb();
  const cloth = new Mb();
  const metal = new Mb();
  const balls: Plaza["balls"] = [];
  const leaf: Plaza["leaf"] = [];
  const bloom: Plaza["bloom"] = [];
  const gold: Plaza["gold"] = [];
  const green: Plaza["green"] = [];
  const rust: V2[][] = [];
  const pt = (x: number, y: number, z: number): V3 => F.pt(x, y, z);
  const pts = (list: [number, number][]) =>
    list.map(([x, z]) => {
      const q = F.pt(x, 0, z);
      return [q[0], q[2]] as [number, number];
    });
  const poly = (
    mb: Mb,
    list: [number, number][],
    y0: number,
    y1: number,
    c: Rgb,
    b = 0.02,
    uv = 1.2,
  ) => mb.prism(pts(list), y0, y1, { b, c, uv });

  /** Khối theo dải cong: x qua các mốc, mặt trước zF(x), mặt sau zB(x) (zB < zF), đáy y0, đỉnh y1. */
  const band = (
    mb: Mb,
    xs: number[],
    zF: (x: number) => number,
    zB: (x: number) => number,
    y0: number,
    y1: number,
    c: (i: number) => Rgb,
    ends = true,
  ) => {
    for (let i = 0; i < xs.length - 1; i++) {
      const [a, b] = [xs[i], xs[i + 1]];
      const k = c(i);
      const uv = (p: [number, number][]): [number, number][] =>
        p.map(([u, v]) => [u / 1.2, v / 1.2]);
      mb.quad(pt(a, y0, zF(a)), pt(b, y0, zF(b)), pt(b, y1, zF(b)), pt(a, y1, zF(a)), {
        c: k,
        uv: uv([
          [a, -y0],
          [b, -y0],
          [b, -y1],
          [a, -y1],
        ]),
      });
      mb.quad(pt(a, y1, zF(a)), pt(b, y1, zF(b)), pt(b, y1, zB(b)), pt(a, y1, zB(a)), {
        c: k,
        uv: uv([
          [a, zF(a)],
          [b, zF(b)],
          [b, zB(b)],
          [a, zB(a)],
        ]),
      });
    }
    if (!ends) return;
    const n = xs.length - 1;
    const [a, b] = [xs[0], xs[n]];
    mb.quad(pt(a, y0, zB(a)), pt(a, y0, zF(a)), pt(a, y1, zF(a)), pt(a, y1, zB(a)), { c: c(0) });
    mb.quad(pt(b, y0, zF(b)), pt(b, y0, zB(b)), pt(b, y1, zB(b)), pt(b, y1, zF(b)), {
      c: c(n - 1),
    });
  };
  const range = (a: number, b: number, step: number) => {
    const n = Math.max(1, Math.round(Math.abs(b - a) / step));
    return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  };

  // ---------- tường cong ốp đá, hàng rào lá đỏ trên đỉnh ----------
  const panels = range(-EDGE, EDGE, 1.175);
  band(
    stone,
    panels,
    wallZ,
    (x) => wallZ(x) - 0.3,
    0,
    H,
    (i) => g(0.86 + 0.12 * hash(i, 1, 61)),
  );
  for (const x of panels.slice(1, -1)) {
    const z = wallZ(x) + 0.004;
    stone.quad(
      pt(x - 0.007, LANDING, z),
      pt(x + 0.007, LANDING, z),
      pt(x + 0.007, H, z),
      pt(x - 0.007, H, z),
      { c: g(0.3) },
    );
  }
  band(
    stone,
    range(-9.4, 9.4, 2.35),
    (x) => wallZ(x) + 0.05,
    (x) => wallZ(x) - 0.28,
    H,
    H + 0.09,
    () => g(0.95),
  );
  // Hàng rào thấp chắn mặt đường trước N1.
  green.push({ a: mp(-9.8, -46.1), b: mp(6.4, -46.1), y: 0.12 });
  const row: V2[] = range(-9.4, 9.4, 1.9).map((x) => mp(x, wallZ(x) - 0.72));
  rust.push(row);

  for (const sd of [-1, 1] as const) {
    const X = (x: number) => sd * x;
    const xs = (a: number, b: number, st: number) => {
      const r = range(a, b, st).map(X);
      return sd > 0 ? r : r.reverse();
    };
    // ---------- bậc dưới: bốn bậc rộng từ dải lát lên chiếu nghỉ ----------
    for (let i = 0; i < 4; i++) {
      const y = 0.15 * (i + 1);
      const zf = -9.7 - 0.36 * i;
      band(
        stone,
        xs(2.05, 9.4, 1.84),
        () => zf - 0.03,
        () => zf - 0.42,
        y - 0.15,
        y - 0.035,
        () => g(0.7),
      );
      band(
        stone,
        xs(2.05, 9.4, 1.84),
        () => zf,
        () => zf - 0.42,
        y - 0.035,
        y,
        (k) => g(0.9 + 0.08 * hash(k, i, 62)),
      );
    }
    // Chiếu nghỉ tới chân tường.
    band(
      stone,
      xs(0, 9.4, 1.175),
      () => -11.1,
      wallZ,
      0.3,
      LANDING,
      (k) => g(0.84 + 0.07 * hash(k, 2, 63)),
      false,
    );
    // ---------- bậc ôm tường: tám bậc leo ra hai phía, rộng 2 m ----------
    const w = 2.05;
    const outer = (x: number) => wallZ(x) + w;
    const n = 8;
    const rise = (H - LANDING) / n;
    const x0 = 6.1;
    const run = 0.42;
    for (let i = 0; i < n; i++) {
      const a = x0 + i * run;
      const y1 = LANDING + rise * (i + 1);
      const e = [X(a), X(a + run + 0.02)].sort((p, q) => p - q);
      band(stone, e, outer, wallZ, LANDING, y1, () => g(0.9 - 0.05 * (i % 2)));
    }
    // Sàn trên nối ra mặt quảng trường.
    const xT = x0 + n * run;
    band(
      stone,
      xs(xT, 14.3, 1.3),
      (x) => (Math.abs(x) > EDGE ? wallZ(EDGE) + w : outer(x)),
      (x) => (Math.abs(x) > EDGE ? wallZ(EDGE) : wallZ(x)),
      0,
      H,
      (k) => g(0.86 + 0.08 * hash(k, 3, 64)),
    );
    // Má bậc: khối đá giật cấp chạy theo bậc ở mép ngoài.
    for (let i = 0; i < n; i += 2) {
      const a = x0 + i * run;
      const e = [X(a), X(a + run * 2)].sort((p, q) => p - q);
      band(
        stone,
        e,
        (x) => outer(x) + 0.34,
        outer,
        0,
        LANDING + rise * (i + 2) + 0.12,
        () => g(0.95 - 0.07 * ((i / 2) % 2)),
      );
    }
    // ---------- tay vịn inox hai bên bậc leo ----------
    const yAt = (x: number) =>
      LANDING + Math.max(0, Math.min(1, (x - x0) / (n * run))) * (H - LANDING);
    for (const [zOff, xa, xb] of [
      [0.12, x0 - 0.5, xT + 0.6],
      [w + 0.17, x0 - 0.5, 16.3],
    ] as const) {
      const at = (x: number, y: number) => pt(X(x), y, (x > EDGE ? wallZ(EDGE) : wallZ(x)) + zOff);
      const nodes = [
        xa,
        x0,
        ...range(x0 + 0.84, xT, 0.84),
        ...(xb > xT + 1 ? range(xT + 1.4, xb, 1.4) : [xb]),
      ];
      const foot = (x: number) => (zOff > 1 && x >= x0 && x < xT ? yAt(x) + 0.16 : yAt(x));
      for (let i = 0; i < nodes.length; i++) {
        const x = nodes[i];
        steel.rod(at(x, foot(x)), at(x, yAt(x) + 0.92), 0.02, 4, g(0.95));
        if (i)
          for (const [dy, r] of [
            [0.92, 0.026],
            [0.5, 0.013],
          ])
            steel.rod(
              at(nodes[i - 1], yAt(nodes[i - 1]) + dy),
              at(x, yAt(x) + dy),
              r,
              r > 0.02 ? 5 : 3,
              g(0.95),
            );
      }
    }
    // ---------- bồn trước: thành granite sẫm, bụi lá, khóm lá vàng ----------
    const bed = (list: [number, number][], h: number, mb: Mb, c: Rgb) => {
      const p = list.map(([x, z]) => [X(x), z] as [number, number]);
      poly(mb, p, 0, h, c, 0.03);
      const cx = p.reduce((a, q) => a + q[0], 0) / p.length;
      const cz = p.reduce((a, q) => a + q[1], 0) / p.length;
      const k = p.map(([x, z]) => {
        const L = Math.hypot(x - cx, z - cz);
        return [cx + ((x - cx) * (L - 0.28)) / L, cz + ((z - cz) * (L - 0.28)) / L] as [
          number,
          number,
        ];
      });
      soil.prism(pts(k), h - 0.05, h + 0.02, { b: 0, c: [0.75, 0.7, 0.55], uv: 3.2 });
    };
    bed(
      [
        [9.75, -9.7],
        [15, -9.7],
        [14.6, -11.4],
        [9.75, -11.4],
      ],
      0.42,
      granite,
      g(1),
    );
    bed(
      [
        [9.75, -11.4],
        [14.6, -11.4],
        [14.1, -13.4],
        [13, -13.1],
        [9.75, -12.1],
      ],
      1.05,
      stone,
      g(0.82),
    );
    for (let i = 0; i < 7; i++) {
      const x = 10.2 + i * 0.68;
      leaf.push([mp(X(x), -10.9 + 0.2 * (hash(i, 4, 65) - 0.5)), 0.4, 0.8]);
      gold.push([mp(X(x + 0.2), -10.1), 0.42, 1.25 + 0.4 * hash(i, 5, 66)]);
      leaf.push([mp(X(x + 0.1), -12.1 - 0.1 * i * 0.6), 1.0, 0.85]);
    }
    // ---------- cầu thang ngoài: mười một bậc rộng chạy chéo từ lối trên tường xuống sân hồ ----------
    const inner = (z: number) => 14 + 3.7 * Math.max(0, (z + 21.8) / 21.8) ** 1.25;
    const outerX = (z: number) => 15 + 5.9 * ((z + 21.8) / 21.8);
    const STAIR = -10.4;
    const N = 11;
    const cell = (z0: number, z1: number, pad = 0): [number, number][] => [
      [X(inner(z0) - pad), z0],
      [X(outerX(z0) + pad), z0],
      [X(outerX(z1) + pad), z1],
      [X(inner(z1) - pad), z1],
    ];
    for (const [z0, z1] of [
      [-21.8, -16.1],
      [-16.1, STAIR],
    ])
      poly(stone, cell(z0, z1, 0.02), 0, H + 0.012, g(0.9), 0, 1.2);
    for (let i = 0; i < N; i++) {
      const z0 = STAIR + (-STAIR * i) / N;
      const y = H - (H * (i + 1)) / (N + 1);
      // Mặt bậc sáng, cổ bậc tối dưới mũi bậc như ảnh flycam.
      poly(stone, cell(z0, z0 - STAIR / N + 0.05), Math.max(0, y - 0.045), y, g(1), 0, 1.2);
      poly(stone, cell(z0, z0 - STAIR / N), 0, Math.max(0.01, y - 0.045), g(0.5), 0, 1.2);
    }
    // Tường ngoài ốp đá, giật cấp theo bậc, mỗi cấp một khối cây cắt vuông (ảnh flycam chéo).
    const SEG: [number, number, number][] = [
      [-21.6, -16.2, H + 0.42],
      [-16.2, -10.6, H + 0.42],
      [-10.6, -8, H + 0.1],
      [-8, -5.4, H - 0.35],
      [-5.4, -2.8, H - 0.8],
      [-2.8, -0.2, H - 1.22],
    ];
    for (const [k, [z0, z1, y]] of SEG.entries()) {
      poly(
        stone,
        [
          [X(outerX(z0) + 0.02), z0],
          [X(outerX(z0) + 0.95), z0],
          [X(outerX(z1) + 0.95), z1],
          [X(outerX(z1) + 0.02), z1],
        ],
        0,
        y,
        g(0.88 + 0.08 * (k % 2)),
        0.025,
        1.2,
      );
      // Ron giữa các tấm ốp mặt ngoài.
      const n = Math.max(2, Math.round((z1 - z0) / 1.3));
      for (let i = 0; i <= n; i++) {
        const z = z0 + ((z1 - z0) * i) / n;
        const xo = outerX(z) + 0.956;
        up3(
          stone,
          pt(X(xo), 0, z - 0.008),
          pt(X(xo), 0, z + 0.008),
          pt(X(xo), y - 0.03, z + 0.008),
          pt(X(xo), y - 0.03, z - 0.008),
          F.dir(sd, 0, 0),
          g(0.3),
        );
      }
      const cubes = k < 2 ? 3 : 1;
      for (let i = 0; i < cubes; i++) {
        const L = (z1 - z0) / cubes;
        const [a, b] = [z0 + L * i + 0.22, z0 + L * (i + 1) - (k < 2 ? 0.22 : 0.9)];
        green.push({ a: mp(X(outerX(a) + 0.48), a), b: mp(X(outerX(b) + 0.48), b), y: y - 0.03 });
      }
    }
    // Cửa kho dưới lối trên, nhìn từ lối dốc.
    {
      const [z0, z1] = [-13.2, -12.1];
      up3(
        granite,
        pt(X(outerX(z0) + 0.965), 0.16, z0),
        pt(X(outerX(z1) + 0.965), 0.16, z1),
        pt(X(outerX(z1) + 0.965), 1.86, z1),
        pt(X(outerX(z0) + 0.965), 1.86, z0),
        F.dir(sd, 0, 0),
        g(0.55),
      );
    }
    // Bồn hẹp có hàng rào xanh ôm mé trong cầu thang.
    bed(
      [
        [15.5, -9.2],
        [inner(-9.2) - 0.05, -9.2],
        [inner(1) - 0.05, 1],
        [16.3, 1],
      ],
      0.4,
      granite,
      g(1),
    );
    green.push({ a: mp(X(15.75), -8.8), b: mp(X(17.05), 0.6), y: 0.38 });

    // ---------- lối dốc ngoài: từ sân hồ lên ngang mặt quảng trường rồi xuống vỉa hè phía N1 ----------
    const PATH: [number, number, number, number][] = [
      // z, mép trong, mép ngoài, cao độ
      [-39.6, 23.6, 26, 0.15],
      [-37, 20.6, 26, 0.45],
      [-34.6, 18.9, 26, 0.75],
      [-31.6, 17.6, 25.6, 1.12],
      [-27, 15.2, 20.9, H - 0.02],
      [-25, 14.9, 20.9, H - 0.01],
      [-22.6, 14.2, 21.5, H - 0.01],
      [-21.7, 16.2, 21.7, H - 0.12],
      [-15, 18.6, 23.3, 1.12],
      [-8, 20.6, 24.8, 0.6],
      [-1.4, 22.4, 25.6, 0.15],
    ];
    for (let i = 1; i < PATH.length; i++) {
      const [za, ia, oa, ya] = PATH[i - 1];
      const [zb, ib, ob, yb] = PATH[i];
      const uv = (x: number, z: number): [number, number] => [x / 1.2, z / 1.2];
      up3(
        setts,
        pt(X(ia), ya, za),
        pt(X(oa), ya, za),
        pt(X(ob), yb, zb),
        pt(X(ib), yb, zb),
        [0, 1, 0],
        g(1),
        [uv(ia, za), uv(oa, za), uv(ob, zb), uv(ib, zb)],
      );
      for (const [xa, xb, out] of [
        [ia, ib, -1],
        [oa, ob, 1],
      ]) {
        // Bó vỉa trắng dọc hai mép lối.
        const w = 0.26 * out;
        const h = 0.16;
        up3(
          stone,
          pt(X(xa), ya + h, za),
          pt(X(xa + w), ya + h, za),
          pt(X(xb + w), yb + h, zb),
          pt(X(xb), yb + h, zb),
          [0, 1, 0],
          g(1),
        );
        up3(
          stone,
          pt(X(xa + w), 0, za),
          pt(X(xb + w), 0, zb),
          pt(X(xb + w), yb + h, zb),
          pt(X(xa + w), ya + h, za),
          F.dir(sd * out, 0, 0),
          g(0.86),
        );
        up3(
          stone,
          pt(X(xa), ya, za),
          pt(X(xb), yb, zb),
          pt(X(xb), yb + h, zb),
          pt(X(xa), ya + h, za),
          F.dir(-sd * out, 0, 0),
          g(0.86),
        );
      }
    }
    // Dải cây giữa tường và lối dốc.
    const rampIn = (z: number): number => {
      const i = Math.max(
        1,
        PATH.findIndex((p) => p[0] >= z),
      );
      const [a, b] = [PATH[i - 1], PATH[i]];
      return a[1] + ((b[1] - a[1]) * (z - a[0])) / (b[0] - a[0]);
    };
    const gap = (z: number): [number, number] => [outerX(z) + 0.95, rampIn(z) - 0.24];
    const zs = [-19.8, -15, -8, -1.5];
    poly(
      soil,
      [
        ...zs.map((z) => [X(gap(z)[0]), z] as [number, number]),
        ...[...zs].reverse().map((z) => [X(gap(z)[1]), z] as [number, number]),
      ],
      0,
      0.16,
      [0.85, 0.85, 0.7],
      0.02,
      3.2,
    );
    for (let i = 0; i < 17; i++) {
      const z = -19.3 + i * 1.09;
      const [a, b] = gap(z);
      const q = mp(X((a + b) / 2), z);
      if (i % 2) leaf.push([q, 0.12, 0.6]);
      else balls.push([q, 0.12, 0.66, i % 4 === 0]);
    }

    // ---------- vườn giếng tròn giữa lối dốc và vỉa hè ----------
    const WELL: [number, number][] = [
      [25.8, -30.6],
      [21.5, -26.9],
      [21.9, -23],
      [23.9, -14.4],
      [25.8, -8.4],
    ];
    poly(
      soil,
      WELL.map(([x, z]) => [X(x), z] as [number, number]),
      0,
      0.3,
      [0.85, 0.85, 0.7],
      0.04,
      3.2,
    );
    {
      const c = pt(X(23.7), 0, -26);
      const K = 20;
      for (let i = 0; i < K; i++) {
        const [a, b] = [(i / K) * 6.28319, ((i + 1) / K) * 6.28319];
        const q = (r: number, t: number): [number, number] => [
          c[0] + Math.cos(t) * r,
          c[2] + Math.sin(t) * r,
        ];
        stone.prism([q(1.5, a), q(1.85, a), q(1.85, b), q(1.5, b)], 0.1, 0.56, {
          b: 0,
          c: g(0.95),
        });
      }
      granite.prism(
        Array.from({ length: K }, (_, i) => [
          c[0] + Math.cos((i / K) * 6.28319) * 1.52,
          c[2] + Math.sin((i / K) * 6.28319) * 1.52,
        ]) as [number, number][],
        0.1,
        0.36,
        { b: 0, c: g(0.45) },
      );
    }
    for (const [x, z, k] of [
      [25, -28.9, 1],
      [24.9, -23.2, 1.05],
      [22.6, -23.4, 0.8],
      [24.2, -21, 1],
      [25.2, -18.8, 1],
      [23.6, -18.4, 0.8],
      [24.6, -16, 1],
      [25.3, -13.4, 0.95],
      [25.2, -11.2, 0.8],
    ])
      leaf.push([mp(X(x), z), 0.26, k]);
    for (const [x, z] of [
      [22.4, -28],
      [23.3, -21.9],
      [24.1, -17],
      [24.7, -14.3],
    ])
      gold.push([mp(X(x), z), 0.28, 1.3]);

    // ---------- vườn góc: hai góc bắc hình cánh, hai góc nam vát ----------
    const NORTH: [number, number][] = [
      [16.4, -40.4],
      [17, -43],
      [21.6, -43],
      [23.2, -40.6],
      [18.8, -36],
    ];
    bed(NORTH, 0.5, stone, g(0.96));
    const SOUTH: [number, number][] = [
      [18.5, 5.4],
      [25.6, 4.2],
      [25.6, 12.6],
      [22, 16.1],
      [19.7, 16.1],
    ];
    bed(SOUTH, 0.34, stone, g(0.98));
    const inside = (p: [number, number][], x: number, z: number) =>
      p.every((a, i) => {
        const b = p[(i + 1) % p.length];
        const c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
        return Math.abs(c) / Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.55 && c * turn(p) > 0;
      });
    for (const [p, y, x0, z0, nx, nz] of [
      [NORTH, 0.46, 16.8, -42.6, 6, 6],
      [SOUTH, 0.3, 18.9, 5, 6, 9],
    ] as const)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < nz; j++) {
          const x = x0 + 1.28 * i + 0.64 * (j % 2) + 0.4 * (hash(i, j, 81) - 0.5);
          const z = z0 + 1.25 * j + 0.4 * (hash(i, j, 82) - 0.5);
          if (!inside(p as [number, number][], x, z)) continue;
          const t = hash(i, j, 83);
          if (t < 0.14) bloom.push([mp(X(x), z), y, 0.95]);
          else if (t < 0.3) gold.push([mp(X(x), z), y, 1.6]);
          else leaf.push([mp(X(x), z), y, 0.95 + 0.3 * t]);
        }

    // ---------- vỉa hè quanh khối: dải bó đá trắng hai cấp, dải gạch vàng dẫn hướng, bụi tròn quanh gốc cau ----------
    const RIM: [number, number][] = [
      [26, -39.2],
      [26, 12.8],
      [22.2, 16.5],
      [0, 16.5],
    ];
    for (let i = 1; i < RIM.length; i++) {
      const [ax, az] = RIM[i - 1];
      const [bx, bz] = RIM[i];
      const L = Math.hypot(bx - ax, bz - az);
      const [nx, nz] = [-(bz - az) / L, (bx - ax) / L];
      const lane = (d0: number, d1: number, t0 = 0, t1 = 1): [number, number][] => {
        const at = (t: number, d: number): [number, number] => [
          X(ax + (bx - ax) * t - nx * d),
          az + (bz - az) * t - nz * d,
        ];
        return [at(t0, d0), at(t1, d0), at(t1, d1), at(t0, d1)];
      };
      // Chừa lối ra vỉa hè ở chân dốc.
      const runs: [number, number][] =
        i === 1
          ? [
              [0, 31.6 / L],
              [43.4 / L, 1],
            ]
          : [[0, 1]];
      for (const [t0, t1] of runs) {
        poly(stone, lane(0, 0.34, t0, t1), 0, 0.3, g(1), 0.02);
        poly(stone, lane(0.34, 0.72, t0, t1), 0, 0.21, g(0.92), 0.02);
      }
      const q = lane(1.35, 1.68).map(([x, z]) => pt(x, 0.158, z)) as [V3, V3, V3, V3];
      up3(yellow, ...q, [0, 1, 0], [1.12, 1, 1.5]);
    }
    for (let i = 0; i < 9; i++) {
      const c = palmAt(sd, i);
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + i;
        leaf.push([mp(c[0] + Math.cos(a) * 0.36, c[1] + Math.sin(a) * 0.36), 0.12, 0.62]);
      }
    }
    // Khối đá ngồi quanh hồ và trước vườn góc.
    for (const [x, z, long] of [
      [13.6, 1.4, 0],
      [13.8, 6.6, 0],
      [14, 11.2, 0],
      [17.4, 6.6, 0],
      [18.3, 11.3, 0],
    ]) {
      const [a, b] = long ? [0.8, 0.24] : [0.24, 0.8];
      poly(
        stone,
        [
          [X(x - a), z - b],
          [X(x + a), z - b],
          [X(x + a), z + b],
          [X(x - a), z + b],
        ],
        0.1,
        0.56,
        g(1.02),
        0.03,
      );
    }
    // ---------- bồn trên mặt quảng trường (hai bồn thoi, hai tam giác) ----------
    const up: [number, number][] = [
      [14.3, -32.6],
      [11.4, -27.6],
      [13.6, -23.3],
      [14.7, -26.4],
    ];
    const q = up.map(([x, z]) => [X(x), z] as [number, number]);
    poly(granite, q, H, H + 0.4, g(1), 0.03);
    soil.prism(
      pts(
        q.map(
          ([x, z]) =>
            [X(13.5) + (x - X(13.5)) * 0.84, -27.5 + (z + 27.5) * 0.88] as [number, number],
        ),
      ),
      H + 0.3,
      H + 0.42,
      { b: 0, c: [0.75, 0.7, 0.55], uv: 3.2 },
    );
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      leaf.push([
        mp(X(13.6 - 0.9 * Math.sin(t * Math.PI) + 0.5 * (hash(i, 6, 67) - 0.5)), -31.6 + t * 7.4),
        H + 0.36,
        0.8,
      ]);
      if (i % 2)
        gold.push([mp(X(12.7 - 0.5 * Math.sin(t * Math.PI)), -30.6 + t * 5.4), H + 0.42, 1.1]);
    }
    // ---------- cột đèn cao có vành đèn ----------
    for (const [x, z] of [
      [18.75, -14.4],
      [20.4, -40.6],
    ]) {
      const c = pt(X(x), 0, z);
      const at = (dx: number, y: number, dz: number): V3 => [c[0] + dx, y, c[2] + dz];
      concrete.prism(
        [
          [c[0] - 0.4, c[2] - 0.4],
          [c[0] + 0.4, c[2] - 0.4],
          [c[0] + 0.4, c[2] + 0.4],
          [c[0] - 0.4, c[2] + 0.4],
        ],
        0,
        0.45,
        { b: 0.04, c: g(0.9) },
      );
      pole.rod(at(0, 0.4, 0), at(0, 13.2, 0), 0.13, 8, g(1.02), 0.07);
      const R = 0.85;
      const K = 16;
      for (let i = 0; i < K; i++) {
        const [a, b] = [(i / K) * Math.PI * 2, ((i + 1) / K) * Math.PI * 2];
        pole.rod(
          at(Math.cos(a) * R, 13.1, Math.sin(a) * R),
          at(Math.cos(b) * R, 13.1, Math.sin(b) * R),
          0.055,
          3,
        );
        if (i % 2 === 0) {
          if (i % 4 === 0)
            pole.rod(at(0, 13.15, 0), at(Math.cos(a) * R, 13.1, Math.sin(a) * R), 0.03, 3);
          const [ca, sa] = [Math.cos(a), Math.sin(a)];
          const d = (r: number, t: number): [number, number] => [
            c[0] + ca * r - sa * t,
            c[2] + sa * r + ca * t,
          ];
          lens.prism([d(0.42, -0.14), d(0.78, -0.14), d(0.78, 0.14), d(0.42, 0.14)], 12.93, 13.02, {
            b: 0,
          });
          pole.prism([d(0.4, -0.16), d(0.8, -0.16), d(0.8, 0.16), d(0.4, 0.16)], 13.021, 13.1, {
            b: 0,
          });
        }
      }
    }
    // ---------- chậu đá mài trồng hoa giấy hai đầu bệ chữ ----------
    {
      const c = pt(X(6.7), 0, 14.9);
      const K = 14;
      const ringAt = (r: number, y: number, i: number): V3 => [
        c[0] + Math.cos((i / K) * Math.PI * 2) * r,
        y,
        c[2] + Math.sin((i / K) * Math.PI * 2) * r,
      ];
      const prof: [number, number][] = [
        [0.36, 0],
        [0.55, 0.42],
        [0.62, 0.78],
        [0.62, 0.84],
        [0.54, 0.84],
        [0.52, 0.74],
      ];
      for (let i = 0; i < K; i++)
        for (let j = 0; j < prof.length - 1; j++) {
          const [r0, y0] = prof[j];
          const [r1, y1] = prof[j + 1];
          concrete.quad(
            ringAt(r0, y0, i + 1),
            ringAt(r0, y0, i),
            ringAt(r1, y1, i),
            ringAt(r1, y1, i + 1),
            { c: g(0.78 + 0.2 * hash(i, j, 68)) },
          );
        }
      const top = (dx: number, y: number, dz: number): V3 => [c[0] + dx, y, c[2] + dz];
      trunk.rod(top(0, 0.7, 0), top(0.12, 1.25, 0.05), 0.075, 6, [0.8, 0.75, 0.68], 0.055);
      for (const [dx, dy, dz] of [
        [-0.5, 1.8, 0.2],
        [0.65, 1.9, -0.15],
        [0.1, 2.05, 0.35],
        [0.05, 1.9, -0.5],
      ])
        trunk.rod(top(0.12, 1.22, 0.05), top(dx, dy, dz), 0.045, 5, [0.8, 0.75, 0.68], 0.02);
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const r = i ? 0.62 : 0;
        bloom.push([
          mp(X(6.7) + Math.cos(a) * r, 14.9 + Math.sin(a) * r),
          1.32 + 0.4 * hash(i, 7, 69),
          0.95,
        ]);
      }
    }
    // Khóm lá vàng dọc hai bên hồ và sau bệ chữ; bụi lá thấp.
    for (let i = 0; i < 14; i++)
      gold.push([mp(X(6.5 + i * 0.52), 12.6 + (i % 2) * 0.8 + 0.3 * hash(i, 8, 70)), 0.14, 2.1]);
    for (let i = 0; i < 7; i++)
      leaf.push([mp(X(8.4 + i * 0.8), 13.6 + 0.4 * hash(i, 9, 71)), 0.12, 0.75]);
  }

  // ---------- bồn giữa hai cánh bậc: cây nhỏ, vòng bụi vàng ----------
  poly(
    stone,
    [
      [-1.9, -9.6],
      [1.9, -9.6],
      [1.9, -13.2],
      [-1.9, -13.2],
    ],
    0,
    0.95,
    g(0.92),
    0.03,
  );
  soil.prism(
    pts([
      [-1.6, -9.9],
      [1.6, -9.9],
      [1.6, -12.9],
      [-1.6, -12.9],
    ]),
    0.85,
    0.97,
    { b: 0, c: [0.75, 0.7, 0.55], uv: 3.2 },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    leaf.push([mp(Math.cos(a) * 1.05, -11.4 + Math.sin(a) * 0.95), 0.92, 0.8]);
  }

  // ---------- hồ: bậc nước phía bắc, ba đảo cây ----------
  const poolN = (x: number) => 0.75 - 0.75 * (x / 11.8) ** 2;
  for (const [k, off] of [0.95, 1.75, 2.55].entries())
    band(
      stone,
      range(-11.6, 11.6, 2.9),
      (x) => poolN(x) + off + 0.09,
      (x) => poolN(x) + off,
      0.28,
      0.306 - k * 0.001,
      () => [0.42, 0.52, 0.47],
      false,
    );
  {
    const ring: [number, number][] = [
      ...range(-12, 12, 3).map((x) => [x, poolN(x) - 1.05] as [number, number]),
      [13.6, 12.7],
      [6, 12.75],
    ];
    const west: [number, number][] = [
      [-6, 12.75],
      [-13.6, 12.7],
      [-12, poolN(12) - 1.05],
    ];
    for (const line of [ring, west])
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1], line[i]];
        const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.52);
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          const w = 0.1 * (hash(i * 50 + k, 3, 87) - 0.5);
          gold.push([
            mp(a[0] + (b[0] - a[0]) * t + w, a[1] + (b[1] - a[1]) * t + w),
            0.13,
            0.95 + 0.35 * hash(i * 50 + k, 4, 88),
          ]);
        }
      }
  }
  for (const [x, z, r] of ISLETS) {
    const c = pt(x, 0, z);
    const K = 15;
    for (let i = 0; i < K; i++) {
      // Viền đá tảng quanh đảo.
      const a = (i / K) * Math.PI * 2;
      const rr = r + 0.05 * hash(i, 10, 72);
      const [px, pz] = [c[0] + Math.cos(a) * rr, c[2] + Math.sin(a) * rr];
      const w = 0.26 + 0.06 * hash(i, 11, 73);
      const h = 0.4 + 0.14 * hash(i, 12, 74);
      const [ca, sa] = [Math.cos(a), Math.sin(a)];
      const d = (u: number, v: number): [number, number] => [
        px + ca * u - sa * v,
        pz + sa * u + ca * v,
      ];
      granite.prism([d(-0.16, -w), d(0.16, -w * 0.85), d(0.18, w * 0.85), d(-0.16, w)], 0.1, h, {
        b: 0.05,
        c: g(1.1 + 0.5 * hash(i, 13, 75)),
      });
    }
    lawn.prism(
      Array.from(
        { length: 14 },
        (_, i) =>
          [
            c[0] + Math.cos((i / 14) * 6.2832) * (r - 0.05),
            c[2] + Math.sin((i / 14) * 6.2832) * (r - 0.05),
          ] as [number, number],
      ),
      0.3,
      0.42,
      { b: 0, uv: 3.2 },
    );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      leaf.push([mp(x + Math.cos(a) * r * 0.62, z + Math.sin(a) * r * 0.62), 0.38, 0.82]);
    }
  }
  // Vòi phun: cột bọt giữa, tia mảnh rơi thành vòm; bốn vòi sủi nhỏ.
  {
    const c = pt(0, 0, 5.6);
    const at = (r: number, a: number, y: number): V3 => [
      c[0] + Math.cos(a) * r,
      y,
      c[2] + Math.sin(a) * r,
    ];
    for (let i = 0; i < 5; i++)
      foam.rod(
        at(0.07 * (i ? 1 : 0), i * 1.6, 0.28),
        at(0.1 * (i ? 1 : 0), i * 1.6 + 0.3, 1.35 - i * 0.14),
        0.1,
        6,
        [1, 1, 1],
        0.03,
      );
    const J = 22;
    for (let k = 0; k < J; k++) {
      const a = (k / J) * Math.PI * 2;
      let prev = at(0.3, a, 0.4);
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const q = at(0.3 + 2 * t, a, 0.4 + 4.9 * t * (1 - t) * 1.25 - 0.1 * t);
        foam.rod(prev, q, 0.011, 3);
        prev = q;
      }
      foam.rod(at(2.3, a, 0.3), at(2.33, a, 0.37), 0.05, 3, [1, 1, 1], 0.01);
    }
    for (const [x, z] of [
      [-4.6, 4.2],
      [4.4, 3.6],
      [-4.9, 9],
      [-1.8, 9.6],
    ]) {
      const b = pt(x, 0.28, z);
      foam.rod(b, [b[0], 0.62, b[2]], 0.09, 6, [1, 1, 1], 0.03);
    }
  }

  // ---------- bệ chữ UEH: granite nâu sẫm, mặt cỏ, chữ có chân ----------
  const base: [number, number][] = [
    [-5.45, 16.1],
    [5.45, 16.1],
    [4.9, 12.2],
    [-4.9, 12.2],
  ];
  poly(granite, base, 0, 0.56, [1.02, 0.99, 0.97], 0.03, 1.2);
  for (const x of [-1.8, 1.8]) {
    const z = 16.104;
    granite.quad(
      pt(x - 0.006, 0.02, z),
      pt(x + 0.006, 0.02, z),
      pt(x + 0.006, 0.53, z),
      pt(x - 0.006, 0.53, z),
      { c: g(0.2) },
    );
  }
  lawn.prism(
    pts([
      [-5.1, 15.78],
      [5.1, 15.78],
      [4.6, 12.5],
      [-4.6, 12.5],
    ]),
    0.5,
    0.62,
    { b: 0.05, uv: 3.2 },
  );
  const letters = (
    [
      ["U", -2.36],
      ["E", 0],
      ["H", 2.36],
    ] as const
  ).map(([ch, x]) =>
    strip(
      new ExtrudeGeometry(serif(ch, ch === "E" ? 1.92 : 2.2, 1.95), {
        depth: 0.3,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelOffset: -0.018,
        bevelSegments: 1,
        curveSegments: 4,
      }),
      x,
      0.64,
      13.95,
    ),
  );

  // ---------- mép bắc: mặt sân thoải xuống vỉa hè trước N1, thềm đá xám viền trắng (video flycam) ----------
  {
    const Z = [-36.5, -38.2, -41.6, -43.4];
    const Y = [H + 0.018, H - 0.28, 0.46, 0.15];
    const yAt = (z: number) => {
      for (let i = 1; i < Z.length; i++)
        if (z >= Z[i]) return Y[i - 1] + ((Y[i] - Y[i - 1]) * (z - Z[i - 1])) / (Z[i] - Z[i - 1]);
      return Y[Z.length - 1];
    };
    const half = (z: number) => 16.7 - 0.5 * ((z - Z[0]) / (Z[3] - Z[0]));
    for (let i = 1; i < Z.length; i++) {
      const [a, b] = [Z[i - 1], Z[i]];
      up3(
        sand,
        pt(-half(a), Y[i - 1], a),
        pt(half(a), Y[i - 1], a),
        pt(half(b), Y[i], b),
        pt(-half(b), Y[i], b),
        [0, 1, 0],
        g(1),
      );
      for (const sd of [-1, 1])
        up3(
          stone,
          pt(sd * half(a), 0, a),
          pt(sd * half(b), 0, b),
          pt(sd * half(b), Y[i], b),
          pt(sd * half(a), Y[i - 1], a),
          F.dir(sd, 0, 0),
          g(0.86),
        );
    }
    // Thềm xám hình thang ở giữa.
    const w = (z: number) => 8.6 + Math.min(1.9, Math.max(0, (-39.4 - z) * 1.2));
    const zs = [-39.4, -40.98, -41.6, -43.4];
    for (let i = 1; i < zs.length; i++) {
      const [a, b] = [zs[i - 1], zs[i]];
      up3(
        setts,
        pt(-w(a), yAt(a) + 0.02, a),
        pt(w(a), yAt(a) + 0.02, a),
        pt(w(b), yAt(b) + 0.02, b),
        pt(-w(b), yAt(b) + 0.02, b),
        [0, 1, 0],
        g(1),
      );
      for (const sd of [-1, 1])
        up3(
          stone,
          pt(sd * w(a), yAt(a) + 0.05, a),
          pt(sd * (w(a) + 0.2), yAt(a) + 0.05, a),
          pt(sd * (w(b) + 0.2), yAt(b) + 0.05, b),
          pt(sd * w(b), yAt(b) + 0.05, b),
          [0, 1, 0],
          g(1.05),
        );
    }
    up3(
      stone,
      pt(-8.8, yAt(-39.2) + 0.05, -39.2),
      pt(8.8, yAt(-39.2) + 0.05, -39.2),
      pt(8.8, yAt(-39.42) + 0.05, -39.42),
      pt(-8.8, yAt(-39.42) + 0.05, -39.42),
      [0, 1, 0],
      g(1.05),
    );
  }

  // ---------- mái căng cạnh N1: vải be xen vải xám than trên cột thép (video flycam) ----------
  for (const [i, tri] of SAILS.entries()) {
    const p = tri.map(([px, py, h]) => {
      const [x, z] = [(px - AX) * PX, (py - AY) * PX];
      return pt(x, h, z);
    });
    const [a, b, c] = p;
    const n = 7;
    const mid = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3) as V3;
    // Mép vải võng vào trong, giữa vải trùng xuống.
    const at = (u: number, v: number): V3 => {
      const w = 1 - u - v;
      const edge = 4 * Math.max(u * v * (1 - w), v * w * (1 - u), w * u * (1 - v));
      const pull = 0.2 * edge * (1 - 27 * u * v * w);
      return [0, 1, 2].map((k) => {
        const q = a[k] * w + b[k] * u + c[k] * v;
        return q + (mid[k] - q) * pull - (k === 1 ? 6 * u * v * w : 0);
      }) as V3;
    };
    const tone: Rgb = i % 3 === 2 ? [0.16, 0.16, 0.18] : [0.78, 0.58, 0.36];
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n - y; x++) {
        const q = [
          at(x / n, y / n),
          at((x + 1) / n, y / n),
          at(x / n, (y + 1) / n),
          at((x + 1) / n, (y + 1) / n),
        ];
        up3(cloth, q[0], q[1], x + y < n - 1 ? q[3] : q[1], q[2], [0, 1, 0], tone);
      }
    for (const v of p) pole.rod([v[0], 0.1, v[2]], [v[0], v[1] + 0.12, v[2]], 0.055, 6);
  }

  // ---------- cây kim loại trang trí ở hai đầu đường trước N1 (video flycam) ----------
  for (const [px, py, h, R, red] of [
    [399, 120, 8.6, 4.6, 0],
    [392, 125, 6.8, 3.4, 1],
    [541.6, 188, 8.2, 4.2, 0],
    [545, 179, 6.6, 3.2, 1],
  ]) {
    const [x, z] = [(px - AX) * PX, (py - AY) * PX];
    const c: Rgb = red ? [0.62, 0.1, 0.05] : [0.9, 0.9, 0.88];
    const at = (r: number, a: number, y: number): V3 => {
      const p = pt(x, y, z);
      return [p[0] + Math.cos(a) * r, y, p[2] + Math.sin(a) * r];
    };
    // Thân bện từ sáu ống xoắn, trên tỏa nan như lọng.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28319;
      metal.rod(at(0.5, a, 0.1), at(0.2, a + 0.7, h * 0.42), 0.05, 5, c);
      metal.rod(at(0.2, a + 0.7, h * 0.42), at(0.34, a + 1.3, h * 0.72), 0.045, 5, c);
    }
    const K = 18;
    for (let i = 0; i < K; i++) {
      const a = (i / K) * 6.28319;
      const mid = at(R * 0.45, a, h * 0.86);
      metal.rod(at(0.32, a, h * 0.72), mid, 0.045, 5, c);
      metal.rod(mid, at(R, a - 0.09, h), 0.032, 4, c, 0.018);
      metal.rod(mid, at(R, a + 0.09, h), 0.032, 4, c, 0.018);
    }
  }

  // ---------- hoa cúc lục giác trên đường lát phía nam ----------
  const hex = (mb: Mb, x: number, z: number, r: number, c: Rgb) => {
    const v = Array.from({ length: 6 }, (_, i) =>
      pt(
        x + Math.cos(-(i / 6) * 6.2832 + 0.5) * r,
        LV.road + 0.032,
        z + Math.sin(-(i / 6) * 6.2832 + 0.5) * r,
      ),
    );
    for (const [a, b, d, e] of [
      [0, 1, 2, 3],
      [0, 3, 4, 5],
    ])
      mb.quad(v[a], v[b], v[d], v[e], {
        n: [0, 1, 0],
        c,
        uv: [a, b, d, e].map((k) => [v[k][0], v[k][2]]),
      });
  };
  for (const [i, [px, py]] of DAISIES.entries()) {
    const x = (px - AX) * PX;
    const z = (py - AY) * PX;
    hex(yellow, x, z, 0.47, [1, 1, 1]);
    // Vài bông chỉ có nhị vàng, cánh chưa lát như ngoài thật.
    if (i >= DAISIES.length - 4) continue;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 1.02;
      hex(
        grey,
        x + Math.cos(a) * 0.9,
        z + Math.sin(a) * 0.9,
        0.48,
        g(0.88 + 0.14 * hash(i, k, 76)),
      );
    }
  }
  return {
    stone,
    granite,
    steel,
    pole,
    lens,
    concrete,
    trunk,
    foam,
    soil,
    lawn,
    yellow,
    grey,
    setts,
    sand,
    cloth,
    metal,
    balls,
    letters,
    rust,
    green,
    leaf,
    bloom,
    gold,
  };
}

/** Ba đảo cây trong hồ (mét trong khung quảng trường: x, z, bán kính), đo trên ảnh flycam thẳng đứng. */
export const ISLETS: readonly [number, number, number][] = [
  [-8.6, 5.3, 1.25],
  [9.5, 4.9, 1.3],
  [5.3, 8.7, 1.05],
];
/** Mái căng tam giác trên lối lát phía tây N1: ba đỉnh (điểm ảnh flycam) kèm cao độ (m). */
const SAILS: readonly [number, number, number][][] = [
  [
    [417, 107, 3.4],
    [431, 104, 4.4],
    [419, 116, 4.2],
  ],
  [
    [432, 105, 3.6],
    [432, 113, 4.3],
    [420, 117, 3.3],
  ],
  [
    [409, 114, 4.4],
    [417, 113, 3.4],
    [416, 122, 4.4],
  ],
  [
    [406, 118, 3.4],
    [417, 123, 3.5],
    [406.5, 127, 4.5],
  ],
  [
    [417, 124, 4.3],
    [413, 131, 3.4],
    [406, 128, 3.5],
  ],
  [
    [407, 129, 4.4],
    [414, 131.5, 4.3],
    [408, 138, 3.4],
  ],
  [
    [415, 131, 3.5],
    [416, 138, 4.4],
    [408, 139, 4.4],
  ],
  [
    [409, 140, 3.4],
    [418, 141, 3.4],
    [409.5, 146.5, 4.4],
  ],
];
/** Tâm các bông cúc trên đường lát (điểm ảnh flycam). */
const DAISIES: V2[] = [
  [403, 296.4],
  [414.5, 295],
  [424.5, 297],
  [434, 299.5],
  [441.5, 296],
  [451, 297.4],
  [460, 295.2],
  [469.5, 295],
  [474.5, 303.5],
  [481, 298.4],
  [486.3, 295.2],
  [496.5, 309],
  [504.5, 295.2],
  [506, 311],
  [512.6, 297.2],
  [513, 316],
  [505.2, 325],
  [505.2, 331.4],
  [510.6, 328.2],
  [509, 340],
  [505, 346.6],
  [513, 347.5],
  [490, 301.5],
  [497.5, 318.5],
  [511, 304],
  [445, 303],
];
