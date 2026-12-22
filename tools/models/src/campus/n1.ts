// Tòa N1 (nhà hiệu bộ) dựng lại theo ảnh thật 2020, 2022 và ảnh xe buýt trước sảnh:
// mặt tiền bậc thang, phần thấp là kính ngọc lùi sau hàng trụ trắng, phần cao là kính xanh dương nhô ra; lõi
// giữa ba khoang có khung trắng vượt mái mang chữ UEH vàng dọc; lam cam ở ba tầng trên; ô ban công lùi;
// mái đón ốp nhôm bo tròn có dải kính giữa; hai mặt bên băng trắng xen băng cửa sổ, góc bọc kính xanh.
import { CircleGeometry } from "three";
import type { Part, PbrMaterial } from "../gltf.ts";
import { Frame, fbm, hash, Mb, type Rgb, type V3, WHITE } from "./kit.ts";
import { PX, planToScene, type V2 } from "./plan.ts";

/** Mặt sàn sảnh, chiều cao tầng, số tầng, đỉnh kính (m). */
export const N1 = { y0: 2.4, F: 4.0, floors: 9, top: 39, core: 40.7, half: 22.35, depth: 27.65 };
const yF = (k: number) => N1.y0 + k * N1.F;

export const mat = (
  name: string,
  color: string,
  roughness: number,
  metalness = 0,
): PbrMaterial => ({
  name,
  color,
  roughness,
  metalness,
});
export const lin = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [16, 8, 0].map((s) => {
    const v = ((n >> s) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
};
export const mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

/** Kính nhà: màu ở đỉnh, vật liệu trắng, phản chiếu trời của cảnh. */
export const GLASS: PbrMaterial = mat("c-glass-pane", "#ffffff", 0.08, 0.3);
export const WHITE_PAINT: PbrMaterial = mat("c-white-paint", "#f4f2ed", 0.62);
export const ALU: PbrMaterial = mat("c-alu", "#d3d7d9", 0.42, 0.25);
export const DARK: PbrMaterial = mat("c-dark-frame", "#2a3036", 0.55, 0.2);
const FIN = mat("c-fin", "#ffffff", 0.45, 0.15);
/** Lam đồng vàng trên ba tầng cao (video flycam). */
const ORANGE: Rgb = lin("#c9963f");
const YELLOW: Rgb = lin("#e9b84c");
const GOLD: PbrMaterial = {
  ...mat("c-ueh-sign", "#f2a81f", 0.35, 0.15),
  emissive: "#ff9d12",
  emissiveStrength: 0.35,
};
const WARM: PbrMaterial = {
  ...mat("c-lobby-glow", "#ffe2b8", 0.4),
  emissive: "#ffd49a",
  emissiveStrength: 1.4,
};
const LENS: PbrMaterial = {
  ...mat("c-lamp-lens", "#fff6e2", 0.3),
  emissive: "#ffe9c2",
  emissiveStrength: 1.4,
};
const WOOD = mat("c-slat", "#8f5f3a", 0.6);
export const ROOF_TILE = mat("c-roof-terracotta", "#c8693f", 0.85);
export const PLANT = mat("c-roof-plant", "#cfd2d2", 0.55, 0.3);
export const PANEL_DARK = mat("c-solar-frame", "#1f2c46", 0.22, 0.5);

export const BLUE: Rgb = lin("#5a9ae6");
export const BLUE2: Rgb = lin("#8cc0f2");
export const TEAL: Rgb = lin("#79b9c9");
export const TEAL2: Rgb = lin("#a9d8de");
export const CLOUD: Rgb = lin("#e6f1f8");

/**
 * Lưới ô kính: mỗi ô một tấm phẳng nghiêng lệch chừng nửa độ (phản chiếu gãy theo ô như kính thật), sắc lệch
 * theo ô và theo vệt mây lớn; khe giữa các ô lộ nền sẫm phía sau.
 */
export function panes(
  mb: Mb,
  f: Frame,
  xs: number[],
  ys: number[],
  z: number,
  o: {
    a: Rgb;
    b: Rgb;
    seed: number;
    gap?: number;
    cloud?: number;
    /** Hàng nào sáng hơn (dải sàn): chỉ số hàng theo `ys`. */
    light?: (row: number) => boolean;
    skip?: (x: number, y: number) => boolean;
  },
): void {
  const g = (o.gap ?? 0.045) / 2;
  for (let j = 0; j + 1 < ys.length; j++)
    for (let i = 0; i + 1 < xs.length; i++) {
      const [x0, x1, y0, y1] = [xs[i] + g, xs[i + 1] - g, ys[j] + g, ys[j + 1] - g];
      if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue;
      if (o.skip?.((x0 + x1) / 2, (y0 + y1) / 2)) continue;
      const r1 = hash(i, j, o.seed);
      const r2 = hash(i, j, o.seed + 5);
      const r3 = hash(i, j, o.seed + 9);
      const n = f.dir((r1 - 0.5) * 0.035, (r2 - 0.5) * 0.03, 1);
      const col = (x: number, y: number): Rgb => {
        const cl = Math.max(0, fbm(x * 0.13 + o.seed, y * 0.17, 3, 4) - 0.5) * 2.6;
        let c = mix(o.a, o.b, 0.15 + 0.55 * r3 + 0.3 * (y / 40));
        c = mix(c, CLOUD, Math.min(0.75, cl * (o.cloud ?? 0.7)));
        if (o.light?.(j)) c = mix(c, CLOUD, 0.42);
        return mul(c, 0.82 + 0.18 * r2);
      };
      mb.quad(f.pt(x0, y0, z), f.pt(x1, y0, z), f.pt(x1, y1, z), f.pt(x0, y1, z), {
        n,
        c: [col(x0, y0), col(x1, y0), col(x1, y1), col(x0, y1)],
      });
    }
}

/** Một ô kính phẳng, UV 0–1. */
const panePlate = (
  mb: Mb,
  f: Frame,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z: number,
  c: Rgb,
) => mb.quad(f.pt(x0, y0, z), f.pt(x1, y0, z), f.pt(x1, y1, z), f.pt(x0, y1, z), { c });

/** Chia đoạn [a, b] thành các bước gần `w`. */
export const steps = (a: number, b: number, w: number): number[] => {
  const n = Math.max(1, Math.round((b - a) / w));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
};

/** Khung cảnh của một cạnh mặt bằng: gốc giữa cạnh, pháp tuyến theo hướng mặt bằng `n`. */
export function planFrame(p: V2, n: V2, y = 0): Frame {
  const [x, z] = planToScene(p);
  const [x1, z1] = planToScene([p[0] + n[0], p[1] + n[1]]);
  return new Frame([x, y, z], [x1 - x, z1 - z]);
}

export const CANOPY = { half: 5.0, depth: 7.4, y0: N1.y0 + 5.0, y1: N1.y0 + 5.55 };

export function n1Building(): { parts: Part[]; thin: Set<string> } {
  const white = new Mb();
  const glass = new Mb();
  const back = new Mb(); // nền sẫm sau khe kính, trần ô ban công
  const alu = new Mb();
  const fin = new Mb();
  const gold = new Mb();
  const warm = new Mb();
  const lens = new Mb();
  const wood = new Mb();
  const roof = new Mb();
  const plant = new Mb();
  const panel = new Mb();
  const dark = new Mb();
  const lobby = new Mb();
  const { y0, F, top, half: W, depth: D } = N1;

  // ---------- mặt tiền ----------
  const f = planFrame([469.5, 125], [0, 1]);
  const PIERS = [1.45, 4.1, 7.2, 10.1, 13.0, 15.9, 18.8];
  // Khoang giữa hai trụ và số tầng phần kính ngọc của khoang.
  const bays: [number, number, number][] = [
    [-1.45, 1.45, 9.9],
    [1.45, 4.1, 9.9],
    [4.1, 7.2, 7],
    [7.2, 10.1, 4],
    [10.1, 13.0, 4],
    [13.0, 15.9, 2],
    [15.9, 18.8, 2],
    [18.8, 21.8, 2],
  ];
  const all = bays.flatMap(([a, b, t], i) =>
    i
      ? [
          [a, b, t],
          [-b, -a, t],
        ]
      : [[a, b, t]],
  );
  const PW = 0.52; // bề rộng trụ
  const zLow = -0.62; // mặt kính ngọc
  const capY = (t: number) => (t > 9 ? N1.core - 0.75 : yF(t) - 0.12);
  // Hàng ngang của kính: dải sàn sáng, ô thấp, ô cao.
  const rowsOf = (from: number, to: number) => {
    const ys: number[] = [];
    for (let k = from; k <= to; k++) ys.push(yF(k), yF(k) + 0.5, yF(k) + 1.55);
    return ys;
  };
  for (const [a, b, t] of all) {
    const x0 = a + PW / 2;
    const x1 = b - PW / 2;
    const cap = capY(t);
    const isDoor = a >= -4.11 && b <= 4.11;
    const yStart = isDoor ? CANOPY.y0 - 0.1 : y0 + 0.35;
    const ys = [yStart, ...rowsOf(0, 9).filter((y) => y > yStart + 0.25 && y < cap - 0.2), cap];
    back.face(f, x0, x1, yStart, cap, zLow - 0.04, { step: 4 });
    const lightRow = (j: number) => {
      const y = (ys[j] + ys[j + 1]) / 2 - y0;
      return ((y % F) + F) % F < 0.5;
    };
    const xc = (x0 + x1) / 2;
    panes(glass, f, [x0, xc, x1], ys, zLow, {
      a: TEAL,
      b: TEAL2,
      seed: 11,
      cloud: 0.55,
      light: lightRow,
    });
    // Cặp nan nhôm đứng ở giữa khoang và nẹp mảnh hai mép.
    for (const dx of [-0.11, 0.11])
      alu.box(f, xc + dx - 0.035, xc + dx + 0.035, yStart, cap, zLow, zLow + 0.2, {
        b: 0.01,
        skip: "kd",
      });
    // Nan vàng một tầng ở sát trệt.
    if (!isDoor)
      fin.box(f, xc + 0.24, xc + 0.36, y0 + 0.4, yF(1) + 0.4, zLow + 0.02, zLow + 0.3, {
        c: YELLOW,
        b: 0.012,
      });
    // Cửa mở hắt nhỏ, khung sẫm.
    for (let k = 1; k < t - 0.5; k++)
      if (hash(Math.round(a * 10), k, 7) < 0.4) {
        const y = yF(k) + 1.6;
        const x = xc + (hash(k, Math.round(a * 10), 3) < 0.5 ? -0.75 : 0.35);
        dark.box(f, x - 0.02, x + 0.5, y, y + 1.0, zLow, zLow + 0.05, { b: 0.01, skip: "k" });
        panePlate(glass, f, x + 0.03, x + 0.45, y + 0.05, y + 0.95, zLow + 0.07, mul(TEAL, 0.7));
      }
    // Chân tường trắng dưới kính.
    if (!isDoor)
      white.box(f, x0, x1, 0, y0 + 0.35, zLow - 0.1, zLow + 0.16, { b: 0.03, skip: "kdlr" });
    // Má trên của ô kính ngọc: mặt dưới tối của khối xanh nhô ra.
    if (t < 9)
      dark.box(f, x0 - 0.1, x1 + 0.1, cap - 0.02, cap + 0.14, zLow - 0.1, 0.03, {
        b: 0.01,
        skip: "k",
      });
  }
  // Trụ trắng: cao tới khoang cao hơn ở hai bên.
  for (const px of PIERS)
    for (const s of [-1, 1]) {
      const x = px * s;
      const t = Math.max(
        ...all
          .filter(([a, b]) => Math.abs(a - x) < 0.01 || Math.abs(b - x) < 0.01)
          .map((q) => q[2]),
      );
      const core = t > 9;
      const y1 = core ? N1.core : yF(t) + 0.12;
      const zf = core ? 0.55 : 0.12;
      // Hai trụ giữa bắt đầu từ mái đón (lối cửa sảnh thông suốt giữa hai trụ lõi ngoài).
      const from = px < 2 ? CANOPY.y1 - 0.05 : 0;
      for (const [ya, yb] of steps(from, y1, 6)
        .slice(1)
        .map((v, i, q) => [i ? q[i - 1] : from, v]))
        white.box(f, x - PW / 2, x + PW / 2, ya, yb, zLow - 0.1, zf, {
          b: 0.045,
          skip: `k${ya > from ? "d" : ""}${yb < y1 - 0.01 ? "t" : ""}`,
        });
      // Hàng đinh tán mảnh trên trụ (ảnh xe buýt): hai rãnh chấm sẫm chạy dọc.
      for (const dx of [-0.17, 0.17])
        for (let y = from + 3; y < y1 - 0.3; y += 0.8)
          dark.box(f, x + dx - 0.018, x + dx + 0.018, y, y + 0.05, zf, zf + 0.012, {
            b: 0,
            skip: "kdtlr",
          });
    }
  // Trụ góc cao ba tầng.
  for (const s of [-1, 1]) {
    const a = s > 0 ? 21.55 : -W - 0.12;
    const b = s > 0 ? W + 0.12 : -21.55;
    white.box(f, a, b, 0, yF(3), -1.6, 0.14, { b: 0.05, skip: "d" });
  }
  // Khung trên của lõi: ba khoang nối bằng dầm trắng, có chiều sâu.
  white.box(f, -4.1 - PW / 2, 4.1 + PW / 2, N1.core - 0.75, N1.core, -3.2, 0.55, { b: 0.06 });
  for (const s of [-1, 1])
    white.box(f, s * 4.1 - PW / 2, s * 4.1 + PW / 2, top - 0.6, N1.core - 0.7, -3.2, 0.1, {
      b: 0.04,
      skip: "d",
    });
  white.box(f, -3.9, 3.9, top - 0.6, N1.core - 0.7, -3.2, -3.0, { b: 0.02, skip: "d" });

  // ---------- kính xanh dương nhô ra ----------
  // Ô ban công lùi: [x0, x1, y0, y1] phần hở; lan can kính nằm dưới.
  const slot5: [number, number] = [yF(4) + 1.75, yF(5) - 0.35];
  const slot3: [number, number] = [yF(2) + 1.75, yF(3) - 0.35];
  const slots = [-1, 1].flatMap((s) => {
    const m = (a: number, b: number): [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    return [
      [...m(7.46, 12.95), ...slot5],
      [...m(13.26, 17.35), ...slot3],
    ];
  });
  const inSlot = (x: number, y: number) =>
    slots.some(([a, b, c, d]) => x > a && x < b && y > c - 0.05 && y < d + 0.05);
  const upFrom = (x: number) => {
    const ax = Math.abs(x);
    for (const [a, b, t] of bays)
      if (ax >= Math.min(Math.abs(a), Math.max(a, 0)) && ax < b) return t;
    return 3;
  };
  for (const s of [-1, 1]) {
    const cols: [number, number][] = [];
    for (const [a, b] of bays.slice(2)) cols.push([a, (a + b) / 2], [(a + b) / 2, b]);
    cols.push([21.8, W]);
    for (const [ca, cb] of cols) {
      const a = Math.max(ca, 4.1 + PW / 2);
      const [x0, x1] = s > 0 ? [a, cb] : [-cb, -a];
      const k0 = upFrom((ca + cb) / 2);
      const yb = yF(k0);
      // Hàng: dải sàn, ô thấp, ô cao; ở ô ban công cắt đúng mép phần hở.
      const set = new Set<number>([yb, top]);
      for (let k = k0; k <= 9; k++)
        for (const y of [yF(k), yF(k) + 0.5, yF(k) + 1.75, yF(k) + 3.65])
          if (y > yb && y < top - 0.2) set.add(y);
      const ys = [...set].sort((p, q) => p - q);
      const xm = (x0 + x1) / 2;
      panes(glass, f, [x0, x1], ys, 0, {
        a: BLUE,
        b: BLUE2,
        seed: 23 + Math.round(ca * 7) + (s > 0 ? 100 : 0),
        cloud: 0.75,
        light: (j) => {
          const y = ((ys[j] + ys[j + 1]) / 2 - y0) % F;
          return y < 0.5;
        },
        skip: inSlot,
      });
      // Nền sẫm phía sau, chừa ô ban công.
      const cuts = slots.filter(([p, q]) => xm > p && xm < q && true);
      let y = yb;
      for (const c of cuts.filter((c) => c[2] > yb).sort((p, q) => p[2] - q[2])) {
        back.face(f, x0, x1, y, c[2], -0.05, { step: 4 });
        y = c[3];
      }
      back.face(f, x0, x1, y, top, -0.05, { step: 4 });
      // Đố nhôm đứng ở mép trong mỗi cột.
      const xe = s > 0 ? x0 : x1;
      if (ca > 4.2)
        for (const dx of [-0.075, 0.075])
          alu.box(f, xe + dx - 0.03, xe + dx + 0.03, yb, top + 0.02, 0, 0.17, { b: 0, skip: "kd" });
      // Cửa hắt nhỏ.
      for (let k = Math.ceil(k0); k < 9; k++) {
        const yy = yF(k) + 1.85;
        if (hash(Math.round(ca * 10) * s, k, 19) < 0.2 && !inSlot(xm, yy + 0.3)) {
          dark.box(f, xm - 0.3, xm + 0.26, yy, yy + 1.05, 0, 0.05, { b: 0.01, skip: "k" });
          panePlate(glass, f, xm - 0.25, xm + 0.21, yy + 0.05, yy + 1.0, 0.07, mul(BLUE, 0.6));
        }
      }
    }
    // Lam cam: mười hai thanh từ tầng 7 vượt mái.
    for (let i = 0; i < 12; i++) {
      const x = s * (5.35 + i * 1.43);
      fin.box(f, x - 0.06, x + 0.06, yF(7) - 0.15, top + 0.95, 0.12, 0.55, {
        b: 0.015,
        c: ORANGE,
      });
      for (const y of [yF(7) + 0.6, yF(8) + 0.4, top - 0.6])
        dark.box(f, x - 0.04, x + 0.04, y, y + 0.08, 0, 0.14, { b: 0, skip: "k" });
    }
    // Bậc chân khối xanh: tấm nhôm sẫm viền dưới.
    for (const [a, b, t] of bays.slice(2)) {
      const [x0, x1] = s > 0 ? [a - PW / 2, b + PW / 2] : [-b - PW / 2, -a + PW / 2];
      dark.box(f, x0, x1, yF(t) - 0.02, yF(t) + 0.06, -0.6, 0.04, { b: 0.01, skip: "k" });
    }
  }
  // Lòng ô ban công: sàn, trần, tường trong có cửa kính khung sẫm.
  for (const [a, b, c, d] of slots) {
    const z = -2.1;
    white.box(f, a - 0.1, b + 0.1, d, d + 0.35, z, -0.06, { b: 0.01, skip: "tk" });
    white.box(f, a - 0.1, b + 0.1, c - 1.8, c - 1.6, z, -0.06, { b: 0.01, skip: "dk" });
    white.box(f, a - 0.22, a, c - 1.8, d + 0.2, z, -0.06, { b: 0.01, skip: "lkt" });
    white.box(f, b, b + 0.22, c - 1.8, d + 0.2, z, -0.06, { b: 0.01, skip: "rkt" });
    dark.face(f, a, b, c - 1.6, d, z, {});
    panes(glass, f, steps(a, b, 1.05), [c - 1.55, c + 0.2, d - 0.05], z + 0.03, {
      a: mul(TEAL, 0.35),
      b: mul(TEAL, 0.6),
      seed: 91,
      gap: 0.09,
      cloud: 0.2,
    });
    alu.box(f, a, b, c - 0.04, c + 0.04, -0.04, 0.05, { b: 0.01 });
  }
  // Gờ mái nhôm của mặt tiền.
  for (const s of [-1, 1]) {
    const [x0, x1] = s > 0 ? [4.36, W] : [-W, -4.36];
    alu.box(f, x0, x1, top - 0.02, top + 0.1, -0.25, 0.06, { b: 0.02 });
  }

  // ---------- hai mặt bên và mặt sau ----------
  const sides: { f: Frame; half: number; cornerL: boolean; cornerR: boolean; back?: boolean }[] = [
    { f: planFrame([431.5, 101.5], [-1, 0]), half: D / 2, cornerL: false, cornerR: true },
    { f: planFrame([507.5, 101.5], [1, 0]), half: D / 2, cornerL: true, cornerR: false },
    { f: planFrame([469.5, 78], [0, -1]), half: W, cornerL: false, cornerR: false, back: true },
  ];
  for (const sd of sides) {
    const g = sd.f;
    const H = sd.half;
    // Góc bọc kính xanh (kề mặt tiền) từ tầng 3 lên.
    const wrap = 4.2;
    const wx: [number, number] | null = sd.cornerR
      ? [H - wrap, H]
      : sd.cornerL
        ? [-H, -H + wrap]
        : null;
    const midHalf = sd.back ? 5.2 : 3.4;
    const segs: [number, number][] = [];
    const l = -H + (sd.cornerL ? wrap : 0.9);
    const r = H - (sd.cornerR ? wrap : 0.9);
    segs.push([l, -midHalf], [midHalf, r]);
    // Thân trắng: tường sau cùng, băng cửa sổ khoét bằng khung nổi.
    for (const [a, b] of segs) {
      const nf = 9;
      for (let k = 0; k < nf; k++) {
        const base = yF(k);
        const sill = base + 1.05;
        const head = base + 3.35;
        // Băng trắng giữa hai hàng cửa.
        white.face(g, a, b, k ? base - 0.65 : 0, sill, 0, { step: 2.6 });
        white.quad(g.pt(a, sill, 0), g.pt(b, sill, 0), g.pt(b, sill, -0.35), g.pt(a, sill, -0.35), {
          n: [0, 1, 0],
        });
        white.quad(g.pt(a, head, -0.35), g.pt(b, head, -0.35), g.pt(b, head, 0), g.pt(a, head, 0), {
          n: [0, -1, 0],
          c: [0.75, 0.75, 0.76],
        });
        white.box(g, a, b, sill - 0.1, sill, -0.02, 0.1, { b: 0.02, skip: "k" });
        back.face(g, a, b, sill, head, -0.35, {});
        const xs = steps(a, b, 1.45);
        panes(glass, g, xs, [sill, sill + 0.75, head], -0.31, {
          a: mul(BLUE, 0.7),
          b: BLUE2,
          seed: 40 + k + Math.round(a * 3),
          cloud: 0.5,
          gap: 0.07,
        });
        for (const x of xs)
          alu.box(g, x - 0.035, x + 0.035, sill, head, -0.33, -0.12, { b: 0, skip: "ktd" });
      }
      white.face(g, a, b, yF(9) - 0.65, top, 0, { step: 2.6 });
      white.quad(g.pt(a, 0, 0), g.pt(a, top, 0), g.pt(a, top, -0.35), g.pt(a, 0, -0.35), {});
    }
    // Trụ trắng hết chiều cao: mép ngoài và cụm giữa.
    const cols = [-midHalf, 0, midHalf];
    if (!sd.cornerL) cols.push(-H + 0.5);
    if (!sd.cornerR) cols.push(H - 0.5);
    for (const x of cols) {
      const w = Math.abs(Math.abs(x) - (H - 0.5)) < 0.01 ? 0.5 : 0.42;
      const yT = Math.abs(x) <= midHalf ? top + 0.9 : top;
      for (let y = 0; y < yT - 0.01; y += 6.65) {
        const ye = Math.min(yT, y + 6.65);
        white.box(g, x - w, x + w, y, ye, -0.4, 0.38, {
          b: 0.05,
          skip: `k${y > 0 ? "d" : ""}${ye < yT - 0.01 ? "t" : ""}`,
        });
      }
    }
    // Kính ngọc giữa các trụ.
    for (const [a, b] of [
      [-midHalf + 0.42, -0.42],
      [0.42, midHalf - 0.42],
    ]) {
      const ys = [0.4, ...rowsOf(0, 8).filter((y) => y > 0.8), top];
      back.face(g, a, b, 0, top, -0.36, { step: 4 });
      panes(glass, g, steps(a, b, 1.4), ys, -0.3, {
        a: TEAL,
        b: TEAL2,
        seed: 61,
        cloud: 0.5,
        light: (j) => {
          const y = ((ys[j] + ys[j + 1]) / 2 - y0 + F) % F;
          return y < 0.5;
        },
      });
      for (const x of steps(a, b, 1.4).slice(1, -1))
        alu.box(g, x - 0.04, x + 0.04, 0.4, top, -0.3, -0.1, { b: 0, skip: "kd" });
      white.box(g, a, b, top - 0.3, top + 0.4, -0.4, 0.1, { b: 0.03, skip: "k" });
    }
    if (wx) {
      const [a, b] = wx;
      // Chân trắng ba tầng dưới, kính xanh bọc góc phía trên.
      white.face(g, a, b, 0, yF(3), 0, { step: 2.6 });
      const ys: number[] = [yF(3)];
      for (let k = 3; k < 9; k++) ys.push(yF(k) + 0.5, yF(k) + 1.75, yF(k + 1));
      ys.push(top);
      back.face(g, a, b, yF(3), top, -0.05 + 0.02, { step: 4 });
      const xs = steps(a, b, 1.4);
      panes(glass, g, xs, ys, 0.02, {
        a: BLUE,
        b: BLUE2,
        seed: 77,
        cloud: 0.75,
        light: (j) => ((ys[j] + ys[j + 1]) / 2 - y0) % F < 0.5,
      });
      for (const x of xs)
        for (const dx of [-0.07, 0.07])
          alu.box(g, x + dx - 0.03, x + dx + 0.03, yF(3), top, 0.02, 0.17, { b: 0, skip: "kd" });
      dark.box(g, a, b, yF(3) - 0.04, yF(3) + 0.05, -0.1, 0.06, { b: 0.01, skip: "k" });
    }
    // Lam cam hai tầng trên cùng.
    for (let x = -H + 1.4; x < H - 1; x += 1.43) {
      if (Math.abs(x) < midHalf + 0.6) continue;
      fin.box(g, x - 0.085, x + 0.085, yF(7) - 0.15, top + 0.95, 0.12, 0.55, {
        b: 0.015,
        c: ORANGE,
      });
    }
  }

  // ---------- mái ----------
  const rf = planFrame([469.5, 101.5], [0, 1]);
  const [hx, hz] = [W - 0.3, D / 2 - 0.3];
  const ry = top - 1.0;
  roof.quad(rf.pt(-hx, ry, hz), rf.pt(hx, ry, hz), rf.pt(hx, ry, -hz), rf.pt(-hx, ry, -hz), {
    n: [0, 1, 0],
    uv: [
      [0, 0],
      [hx, 0],
      [hx, hz],
      [0, hz],
    ],
  });
  // Tường chắn mái.
  for (const [a, b, c, d] of [
    [-W, W, D / 2 - 0.3, D / 2 - 0.06],
    [-W, W, -D / 2, -D / 2 + 0.3],
    [-W, -W + 0.3, -D / 2 + 0.3, D / 2 - 0.3],
    [W - 0.3, W, -D / 2 + 0.3, D / 2 - 0.3],
  ])
    white.box(rf, a, b, ry - 0.2, top + 0.05, c, d, { b: 0.04, skip: "d" });
  // Nhà thang, bể nước, cục nóng, pin: theo ảnh flycam (điểm mặt bằng → khung mái).
  const mp = (px: number, py: number): V2 => [(px - 469.5) * PX, (py - 101.5) * PX];
  const pent = (x0: number, x1: number, z0: number, z1: number, h: number) => {
    white.box(rf, x0, x1, ry, ry + h, z0, z1, { b: 0.06, skip: "d" });
    white.box(rf, x0 - 0.2, x1 + 0.2, ry + h, ry + h + 0.18, z0 - 0.2, z1 + 0.2, { b: 0.04 });
    dark.box(rf, x0 + 0.8, x0 + 1.9, ry, ry + 2.1, z1, z1 + 0.05, { b: 0.01, skip: "kd" });
  };
  {
    // Nhà kỹ thuật giữa mép bắc, trên có sân mái cam và bể nước nằm.
    const [x0, z0] = mp(457, 79.5);
    const [x1, z1] = mp(482, 98);
    white.box(rf, x0, x1, ry, ry + 3.4, z0, z1, { b: 0.06, skip: "d" });
    roof.box(rf, x0 + 0.3, x1 - 0.3, ry + 3.4, ry + 3.43, z0 + 0.3, z1 - 0.3, { b: 0, skip: "d" });
    for (const [a, b, c, d] of [
      [x0, x1, z0, z0 + 0.25],
      [x0, x1, z1 - 0.25, z1],
      [x0, x0 + 0.25, z0 + 0.25, z1 - 0.25],
      [x1 - 0.25, x1, z0 + 0.25, z1 - 0.25],
    ])
      white.box(rf, a, b, ry + 3.35, ry + 4.1, c, d, { b: 0.04, skip: "d" });
    for (const xk of [x0 + 2, x0 + 4.4])
      dark.box(rf, xk, xk + 1.0, ry, ry + 2.1, z1, z1 + 0.05, { b: 0.01, skip: "kd" });
    pent(x0 + 0.4, x0 + 4.4, z0 + 0.6, z0 + 4.4, 6.0);
    const [tx, tz] = mp(478.5, 88);
    plant.rod(rf.pt(tx, ry + 4.7, tz - 2), rf.pt(tx, ry + 4.7, tz + 2), 0.75, 18);
    for (const s of [-1, 1]) {
      plant.rod(
        rf.pt(tx, ry + 4.7, tz + s * 2),
        rf.pt(tx, ry + 4.7, tz + s * 2.35),
        0.75,
        18,
        [0.9, 0.9, 0.9],
        0.2,
      );
      dark.box(
        rf,
        tx - 0.6,
        tx + 0.6,
        ry + 3.4,
        ry + 4.2,
        tz + s * 1.3 - 0.08,
        tz + s * 1.3 + 0.08,
        { b: 0, skip: "d" },
      );
    }
  }
  const ac = (px: number, py: number, nx: number, nz: number) => {
    const [x, z] = mp(px, py);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) acUnit(plant, dark, rf.shift(x + i * 1.35, ry, z + j * 1.75));
  };
  ac(446, 86, 5, 2);
  ac(495, 113, 5, 2);
  for (const [px, py, qx, qy] of [
    [437, 89, 444.6, 122.5],
    [448.6, 104, 456.4, 121.5],
    [469.5, 104, 477, 121.5],
    [483, 107, 491, 122.5],
    [490, 85, 497.4, 103],
  ]) {
    const [x0, z0] = mp(px, py);
    const [x1, z1] = mp(qx, qy);
    const cols = Math.round((x1 - x0) / 2.1);
    for (let i = 0; i < cols; i++) {
      const w = (x1 - x0) / cols;
      const c = rf.pt(x0 + w * (i + 0.5), ry, (z0 + z1) / 2);
      solarRow(panel, alu, new Frame(c, [rf.r.x, rf.r.z]), z1 - z0, w - 0.06);
    }
  }

  // ---------- sảnh và mái đón ----------
  {
    const C = CANOPY;
    const L = 3.84; // nửa bề rộng cửa giữa hai trụ lõi
    // Khoang sảnh: sàn, trần gỗ, tường trong sáng ấm.
    const zi = -9.0;
    // Tường trong: nan gỗ đứng, mảng đá sáng ở giữa gắn logo, chân tường đá.
    lobby.face(f, -L, L, y0, C.y0, zi, { step: 2, c: [0.2, 0.14, 0.1] });
    for (let x = -L + 0.06; x < L - 0.05; x += 0.16)
      if (Math.abs(x + 0.05) > 1.75)
        lobby.box(f, x, x + 0.1, y0 + 0.12, C.y0, zi, zi + 0.07, {
          b: 0.012,
          skip: "kt",
          c: [0.42, 0.27, 0.16],
        });
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++)
        lobby.box(
          f,
          -1.68 + i * 1.12 + 0.006,
          -0.56 + i * 1.12 - 0.006,
          y0 + 0.1 + j * 1.2 + 0.006,
          y0 + 0.1 + (j + 1) * 1.2 - 0.006,
          zi,
          zi + 0.09,
          {
            b: 0.01,
            skip: "k",
            c: [0.78 - 0.03 * hash(i, j, 2), 0.75, 0.69],
          },
        );
    gold.rod(f.pt(0, y0 + 3.0, zi + 0.09), f.pt(0, y0 + 3.0, zi + 0.13), 0.5, 28);
    gold.add(new CircleGeometry(0.5, 28), WHITE, f.matrix(0, y0 + 3.0, zi + 0.13));
    white.box(f, -0.25, -0.12, y0 + 2.75, y0 + 3.25, zi + 0.13, zi + 0.16, { b: 0.01, skip: "k" });
    white.box(f, 0.12, 0.25, y0 + 2.75, y0 + 3.25, zi + 0.13, zi + 0.16, { b: 0.01, skip: "k" });
    white.box(f, -0.12, 0.12, y0 + 2.75, y0 + 2.88, zi + 0.13, zi + 0.16, { b: 0.01, skip: "k" });
    // Quầy tiếp đón: thân ốp gỗ có ron, mặt đá, hốc chân, dải đèn hắt dưới mặt quầy.
    lobby.box(f, -1.9, 1.9, y0 + 0.01, y0 + 0.1, zi + 1.75, zi + 2.45, {
      b: 0,
      c: [0.08, 0.07, 0.07],
    });
    for (let i = 0; i < 5; i++)
      lobby.box(
        f,
        -1.95 + i * 0.78 + 0.006,
        -1.95 + (i + 1) * 0.78 - 0.006,
        y0 + 0.1,
        y0 + 1.02,
        zi + 1.7,
        zi + 2.5,
        { b: 0.012, skip: "kd", c: [0.5, 0.33, 0.2] },
      );
    lobby.box(f, -2.05, 2.05, y0 + 1.07, y0 + 1.13, zi + 1.6, zi + 2.62, {
      b: 0.015,
      c: [0.8, 0.78, 0.73],
    });
    warm.box(f, -1.9, 1.9, y0 + 1.03, y0 + 1.06, zi + 2.46, zi + 2.5, { b: 0 });
    // Hai cột tròn, ghế băng, chậu cây hai bên lối vào.
    for (const s of [-1, 1]) {
      lobby.rod(
        f.pt(s * 2.95, y0, zi + 3.6),
        f.pt(s * 2.95, C.y0, zi + 3.6),
        0.26,
        20,
        [0.86, 0.84, 0.79],
      );
      alu.rod(f.pt(s * 2.95, y0, zi + 3.6), f.pt(s * 2.95, y0 + 0.14, zi + 3.6), 0.28, 20);
      lobby.box(f, s * 3.35 - 0.24, s * 3.35 + 0.24, y0 + 0.38, y0 + 0.46, zi + 4.4, zi + 6.2, {
        b: 0.02,
        c: [0.36, 0.22, 0.13],
      });
      for (const z of [4.6, 6.0])
        dark.box(f, s * 3.35 - 0.2, s * 3.35 + 0.2, y0, y0 + 0.38, zi + z - 0.04, zi + z + 0.04, {
          b: 0.008,
          skip: "td",
        });
    }
    lobby.quad(
      f.pt(-L, y0 + 0.01, zLow + 0.4),
      f.pt(L, y0 + 0.01, zLow + 0.4),
      f.pt(L, y0 + 0.01, zi),
      f.pt(-L, y0 + 0.01, zi),
      {
        n: [0, 1, 0],
        c: [0.55, 0.53, 0.5],
      },
    );
    lobby.quad(f.pt(-L, C.y0, zi), f.pt(L, C.y0, zi), f.pt(L, C.y0, zLow), f.pt(-L, C.y0, zLow), {
      n: [0, -1, 0],
      c: [0.62, 0.58, 0.52],
    });
    for (const s of [-1, 1])
      lobby.quad(
        ...((s > 0
          ? [f.pt(L, y0, zLow), f.pt(L, y0, zi), f.pt(L, C.y0, zi), f.pt(L, C.y0, zLow)]
          : [f.pt(-L, y0, zi), f.pt(-L, y0, zLow), f.pt(-L, C.y0, zLow), f.pt(-L, C.y0, zi)]) as [
          V3,
          V3,
          V3,
          V3,
        ]),
        { c: [0.8, 0.77, 0.7] },
      );
    for (let i = 0; i < 6; i++)
      for (const z of [-3.2, -5.2, -7.2])
        warm.box(f, -3 + i * 1.2 - 0.3, -3 + i * 1.2 + 0.3, C.y0 - 0.06, C.y0 - 0.02, z, z + 0.15, {
          b: 0,
          skip: "t",
        });
    // Sàn lát tấm lớn: mạch sẫm mỗi 1,2 m.
    for (let x = -3.6; x < L; x += 1.2)
      lobby.face2(f, x - 0.008, x + 0.008, y0 + 0.014, zi, zLow + 0.3, [0.28, 0.27, 0.26]);
    for (let z = zi + 0.8; z < zLow; z += 1.2)
      lobby.face2(f, -L, L, y0 + 0.014, z - 0.008, z + 0.008, [0.28, 0.27, 0.26]);
    // Ray cửa trượt và hai cánh kính đang mở, đứng nép sau vách kính hai bên.
    alu.box(f, -L, L, y0 + 2.62, y0 + 2.84, zLow - 0.22, zLow - 0.02, { b: 0.012 });
    alu.box(f, -L, L, y0 + 0.0, y0 + 0.02, zLow - 0.2, zLow + 0.16, { b: 0.006, skip: "d" });
    for (const s of [-1, 1]) {
      const xe = s * 2.06;
      for (const [a, b] of [
        [xe - 0.045, xe + 0.045],
        [s * 2.3 - 0.03, s * 2.3 + 0.03],
      ])
        alu.box(f, a, b, y0 + 0.03, y0 + 2.62, zLow - 0.16, zLow - 0.1, { b: 0.01, skip: "td" });
      panePlate(
        glass,
        f,
        Math.min(xe, s * 2.3) + 0.03,
        Math.max(xe, s * 2.3) - 0.03,
        y0 + 0.1,
        y0 + 2.6,
        zLow - 0.13,
        mul(TEAL2, 0.8),
      );
      dark.rod(f.pt(xe, y0 + 0.75, zLow - 0.05), f.pt(xe, y0 + 1.55, zLow - 0.05), 0.016, 8);
      for (const h of [0.85, 1.45])
        dark.rod(f.pt(xe, y0 + h, zLow - 0.1), f.pt(xe, y0 + h, zLow - 0.05), 0.01, 6);
    }
    // Dải lam gỗ và gờ trắng trên cửa.
    for (let x = -L + 0.1; x < L; x += 0.2)
      wood.box(f, x, x + 0.08, y0 + 3.75, C.y0, zLow - 1.2, zLow - 1.05, { b: 0.008 });
    white.box(f, -L, L, y0 + 3.05, y0 + 3.75, zLow - 1.25, zLow - 0.9, { b: 0.03 });
    // Vách kính cao hai bên cửa, khung mảnh.
    const gx = [-L, -2.3, 2.3, L];
    for (const [a, b] of [
      [gx[0], gx[1]],
      [gx[2], gx[3]],
    ]) {
      panes(glass, f, [a, b], [y0 + 0.05, y0 + 2.9, C.y0 - 0.05], zLow + 0.1, {
        a: mul(TEAL2, 0.9),
        b: CLOUD,
        seed: 5,
        cloud: 0.8,
      });
      back.face(f, a, b, y0, C.y0, zLow + 0.05, {});
    }
    for (const x of gx)
      alu.box(f, x - 0.04, x + 0.04, y0, C.y0, zLow + 0.02, zLow + 0.16, { b: 0.01 });
    alu.box(f, -L, L, y0 + 2.85, y0 + 2.95, zLow + 0.02, zLow + 0.16, { b: 0.01 });
    // Chữ N1 vàng trên vách kính trái.
    glyphN1(gold, f.shift(-3.55, y0 + 3.15, zLow + 0.17), 0.95);
    // Ốp đá đen chân hai trụ lõi.
    for (const s of [-1, 1])
      dark.box(f, s * 4.1 - 0.34, s * 4.1 + 0.34, y0 - 0.02, y0 + 1.15, -0.5, 0.72, {
        b: 0.03,
        c: [0.55, 0.55, 0.6],
      });

    // Mái đón: viền ốp nhôm bo tròn ba mặt, hai mảng trần đặc trước và sau, giữa là kính trên ba dầm.
    const r = (C.y1 - C.y0) / 2;
    const yc = C.y0 + r;
    const seg = 10;
    const lip = (x: number, z: number, nx: number, nz: number, len: number, ax: "x" | "z") => {
      // Nửa ống bo chạy dọc trục `ax`, chia khớp nối mỗi 1,2 m.
      const n = Math.max(1, Math.round(len / 1.25));
      for (let k = 0; k < n; k++) {
        const s0 = -len / 2 + (len * k) / n + 0.008;
        const s1 = -len / 2 + (len * (k + 1)) / n - 0.008;
        for (let j = 0; j < seg; j++) {
          const p = (t: number, s: number): [V3, V3] => {
            const th = -Math.PI / 2 + (Math.PI * t) / seg;
            const o = Math.cos(th) * r;
            const h = Math.sin(th) * r;
            const px = ax === "x" ? x + s : x + nx * o;
            const pz = ax === "x" ? z + nz * o : z + s;
            return [
              f.pt(px, yc + h, pz),
              f.dir(nx * Math.cos(th), Math.sin(th), nz * Math.cos(th)),
            ];
          };
          const [a, na] = p(j, s0);
          const [b, nb] = p(j, s1);
          const [c, nc] = p(j + 1, s1);
          const [d, nd] = p(j + 1, s0);
          const base = [alu.v(a, na), alu.v(b, nb), alu.v(c, nc), alu.v(d, nd)];
          const flip = ax === "x" ? nz > 0 : nx < 0;
          alu.i.push(
            ...(flip
              ? [base[0], base[1], base[2], base[0], base[2], base[3]]
              : [base[0], base[2], base[1], base[0], base[3], base[2]]),
          );
        }
      }
    };
    lip(0, C.depth - r, 0, 1, C.half * 2, "x");
    lip(C.half - r, C.depth / 2, 1, 0, C.depth - r * 1.2, "z");
    lip(-C.half + r, C.depth / 2, -1, 0, C.depth - r * 1.2, "z");
    const xi = C.half - r;
    const plate = (z0: number, z1: number) => {
      const xs = steps(-xi, xi, 1.6);
      for (let k = 0; k + 1 < xs.length; k++)
        alu.box(f, xs[k] + 0.01, xs[k + 1] - 0.01, C.y0, C.y0 + 0.06, z0, z1, {
          b: 0.012,
          c: [0.86, 0.87, 0.88],
        });
      alu.box(f, -xi, xi, C.y1 - 0.06, C.y1, z0, z1, { b: 0.01 });
    };
    plate(0.5, 1.9);
    plate(5.0, C.depth - r);
    for (const z of [1.9, 5.0]) alu.box(f, -xi, xi, C.y0, C.y1, z - 0.06, z + 0.06, { b: 0.01 });
    for (const x of [-xi, xi])
      alu.box(f, x - 0.06, x + 0.06, C.y0, C.y1, 0.3, C.depth - r, { b: 0.01 });
    for (const z of [2.7, 3.45, 4.2])
      white.box(f, -xi, xi, C.y0 + 0.08, C.y0 + 0.36, z - 0.05, z + 0.05, { b: 0.01 });
    for (const x of [-xi / 3, xi / 3])
      alu.box(f, x - 0.05, x + 0.05, C.y0 + 0.2, C.y1 - 0.02, 1.9, 5.0, { b: 0.01 });
    // Kính trên của khoang giữa: hai mặt.
    const gy = C.y1 - 0.03;
    for (const up of [1, -1]) {
      const p: V3[] = [f.pt(-xi, gy, 5), f.pt(xi, gy, 5), f.pt(xi, gy, 1.9), f.pt(-xi, gy, 1.9)];
      if (up < 0) p.reverse();
      glass.quad(p[0], p[1], p[2], p[3], { c: CLOUD });
    }
    for (const z of [1.2, 5.9])
      for (const x of [-3, 0, 3])
        lens.rod(f.pt(x, C.y0 - 0.005, z), f.pt(x, C.y0 - 0.012, z), 0.1, 10, [1, 1, 1], 0.001);
    // Thanh giằng: từ mái chéo lên trụ lõi.
    for (const s of [-1, 0, 1]) {
      const x = s * 4.1;
      for (const [dx, dz] of [
        [0.4, 5.0],
        [-0.4, 3.0],
      ])
        dark.rod(f.pt(x + (s ? -s : 1) * dx, C.y1, dz), f.pt(x, C.y1 + 2.0, 0.5), 0.035, 6);
    }
  }

  // ---------- chữ UEH vàng dọc ----------
  {
    const lw = 1.85;
    const lh = 2.35;
    const T = 0.36;
    const cy = [yF(8) + 0.2 - lh / 2, yF(8) + 0.2 - lh / 2 - 3.05, yF(8) + 0.2 - lh / 2 - 6.1];
    const z0 = zLow + 0.45;
    const z1 = zLow + 0.95;
    const bar = (x: number, y: number, w: number, h: number) =>
      gold.box(f, x - w / 2, x + w / 2, y - h / 2, y + h / 2, z0, z1, { b: 0.025 });
    const U = (y: number) => {
      bar(-lw / 2 + T / 2, y, T, lh);
      bar(lw / 2 - T / 2, y, T, lh);
      bar(0, y - lh / 2 + T / 2, lw - T * 2, T);
    };
    U(cy[0]);
    bar(-lw / 2 + T / 2, cy[1], T, lh);
    for (const [dy, w] of [
      [lh / 2 - T / 2, lw - T],
      [0, lw - T - 0.15],
      [-lh / 2 + T / 2, lw - T],
    ])
      bar(-lw / 2 + T + w / 2, cy[1] + dy, w, T);
    bar(-lw / 2 + T / 2, cy[2], T, lh);
    bar(lw / 2 - T / 2, cy[2], T, lh);
    bar(0, cy[2], lw - T * 2, T);
    // Ray đỡ chữ.
    for (const y of cy)
      for (const dy of [-0.8, 0.8])
        dark.box(f, -1.1, 1.1, y + dy - 0.04, y + dy + 0.04, zLow + 0.2, z0, { b: 0.008 });
  }

  const P = (name: string, m: Mb, material: PbrMaterial): Part => ({
    name,
    geometry: m.geo(),
    material,
  });
  const parts = [
    P("n1_white", white, WHITE_PAINT),
    P("n1_glass", glass, GLASS),
    P("n1_pane_backing", back, DARK),
    P("n1_mullions", alu, ALU),
    P("n1_fins", fin, FIN),
    P("n1_sign", gold, GOLD),
    P("n1_frames", dark, DARK),
    P("n1_roof_deck", roof, ROOF_TILE),
    P("n1_roof_plant", plant, PLANT),
    P("n1_solar", panel, PANEL_DARK),
    P("n1_door_slats", wood, WOOD),
    P("n1_door_glow", warm, WARM),
    P("n1_canopy_lights", lens, LENS),
    P("n1_lobby", lobby, mat("c-lobby", "#ffffff", 0.7)),
  ];
  return { parts, thin: new Set(["n1_glass", "n1_door_glow", "n1_canopy_lights"]) };
}

/** Cục nóng điều hòa trên bệ: thân trắng, lưới quạt tròn sẫm mặt trước. */
export function acUnit(body: Mb, dark: Mb, f: Frame): void {
  body.box(f, -0.55, 0.55, 0.16, 1.4, -0.38, 0.38, { b: 0.03, c: [0.92, 0.93, 0.94] });
  dark.box(f, -0.5, 0.5, 0, 0.16, -0.3, 0.3, { b: 0, skip: "td" });
  dark.rod(f.pt(0, 0.78, 0.37), f.pt(0, 0.78, 0.4), 0.42, 14, [1, 1, 1], 0.38);
  dark.face(f, -0.3, 0.3, 0.5, 1.06, 0.4, {});
}

/** Một hàng pin: các tấm 1 × 2 m sát nhau, khung nhôm sáng quanh từng tấm, nghiêng 6 độ, chân đỡ. */
export function solarRow(panel: Mb, frame: Mb, f: Frame, len: number, w = 2.0): void {
  const n = Math.max(1, Math.round(len / 1.05));
  const t = Math.sin(0.1) * w;
  for (let i = 0; i < n; i++) {
    const x0 = -len / 2 + (len * i) / n + 0.02;
    const x1 = -len / 2 + (len * (i + 1)) / n - 0.02;
    const k = 0.8 + 0.2 * hash(i, Math.round(f.o.x * 3), 31);
    const lo = 0.28;
    // Khung sáng mỏng dưới tấm, tấm sẫm đặt lọt trong.
    const e = 0.035;
    const at = (x: number, u: number, d: number): V3 =>
      f.pt(x, lo + (1 - u) * t + d, u * w - w / 2);
    frame.quad(at(x0, 1, 0), at(x1, 1, 0), at(x1, 0, 0), at(x0, 0, 0));
    // Hai nửa tấm (đường chia giữa).
    for (const [a, b] of [
      [0.02, 0.495],
      [0.505, 0.98],
    ])
      panel.quad(
        at(x0 + e, b, 0.012),
        at(x1 - e, b, 0.012),
        at(x1 - e, a, 0.012),
        at(x0 + e, a, 0.012),
        {
          c: [k, k, k],
        },
      );
  }
  frame.quad(
    f.pt(-len / 2, lo0, w / 2),
    f.pt(len / 2, lo0, w / 2),
    f.pt(len / 2, 0.28, w / 2),
    f.pt(-len / 2, 0.28, w / 2),
    {
      c: [0.6, 0.6, 0.62],
    },
  );
  for (const x of steps(-len / 2 + 0.3, len / 2 - 0.3, 3.2))
    for (const u of [0.15, 0.85])
      frame.box(
        f,
        x - 0.03,
        x + 0.03,
        0,
        0.28 + (1 - u) * t,
        u * w - w / 2 - 0.03,
        u * w - w / 2 + 0.03,
        {
          b: 0,
          skip: "td",
        },
      );
}
const lo0 = 0.2;

/** Chữ "N1" có chân, cao `h`. */
function glyphN1(mb: Mb, f: Frame, h: number): void {
  const t = h * 0.13;
  const b = (x0: number, x1: number, y0: number, y1: number) =>
    mb.box(f, x0 * h, x1 * h, y0 * h, y1 * h, 0, 0.06, { b: 0.008 });
  b(0.1, 0.17, 0, 1);
  b(0.68, 0.75, 0, 1);
  // Nét chéo đậm.
  const q = (x: number, y: number, z: number) => f.pt(x * h, y * h, z);
  mb.quad(q(0.1, 1, 0.07), q(0.58, 0, 0.07), q(0.75, 0, 0.07), q(0.28, 1, 0.07));
  b(0.02, 0.28, 0.95, 1);
  b(0.02, 0.26, 0, 0.05);
  b(0.58, 0.84, 0.95, 1);
  b(1.06, 1.06 + (t / h) * 1.2, 0, 1);
  b(0.96, 1.32, 0, 0.05);
  b(0.97, 1.08, 0.82, 0.88);
}
