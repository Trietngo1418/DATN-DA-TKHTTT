// Giảng đường N2 dựng lại theo ảnh flycam, ảnh sân trong và ảnh 360: hai khối dài tây và đông, bốn đầu nhà,
// bốn tháp thang có vách kính xanh quay vào khe, hai cầu nối nhiều tầng hở, hành lang hở quanh sân trong với
// lan can đặc trắng, thang máy ốp nhôm; mặt ngoài băng cửa liền có khung đen, tầng trên cùng chia ô cột trắng,
// giữa là vách kính ba tầng; mái đất nung có hàng pin và cục nóng.
import type { Part, PbrMaterial } from "../gltf.ts";
import { cutLines, Frame, Mb, type Rgb } from "./kit.ts";
import {
  ALU,
  acUnit,
  BLUE,
  BLUE2,
  CLOUD,
  DARK,
  GLASS,
  lin,
  mat,
  PANEL_DARK,
  PLANT,
  panes,
  planFrame,
  ROOF_TILE,
  solarRow,
  steps,
  TEAL,
  TEAL2,
  WHITE_PAINT,
} from "./n1.ts";
import { PX, planToScene } from "./plan.ts";

const F = 4.2;
const H = 22; // đỉnh tường chắn mái
const RY = 21.1; // mặt mái
const X = { w0: 280, w1: 299.5, wi: 314.5, ei: 347, e1: 362.5, e0: 382 };
const Y = {
  n: 202,
  nb0: 216,
  nb1: 221,
  nt0: 230.5,
  nt1: 238.5,
  st0: 290.5,
  st1: 299,
  sb0: 307,
  sb1: 312.5,
  s: 328,
};

type Hole = {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Bước chia ô ngang (m). */
  col?: number;
  /** Các đường chia ngang phụ, tính từ đáy ô (m). */
  rows?: number[];
  a?: Rgb;
  b?: Rgb;
  /** Độ lùi kính. */
  d?: number;
  /** Bề rộng khung nhôm đen. */
  w?: number;
  /** Lam chắn nắng sẫm ở đầu ô cao bao nhiêu mét. */
  louver?: number;
  open?: boolean;
};

const DEEP: Rgb = lin("#3a6ea8");
const INK: Rgb = lin("#355f9c");
const INK2: Rgb = lin("#6f9fd4");

type Out = {
  white: Mb;
  glass: Mb;
  dark: Mb;
  back: Mb;
  alu: Mb;
  roof: Mb;
  plant: Mb;
  panel: Mb;
  sign: Mb;
  metal: Mb;
};

/** Tường trắng có ô khoét: mặt tường chia theo mép ô, má ô, nền sẫm, ô kính, khung nhôm đen. */
function wall(
  o: Out,
  f: Frame,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  holes: Hole[],
  seed: number,
): void {
  const xs = cutLines([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1])], x0, x1);
  const ys = cutLines([y0, y1, ...holes.flatMap((h) => [h.y0, h.y1])], y0, y1);
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const cy = (ys[j] + ys[j + 1]) / 2;
      if (holes.some((h) => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1)) continue;
      o.white.face(f, xs[i], xs[i + 1], ys[j], ys[j + 1], 0);
    }
  holes.forEach((h, k) => {
    const d = -(h.d ?? 0.28);
    const w = h.w ?? 0.07;
    const p = f.pt.bind(f);
    // Má ô: bậu cửa hắt sáng, hai bên và trần ô.
    o.white.quad(p(h.x0, h.y0, 0), p(h.x1, h.y0, 0), p(h.x1, h.y0, d), p(h.x0, h.y0, d), {
      n: [0, 1, 0],
    });
    o.white.quad(p(h.x0, h.y1, d), p(h.x1, h.y1, d), p(h.x1, h.y1, 0), p(h.x0, h.y1, 0), {
      n: [0, -1, 0],
    });
    o.white.quad(p(h.x0, h.y0, 0), p(h.x0, h.y0, d), p(h.x0, h.y1, d), p(h.x0, h.y1, 0));
    o.white.quad(p(h.x1, h.y0, d), p(h.x1, h.y0, 0), p(h.x1, h.y1, 0), p(h.x1, h.y1, d));
    if (h.open) return;
    o.back.face(f, h.x0, h.x1, h.y0, h.y1, d);
    const gx = steps(h.x0, h.x1, h.col ?? 1.45);
    const top = h.y1 - (h.louver ?? 0);
    const gy = [h.y0, ...(h.rows ?? []).map((r) => h.y0 + r).filter((r) => r < top - 0.2), top];
    // Từ tầng 3 lên: khung là tấm phẳng sẫm, kính nằm nhô trước nó; độ dày khung ở đó nhỏ hơn một điểm ảnh.
    const flatFrame = h.y0 > 8;
    if (flatFrame) o.dark.face(f, h.x0, h.x1, h.y0, h.y1, d + 0.08);
    panes(o.glass, f, gx, gy, d + (flatFrame ? 0.1 : 0.04), {
      a: h.a ?? DEEP,
      b: h.b ?? BLUE2,
      seed: seed + k * 3,
      gap: 0.06,
      cloud: 0.6,
    });
    const z0 = d;
    const z1 = d + 0.14;
    const bar = (a: number, b: number, c: number, e: number) =>
      o.dark.box(f, a, b, c, e, z0, z1, { b: 0, skip: "klr" });
    if (!flatFrame) {
      bar(h.x0, h.x1, h.y0, h.y0 + w);
      bar(h.x0, h.x1, top - w, top);
      for (const x of gx) {
        const a = Math.max(h.x0, x - w / 2);
        const b = Math.min(h.x1, x + w / 2);
        o.dark.box(f, a, b, h.y0, h.y1, z0, z1, { b: 0, skip: "ktd" });
      }
      for (const r of gy.slice(1, -1)) bar(h.x0, h.x1, r - w * 0.35, r + w * 0.35);
    }
    if (h.louver)
      for (let y = top + 0.05; y < h.y1 - 0.04; y += 0.2)
        o.dark.quad(
          p(h.x0, y, z1 + 0.06),
          p(h.x1, y, z1 + 0.06),
          p(h.x1, y + 0.16, z0 + 0.04),
          p(h.x0, y + 0.16, z0 + 0.04),
          {
            c: [2.2, 2.3, 2.4].map((q) => q * 0.42) as Rgb,
          },
        );
  });
}

export function n2Building(): Part[] {
  const o: Out = {
    white: new Mb(),
    glass: new Mb(),
    dark: new Mb(),
    back: new Mb(),
    alu: new Mb(),
    roof: new Mb(),
    plant: new Mb(),
    panel: new Mb(),
    sign: new Mb(),
    metal: new Mb(),
  };
  /** Khung mặt tường chạy từ (ax, ay) tới (bx, by) trên mặt bằng, mặt quay về `n`; trả nửa chiều dài (m). */
  const edge = (ax: number, ay: number, bx: number, by: number, n: [number, number]) => ({
    f: planFrame([(ax + bx) / 2, (ay + by) / 2], n),
    h: (Math.hypot(bx - ax, by - ay) * PX) / 2,
  });

  // ---------- hai mặt ngoài dài ----------
  for (const side of [-1, 1] as const) {
    const x = side < 0 ? X.w0 : X.e0;
    const { f, h } = edge(x, Y.n, x, Y.s, [side, 0]);
    const holes: Hole[] = [];
    // Vách kính giữa ba tầng, có khung trắng nhô.
    const cw = 4.4;
    holes.push({
      x0: -cw,
      x1: cw,
      y0: F + 0.2,
      y1: F * 4 + 0.1,
      col: 1.25,
      rows: [1.1, 2.7, 4.2, 5.3, 6.9, 8.4, 9.5, 11.1],
      a: DEEP,
      b: BLUE,
      d: 0.2,
    });
    // Tầng trên cùng: các ô cách nhau bằng cột trắng.
    const bays = steps(-h + 4.6, h - 4.6, 6.6);
    for (let i = 0; i + 1 < bays.length; i++)
      holes.push({
        x0: bays[i] + 0.35,
        x1: bays[i + 1] - 0.35,
        y0: F * 4 + 1.0,
        y1: F * 4 + 3.35,
        rows: [0.75],
        louver: 0.5,
        a: INK,
        b: INK2,
        d: 0.35,
      });
    // Ba tầng băng liền hai bên vách kính và tầng trệt.
    for (let k = 0; k < 4; k++)
      for (const s of [-1, 1]) {
        const [a, b] = s < 0 ? [-h + 6.2, -cw - 1.4] : [cw + 1.4, h - 6.2];
        holes.push({
          x0: a,
          x1: b,
          y0: k * F + (k ? 1.0 : 0.7),
          y1: k * F + 3.35,
          rows: [0.75],
          louver: k ? 0.5 : undefined,
          a: INK,
          b: INK2,
          d: 0.35,
        });
      }
    // Cột cửa sổ góc hai đầu.
    for (const s of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const [a, b] = s < 0 ? [-h + 0.5, -h + 2.6] : [h - 2.6, h - 0.5];
        holes.push({
          x0: a,
          x1: b,
          y0: k * F + 0.8,
          y1: k * F + 3.7,
          col: 1.05,
          rows: [0.9],
          a: DEEP,
          b: BLUE,
          d: 0.18,
        });
      }
    // Cửa kính vào sảnh dưới vách kính giữa, mái đón.
    holes.push({
      x0: -3.4,
      x1: 3.4,
      y0: 0.05,
      y1: 3.1,
      col: 1.7,
      rows: [2.35],
      a: INK,
      b: TEAL2,
      d: 0.6,
    });
    wall(o, f, -h, h, 0, H, holes, side < 0 ? 300 : 500);
    o.white.box(f, -5, 5, 3.3, 3.62, -0.2, 2.6, { b: 0.05 });
    // Bậu nhô dưới các băng cửa và gờ trắng quanh vách kính.
    for (const q of holes)
      if (q.x1 - q.x0 > 3 && q.y0 > 0.5 && q.y0 !== F + 0.2)
        o.white.box(f, q.x0 - 0.08, q.x1 + 0.08, q.y0 - 0.12, q.y0, -0.05, 0.14, {
          b: 0.02,
          skip: "k",
        });
    for (const [a, b, c, d] of [
      [-cw - 0.3, -cw, F - 0.1, F * 4 + 0.4],
      [cw, cw + 0.3, F - 0.1, F * 4 + 0.4],
      [-cw, cw, F * 4 + 0.1, F * 4 + 0.4],
      [-cw, cw, F - 0.1, F + 0.2],
    ])
      o.white.box(f, a, b, c, d, -0.1, 0.35, { b: 0.03, skip: "k" });
  }

  // ---------- bốn đầu hồi (bắc, nam) ----------
  for (const [side, x0, x1] of [
    [-1, X.w0, X.wi],
    [1, X.ei, X.e0],
  ] as const)
    for (const ns of [-1, 1] as const) {
      const y = ns < 0 ? Y.n : Y.s;
      const { f, h } = edge(x0, y, x1, y, [0, ns]);
      // Hướng ra ngoài khối (phía mặt dài) trong khung này.
      const out =
        f.r.x * (planToScene([x1, y])[0] - planToScene([x0, y])[0]) +
          f.r.z * (planToScene([x1, y])[1] - planToScene([x0, y])[1]) >
        0
          ? side
          : -side;
      const m = (a: number, b: number): [number, number] => (out > 0 ? [a, b] : [-b, -a]);
      const holes: Hole[] = [];
      for (let k = 0; k < 5; k++) {
        const yb = k * F;
        // Cột cửa góc, hai cột cửa cao ở giữa, cửa hai ô ở phía khe.
        const [a0, a1] = m(h - 2.4, h - 0.4);
        holes.push({
          x0: a0,
          x1: a1,
          y0: yb + 0.8,
          y1: yb + 3.7,
          col: 1.0,
          rows: [0.9],
          a: DEEP,
          b: BLUE,
          d: 0.18,
        });
        for (const [p, q] of [
          [1.2, 2.5],
          [-1.7, -0.4],
        ]) {
          const [b0, b1] = m(p, q);
          holes.push({
            x0: b0,
            x1: b1,
            y0: yb + 0.5,
            y1: yb + 3.6,
            col: 1.3,
            rows: [0.8, 2.3],
            a: DEEP,
            b: BLUE,
            d: 0.2,
          });
        }
        const [c0, c1] = m(-h + 1.6, -h + 3.4);
        holes.push({
          x0: c0,
          x1: c1,
          y0: yb + 1.5,
          y1: yb + 2.7,
          col: 0.9,
          a: INK,
          b: INK2,
          d: 0.16,
          w: 0.1,
        });
      }
      wall(o, f, -h, h, 0, H, holes, 700 + side * 20 + ns * 7);
      if (ns > 0) {
        if (side < 0) {
          // Bảng điện tử ở đầu hồi khối tây.
          const [a, b] = m(3.2, 7.2);
          o.dark.box(f, a, b, H - 5.0, H - 1.6, 0, 0.22, { b: 0.03 });
          o.sign.face(f, a + 0.12, b - 0.12, H - 4.88, H - 1.72, 0.23, { c: lin("#5b5f66") });
        } else {
          // Dòng tên trường dọc đầu hồi khối đông: chữ đỏ rồi chữ ngọc.
          const [a] = m(4.0, 4.9);
          verticalSign(o.sign, f.shift(a, 8.4, 0.02));
        }
      }
    }

  // ---------- mặt quay vào khe của đầu nhà, tháp thang ----------
  for (const side of [-1, 1] as const) {
    const xi = side < 0 ? X.wi : X.ei;
    const n: [number, number] = [-side, 0];
    for (const [ya, yb] of [
      [Y.n, Y.nb0],
      [Y.nb1, Y.nt0],
      [Y.st1, Y.sb0],
      [Y.sb1, Y.s],
    ]) {
      const { f, h } = edge(xi, ya, xi, yb, n);
      const holes: Hole[] = [];
      for (let k = 0; k < 5; k++)
        for (const c of h > 3.4 ? [-h / 2, h / 2] : [0])
          holes.push({
            x0: c - 0.95,
            x1: c + 0.95,
            y0: k * F + 1.3,
            y1: k * F + 2.6,
            col: 0.95,
            a: INK,
            b: INK2,
            d: 0.16,
            w: 0.1,
          });
      wall(o, f, -h, h, 0, H, holes, 900 + side * 9 + Math.round(ya));
    }
    // Mặt khe ở đúng chỗ cầu nối: đầu cầu là lối thông, chỉ có tường trên cùng.
    for (const [ya, yb] of [
      [Y.nb0, Y.nb1],
      [Y.sb0, Y.sb1],
    ]) {
      const { f, h } = edge(xi, ya, xi, yb, n);
      const holes: Hole[] = [];
      for (let k = 0; k < 5; k++)
        holes.push({
          x0: -h + 0.3,
          x1: h - 0.3,
          y0: k * F + 0.02,
          y1: k * F + 2.9,
          col: 1.2,
          rows: [2.2],
          a: INK,
          b: INK2,
          d: 1.2,
        });
      wall(o, f, -h, h, 0, H, holes, 950 + Math.round(ya));
    }
    for (const [ya, yb] of [
      [Y.nt0, Y.nt1],
      [Y.st0, Y.st1],
    ]) {
      const HT = H + 2.9;
      const { f, h } = edge(xi, ya, xi, yb, n);
      // Vách kính xanh bốn ô suốt chiều cao trong khung trắng.
      wall(
        o,
        f,
        -h,
        h,
        0,
        HT,
        [
          {
            x0: -h + 0.45,
            x1: h - 0.45,
            y0: 0.9,
            y1: HT - 1.0,
            col: 0.98,
            rows: steps(0, HT - 1.9, 1.95).slice(1, -1),
            a: DEEP,
            b: BLUE,
            d: 0.14,
            w: 0.05,
          },
        ],
        1000 + side * 11 + Math.round(ya),
      );
      const inner = ya === Y.nt0 ? Y.nt1 : Y.st0; // cạnh quay vào sân
      const outer = ya === Y.nt0 ? Y.nt0 : Y.st1;
      const xb = side < 0 ? X.w1 : X.e1;
      const ny = ya === Y.nt0 ? 1 : -1;
      const c = edge(xi, inner, xb, inner, [0, ny]);
      wall(o, c.f, -c.h, c.h, 0, HT, [], 0);
      const c2 = edge(xi, outer, xb, outer, [0, -ny]);
      o.white.face(c2.f, -c2.h, c2.h, RY, HT, 0);
      const c3 = edge(xb, ya, xb, yb, [side, 0]);
      o.white.face(c3.f, -c3.h, c3.h, RY, HT, 0);
      // Mái tháp: đất nung, gờ trắng.
      const rf = planFrame([(xi + xb) / 2, (ya + yb) / 2], [0, 1], HT);
      const rx = c.h;
      const rz = h;
      o.roof.box(rf, -rx + 0.3, rx - 0.3, -0.3, -0.12, -rz + 0.3, rz - 0.3, {
        b: 0,
        skip: "d",
        uv: 2,
      });
      rim(o.white, rf, rx, rz, 0.3, -0.35, 0.02);
      // Bể nước nằm hoặc hàng cục nóng cạnh tháp.
      if (side > 0 && ya === Y.nt0) {
        o.plant.rod(rf.pt(-2, 0.75, 0), rf.pt(2, 0.75, 0), 0.75, 18);
        for (const s of [-1, 1]) {
          o.plant.rod(
            rf.pt(s * 2, 0.75, 0),
            rf.pt(s * 2.35, 0.75, 0),
            0.75,
            18,
            [0.9, 0.9, 0.9],
            0.2,
          );
          o.dark.box(rf, s * 1.3 - 0.08, s * 1.3 + 0.08, -0.1, 0.4, -0.5, 0.5, { b: 0, skip: "d" });
        }
      }
      const af = planFrame([(xi + xb) / 2, ya === Y.nt0 ? Y.nt0 - 3.4 : Y.st1 + 3.4], [0, 1], RY);
      for (let i = 0; i < 5; i++)
        for (const z of [-0.8, 0.8]) acUnit(o.plant, o.dark, af.shift(-3 + i * 1.5, 0, z));
    }

    // ---------- hành lang hở quanh sân ----------
    const xb = side < 0 ? X.w1 : X.e1;
    const { f, h } = edge(xb, Y.nt1, xb, Y.st0, [-side, 0]);
    const D = 2.3;
    // Tường trong có cửa lớp và cửa sổ khung đen.
    for (let k = 0; k < 5; k++) {
      const y = k * F + (k ? 0 : 0.45);
      const holes: Hole[] = [];
      for (const b of steps(-h, h, 7.6).slice(0, -1)) {
        const w = (2 * h) / (steps(-h, h, 7.6).length - 1);
        holes.push(
          {
            x0: b + 0.5,
            x1: b + 1.6,
            y0: y + 0.02,
            y1: y + 2.3,
            col: 0.55,
            rows: [1.7],
            a: INK,
            b: INK2,
            d: 0.12,
            w: 0.09,
          },
          {
            x0: b + 2.2,
            x1: b + w - 0.5,
            y0: y + 0.95,
            y1: y + 2.5,
            col: 0.95,
            a: INK,
            b: INK2,
            d: 0.12,
            w: 0.09,
          },
        );
      }
      wall(o, f.shift(0, 0, -D), -h, h, y, k * F + F, holes, 1100 + k * 5 + side);
      // Sàn, trần, dầm và lan can đặc.
      if (k) {
        o.white.box(f, -h, h, y - 0.35, y, -D, 0, { b: 0.02, skip: "lrkf" });
        o.white.box(f, -h, h, y - 0.5, y + 1.05, -0.16, 0.06, { b: 0.03, skip: "lr" });
        o.white.box(f, -h, h, y + 1.05, y + 1.13, -0.22, 0.12, { b: 0.02, skip: "lr" });
      } else {
        o.white.box(f, -h, h, 0, y, -D, 0, { b: 0.02, skip: "lrkd" });
      }
    }
    o.white.box(f, -h, h, F * 5 - 0.6, H, -D, 0.06, { b: 0.03, skip: "lrk" });
    // Cột lớn chia ba nhịp, và ô ban công nhỏ nhô ra cạnh tháp.
    for (const x of [-h / 3.2, h / 3.2])
      o.white.box(f, x - 0.35, x + 0.35, 0, F * 5, -0.7, 0.2, { b: 0.04, skip: "d" });
    for (const s of [-1, 1])
      for (let k = 1; k < 5; k++) {
        const [a, b] = s < 0 ? [-h, -h + 2.6] : [h - 2.6, h];
        o.white.box(f, a, b, k * F - 0.4, k * F + 1.05, 0.02, 1.15, { b: 0.03 });
      }
    // Thang máy ốp nhôm (khối đông), cao vượt mái.
    if (side > 0) {
      const lx = -h / 3.2 + 2.4;
      const hh = H + 1.2;
      for (let y = 0.3; y < hh - 0.1; y += 1.15)
        o.metal.box(f, lx - 1.5, lx + 1.5, y + 0.012, Math.min(hh, y + 1.15) - 0.012, -0.5, 2.0, {
          b: 0.012,
          skip: "k",
        });
      o.white.box(f, lx - 1.6, lx + 1.6, 0, 0.3, -0.5, 2.1, { b: 0.03, skip: "kd" });
      o.dark.box(f, lx - 1.7, lx + 1.7, hh, hh + 0.14, -0.6, 2.15, { b: 0.03 });
    }
    // Bậc đen ở lối vào.
    for (let i = 0; i < 3; i++)
      o.dark.box(f, -1.6, 1.6, 0, 0.45 - i * 0.15, 0.05, 0.45 + i * 0.35, {
        b: 0.015,
        skip: "kd",
        c: [0.8, 0.8, 0.85],
      });
  }

  // ---------- hai cầu nối ----------
  for (const [ya, yb, ns] of [
    [Y.nb0, Y.nb1, -1],
    [Y.sb0, Y.sb1, 1],
  ] as const) {
    const ym = (ya + yb) / 2;
    const f = planFrame([(X.wi + X.ei) / 2, ym], [0, 1]);
    const L = ((X.ei - X.wi) * PX) / 2;
    const T = ((yb - ya) * PX) / 2;
    for (let k = 1; k < 5; k++) {
      const y = k * F;
      o.white.box(f, -L, L, y - 0.4, y, -T, T, { b: 0.02, skip: "lr" });
      for (const s of [-1, 1]) {
        const [a, b] = s < 0 ? [-T, -T + 0.2] : [T - 0.2, T];
        o.white.box(f, -L, L, y - 0.55, y + 1.05, a, b, { b: 0.03, skip: "lr" });
        o.white.box(f, -L, L, y + 1.05, y + 1.13, a - 0.06, b + 0.06, { b: 0.02, skip: "lr" });
      }
    }
    o.white.box(f, -L, L, F * 5 - 0.55, H - 0.5, -T, T, { b: 0.03, skip: "lr" });
    o.roof.box(f, -L, L, H - 0.5, H - 0.42, -T + 0.25, T - 0.25, { b: 0, skip: "lrd", uv: 2 });
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-T, -T + 0.25] : [T - 0.25, T];
      o.white.box(f, -L, L, H - 0.5, H - 0.1, a, b, { b: 0.03, skip: "lrd" });
    }
    for (const x of [-L / 3, L / 3])
      for (const z of [-T + 0.3, T - 0.3])
        o.white.box(f, x - 0.3, x + 0.3, 0, F * 5 - 0.5, z - 0.32, z + 0.32, {
          b: 0.03,
          skip: "dt",
        });
    // Tầng trệt: vách kính hai phía, cửa giữa có mái đón về phía sân và phía ngoài.
    for (const s of [-1, 1]) {
      const g =
        s > 0
          ? f.shift(0, 0, T - 0.6)
          : planFrame([(X.wi + X.ei) / 2, ym], [0, -1]).shift(0, 0, T - 0.6);
      for (const [a, b] of [
        [-L, -L / 3 - 0.3],
        [-L / 3 + 0.3, L / 3 - 0.3],
        [L / 3 + 0.3, L],
      ]) {
        o.back.face(g, a, b, 0.05, 3.6, -0.05);
        panes(o.glass, g, steps(a, b, 1.3), [0.1, 2.4, 3.6], 0, {
          a: TEAL,
          b: CLOUD,
          seed: 1300 + s,
          gap: 0.08,
        });
        for (const x of steps(a, b, 1.3))
          o.dark.box(g, x - 0.04, x + 0.04, 0.05, 3.6, -0.02, 0.1, { b: 0, skip: "ktd" });
        for (const y of [0.06, 2.4, 3.55])
          o.dark.box(g, a, b, y - 0.04, y + 0.04, -0.02, 0.1, { b: 0.01, skip: "k" });
      }
      const depth = s === ns ? 4.6 : 2.6;
      o.white.box(g, -L / 3 - 0.8, L / 3 + 0.8, 3.45, 3.72, -0.1, depth, { b: 0.05 });
      if (s === ns)
        for (const x of [-L / 3, L / 3])
          o.alu.rod(g.pt(x, 0, depth - 0.4), g.pt(x, 3.45, depth - 0.4), 0.11, 10);
    }
  }

  // ---------- mái ----------
  for (const side of [-1, 1] as const) {
    const [a0, a1] = side < 0 ? [X.w0, X.w1] : [X.e1, X.e0];
    const xi = side < 0 ? X.wi : X.ei;
    const long = planFrame([(a0 + a1) / 2, (Y.n + Y.s) / 2], [0, 1], RY);
    const lx = ((a1 - a0) * PX) / 2;
    const lz = ((Y.s - Y.n) * PX) / 2;
    o.roof.box(long, -lx + 0.25, lx - 0.25, -0.2, 0, -lz + 0.25, lz - 0.25, {
      b: 0,
      skip: "dlrfk",
      uv: 2,
    });
    for (const [ya, yb] of [
      [Y.n, Y.nt0],
      [Y.st1, Y.s],
    ]) {
      const xb = side < 0 ? X.w1 : X.e1;
      const e = planFrame([(xi + xb) / 2, (ya + yb) / 2], [0, 1], RY);
      const ex = (Math.abs(xi - xb) * PX) / 2;
      const ez = ((yb - ya) * PX) / 2;
      o.roof.box(e, -ex - 0.3, ex + 0.3, -0.2, -0.004, -ez, ez, { b: 0, skip: "dlrfk", uv: 2 });
      // Tường chắn mái phía khe.
      const s = side < 0 ? 1 : -1;
      const [p, q] = s > 0 ? [ex - 0.28, ex] : [-ex, -ex + 0.28];
      o.white.box(e, p, q, -0.2, H - RY + 0.03, -ez, ez, { b: 0.04, skip: "dfk" });
      const zz = ya === Y.n ? -ez : ez;
      const [c, d] = zz < 0 ? [zz, zz + 0.28] : [zz - 0.28, zz];
      o.white.box(e, -ex - 0.3, ex, -0.2, H - RY + 0.03, c, d, { b: 0.04, skip: "dl" });
      // Mảng pin nhỏ trên đầu nhà.
      const pz = ya === Y.n ? -ez + 3.9 : ez - 3.9;
      for (const sx of [-1, 1]) {
        const c0 = e.pt(sx * 1.15 + (side < 0 ? 0.6 : -0.6), 0, pz);
        solarRow(o.panel, o.alu, new Frame(c0, [long.r.x, long.r.z]), 6.4, 2.15);
      }
    }
    // Tường chắn mái phía ngoài, hai đầu và phía sân.
    const so = side;
    const [oa, ob] = so < 0 ? [-lx, -lx + 0.28] : [lx - 0.28, lx];
    o.white.box(long, oa, ob, -0.2, H - RY + 0.03, -lz, lz, { b: 0.04, skip: "d" });
    for (const s of [-1, 1]) {
      const [c, d] = s < 0 ? [-lz, -lz + 0.28] : [lz - 0.28, lz];
      o.white.box(long, -lx + 0.28, lx - 0.02, -0.2, H - RY + 0.03, c, d, { b: 0.04, skip: "dlr" });
    }
    const [ia, ib] = so < 0 ? [lx - 0.28, lx] : [-lx, -lx + 0.28];
    const zc = ((Y.nt1 + Y.st0) / 2 - (Y.n + Y.s) / 2) * PX;
    const zh = ((Y.st0 - Y.nt1) * PX) / 2;
    o.white.box(long, ia, ib, -0.2, H - RY + 0.03, zc - zh, zc + zh, { b: 0.04, skip: "dfk" });
    // Hai dải pin dài chạy suốt khối, mỗi dải hai hàng tấm.
    for (const cx of [-0.52, 0.38])
      for (const r of [-1, 1]) {
        const c0 = long.pt((so < 0 ? 1 : -1) * cx * lx + r * 1.12, 0, 0);
        for (const part of [-1, 1])
          solarRow(
            o.panel,
            o.alu,
            new Frame(
              [c0[0] + long.n.x * part * lz * 0.49, c0[1], c0[2] + long.n.z * part * lz * 0.49],
              [long.r.x, long.r.z],
            ),
            lz * 0.95,
            2.12,
          );
      }
    // Lối đi bảo trì có lan can ống ở giữa hai dải.
    for (let z = -lz + 1; z < lz - 1; z += 4)
      o.alu.rod(long.pt(so * -0.07 * lx, 0, z), long.pt(so * -0.07 * lx, 0.9, z), 0.025, 5);
    o.alu.rod(
      long.pt(so * -0.07 * lx, 0.9, -lz + 1),
      long.pt(so * -0.07 * lx, 0.9, lz - 1),
      0.025,
      5,
    );
  }

  const P = (name: string, m: Mb, material: PbrMaterial): Part => ({
    name,
    geometry: m.geo(),
    material,
  });
  return [
    P("gd_white", o.white, WHITE_PAINT),
    P("gd_glass", o.glass, GLASS),
    P("gd_pane_backing", o.back, DARK),
    P("gd_frames", o.dark, DARK),
    P("gd_rails", o.alu, ALU),
    P("gd_roof_deck", o.roof, ROOF_TILE),
    P("gd_roof_plant", o.plant, PLANT),
    P("gd_solar", o.panel, PANEL_DARK),
    P("gd_sign", o.sign, mat("c-gd-sign", "#ffffff", 0.5)),
    P("gd_lift_clad", o.metal, mat("c-lift-clad", "#b9bdc0", 0.32, 0.55)),
  ];
}

/** Gờ vuông quanh một mái chữ nhật. */
function rim(m: Mb, f: Frame, hx: number, hz: number, t: number, y0: number, y1: number): void {
  m.box(f, -hx, hx, y0, y1, hz - t, hz, { b: 0.04, skip: "d" });
  m.box(f, -hx, hx, y0, y1, -hz, -hz + t, { b: 0.04, skip: "d" });
  m.box(f, -hx, -hx + t, y0, y1, -hz + t, hz - t, { b: 0.04, skip: "dfk" });
  m.box(f, hx - t, hx, y0, y1, -hz + t, hz - t, { b: 0.04, skip: "dfk" });
}

const FONT: Record<string, string[]> = {
  U: ["101", "101", "101", "101", "111"],
  E: ["111", "100", "110", "100", "111"],
  H: ["101", "101", "111", "101", "101"],
  N: ["101", "111", "111", "111", "101"],
  I: ["111", "010", "010", "010", "111"],
  V: ["101", "101", "101", "101", "010"],
  R: ["110", "101", "110", "101", "101"],
  S: ["111", "100", "111", "001", "111"],
  T: ["111", "010", "010", "010", "010"],
  Y: ["101", "101", "010", "010", "010"],
};
/** Chữ hộp chạy dọc tường (xoay 90 độ, đọc từ dưới lên): "UEH" ngọc rồi "UNIVERSITY" đỏ. */
function verticalSign(m: Mb, f: Frame): void {
  let y = 0;
  const word = (t: string, s: number, c: Rgb) => {
    for (const ch of t) {
      const g = FONT[ch];
      for (let r = 0; r < 5; r++)
        for (let q = 0; q < 3; q++)
          if (g[r][q] === "1")
            m.box(f, r * s - 2.5 * s, (r + 1) * s - 2.5 * s, y + q * s, y + (q + 1) * s, 0, 0.12, {
              b: 0,
              skip: "k",
              c,
            });
      y += s * 3.7;
    }
  };
  word("UEH", 0.3, lin("#0f8b98"));
  y += 0.5;
  word("UNIVERSITY", 0.2, lin("#e0402f"));
}
