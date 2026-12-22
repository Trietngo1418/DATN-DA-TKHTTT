// Tòa mặt tiền Cơ sở B (279 Nguyễn Tri Phương), dựng theo ảnh góc phố `ueh-b-mat-tien-01.jpg` và ảnh 360 trước
// cổng `ueh-b-360-cong.jpg`: tháp mười tầng băng trắng xen kính xanh đặt lùi trên khối đế năm tầng; đế có trụ đôi,
// lam ngang nâu xen thanh đỏ, màn hình LED, lô gia hoa giấy, hai tầng ban công và hàng chữ xanh trên gờ.
//
// Hệ trục: gốc ở mép bó vỉa giữa mặt chính, y = 0 là mặt vỉa hè, +x theo chiều xe chạy trên Nguyễn Tri Phương,
// +z từ lòng đường vào trong trường. Mặt chính ở z = 11 quay về −z, góc phố ở phía +x.
import { type BufferGeometry, CylinderGeometry, Matrix4, Vector3 } from "three";
import { plainWall, type Rect, reveal } from "../campus/detail.ts";
import {
  bakeAo,
  Frame,
  fbm,
  hash,
  Mb,
  noise2,
  Occluder,
  type Rgb,
  refine,
  tint,
  type V3,
} from "../campus/kit.ts";
import { acUnit, lin, mul, steps } from "../campus/n1.ts";
import { bush, bushBlooms, tuft } from "../campus/plants.ts";
import { granite, slabs } from "../campus/tex.ts";
import type { ModelSpec, Part, PbrMaterial, Tex } from "../gltf.ts";
import { disc, type Region, region, triangles, union, type XZ } from "../lib/region.ts";
import { hexRgb, makePng, surfaceTexture } from "../lib/textures.ts";
import { bougainvilleaPot } from "./flora.ts";
import { M, mat, rect } from "./ktx.ts";

/** Cây lớn phiên chính trồng: [x, z, chiều cao] (m), giữa các bồn cỏ sát đường và bồn granite. */
export const COSOB_TREES: [number, number, number][] = [
  [-20.5, 1.3, 9],
  [-14.5, 1.3, 11],
  [-8.6, 1.3, 7],
  [8.2, 1.3, 7],
  [15.2, 1.3, 9],
  [-4.95, 6, 5],
  [-13.1, 6, 5],
  [-21.2, 6, 5],
  [27.6, 12, 8],
  [27.6, 21, 9],
  [27.6, 31, 9],
];
/** Tâm mười ô đỗ [x, z]: xe vuông góc với đường, ô rộng 1 m, sâu 2 m. */
export const COSOB_SLOTS: [number, number][] = Array.from({ length: 10 }, (_, i) => [6.5 + i, 7.4]);

// ---------- cao độ (m) ----------
/** Đáy và mặt sàn tầng 2, đáy và mặt gờ lớn mang hàng chữ, sàn ban công trên, sàn mái đế. */
const Y = { slab: 5, f2: 6, ledge: 13.2, b1: 14, b2: 17.6, roof: 21.2, para: 22.5 };
const F = 3.6;
/** Sàn tầng tháp thứ k (0–9). */
const yk = (k: number) => Y.roof + k * F;
const TOP = yk(10) + 1.4;

// ---------- màu ----------
const W: Rgb = [1, 1, 1];
const OFF: Rgb = [0.86, 0.86, 0.85];
const LIP: Rgb = lin("#bdbcb9");
const GREY: Rgb = lin("#85868a");
const BEIGE: Rgb = lin("#d2c4ae");
const CREAM: Rgb = lin("#eee3cd");
const BLUE_GLASS: Rgb = lin("#6a9abf");
const TEAL_GLASS: Rgb = lin("#5d9aa3");
const DARK_GLASS: Rgb = lin("#2e4150");

// ---------- texture ----------
/** Gạch vỉa hè vân tròn: ô 0,4 m, lưới hạt vuông nhỏ, mỗi ô một vòng tròn lệch tâm có viền rãnh. Phủ 1,6 m. */
function ringPaver(size = 400): Tex {
  const n = 4;
  return makePng("cb-tex-ring-paver", size, size, (px, py) => {
    const u = ((px + 0.5) / size) * n;
    const v = ((py + 0.5) / size) * n;
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fu = u - i;
    const fv = v - j;
    const cx = 0.5 + (hash(i, j, 3) - 0.5) * 0.18;
    const cy = 0.5 + (hash(i, j, 4) - 0.5) * 0.18;
    const r = 0.25 + 0.13 * hash(i, j, 5);
    const d = Math.hypot(fu - cx, fv - cy);
    const g = hash(px, py, 9);
    let k = 1 + 0.1 * (hash(i, j, 7) - 0.5) + 0.12 * (g - 0.5);
    const cell = 7;
    const e = Math.min(
      (fu * cell) % 1,
      1 - ((fu * cell) % 1),
      (fv * cell) % 1,
      1 - ((fv * cell) % 1),
    );
    if (d > r + 0.03 && e < 0.13) k *= 0.86;
    if (Math.abs(d - r) < 0.018) k *= 0.76;
    else if (d < r) k *= 1.03;
    if (r > 0.3 && Math.abs(d - r * 0.55) < 0.014) k *= 0.86;
    if (Math.min(fu, 1 - fu, fv, 1 - fv) < 0.014) k *= 0.66;
    const q = (c: number) => Math.max(0, Math.min(255, Math.round((c * k) / 12) * 12));
    return [q(176), q(177), q(170), 255];
  });
}
/** Thảm lá nhỏ cắt tỉa, lặp liền: phủ kín hàng rào và nền bồn cỏ. */
function leafCarpet(size = 192): Tex {
  const buf = new Uint8Array(size * size * 3).fill(0);
  const cols = ["#3f6a24", "#55852c", "#6f9f38", "#8bb84a", "#a7cf5c"].map(hexRgb);
  for (let i = 0; i < 1100; i++) {
    const [cx, cy] = [hash(i, 1, 5) * size, hash(i, 2, 5) * size];
    const a = hash(i, 3, 5) * TAU;
    const [l, w] = [7 + 5 * hash(i, 4, 5), 3.2 + 1.6 * hash(i, 5, 5)];
    const c = cols[Math.min(4, Math.floor((i / 1100) * 3 + hash(i, 6, 5) * 2.4))];
    for (let y = -13; y <= 13; y++)
      for (let x = -13; x <= 13; x++) {
        const u = (x * Math.cos(a) + y * Math.sin(a)) / l;
        const v = (-x * Math.sin(a) + y * Math.cos(a)) / w;
        if (u * u + v * v > 1) continue;
        const px = (Math.floor(cx + x) + size) % size;
        const py = (Math.floor(cy + y) + size) % size;
        const k = Math.abs(v) < 0.14 ? 0.84 : v > 0 ? 1.06 : 0.94;
        for (let j = 0; j < 3; j++)
          buf[(py * size + px) * 3 + j] = Math.min(255, Math.round((c[j] * k) / 8) * 8);
      }
  }
  return makePng("cb-tex-leaf-carpet", size, size, (x, y) => {
    const i = (y * size + x) * 3;
    return buf[i + 1] ? [buf[i], buf[i + 1], buf[i + 2], 255] : [40, 64, 24, 255];
  });
}
const TAU = Math.PI * 2;
const PAVE = ringPaver();
const GRAN = granite("cb-tex-granite");

// ---------- vật liệu ----------
const MT = {
  wall: mat("cb-wall", "#f7f5ef", 0.7, 0, {
    map: surfaceTexture("cb-tex-wall", "#ffffff", {
      amp: 0.035,
      cells: 6,
      seed: 31,
      fine: 48,
      size: 128,
    }),
  }),
  frame: mat("cb-frame", "#2b2f34", 0.5, 0.25),
  glass: mat("cb-glass", "#ffffff", 0.08, 0.3),
  // Độ nhám lệch một chút: hai vật liệu giống hệt sẽ bị `dedup` gộp làm một, mất nhóm phòng sáng đèn.
  lit: mat("cb-glass-lit", "#ffffff", 0.09, 0.3),
  clear: mat("cb-glass-door", "#8fa9ad", 0.05, 0.1, { opacity: 0.32 }),
  rail: mat("cb-rail", "#5a5651", 0.5, 0.3),
  slat: mat("cb-louvre", "#ffffff", 0.55, 0.1),
  led: mat("cb-led", "#3b3f45", 0.35, 0.1),
  wood: mat("cb-soffit", "#8a4f3a", 0.6),
  stone: mat("cb-stone", "#d8c6ae", 0.4, 0, { map: GRAN }),
  granite: mat("cb-granite", "#d9d0c6", 0.6, 0, { map: GRAN }),
  black: mat("cb-granite-dark", "#4a4a4c", 0.35, 0, { map: GRAN }),
  paint: mat("cb-paint", "#ffffff", 0.5),
  metal: mat("cb-metal", "#c9cdd0", 0.32, 0.7),
  body: mat("cb-body", "#e8e9e8", 0.55),
  letters: mat("cb-letters", "#2f9ce0", 0.38, 0.05),
  ueh: mat("cb-ueh", "#7f9aab", 0.35, 0.35),
  lamp: mat("cb-lamp", "#fff4e0", 0.35),
  flag: mat("cb-flag", "#ffffff", 0.8, 0, { doubleSided: true }),
  solar: mat("cb-solar", "#33465f", 0.25, 0.4),
  roof: mat("cb-roof", "#b9b5ac", 0.92),
  pave: mat("cb-pave", "#ffffff", 0.86, 0, { map: PAVE }),
  red: mat("cb-pave-red", "#e2938a", 0.86, 0, { map: PAVE }),
  yard: mat("cb-yard", "#ffffff", 0.62, 0, {
    map: slabs("cb-tex-yard", {
      color: "#b9aea2",
      cols: 2,
      rows: 2,
      seed: 12,
      joint: 0.008,
      tone: 0.1,
    }),
  }),
  soil: mat("cb-soil", "#5f4d3c", 1),
  blade: mat("cb-blade", "#a9b64e", 0.7, 0, { doubleSided: true }),
  leaf: M.shrubLeaf,
  young: M.leavesYoung,
  hedge: mat("cb-hedge", "#ffffff", 0.9, 0, { map: leafCarpet() }),
  /** Hoa giấy hồng tươi như ảnh 360. */
  bloom: { ...M.blossom, name: "cb-bloom", color: "#ff6fc0" },
} satisfies Record<string, PbrMaterial>;
type Key = keyof typeof MT;

/** Toàn bộ lưới đang dựng, mỗi vật liệu một lưới; `plain` là mảng tường rộng sẽ chia nhỏ rồi gộp vào tường. */
type Set3 = {
  m: Record<Key, Mb>;
  plain: Mb;
  /** Cây cỏ vẽ nhiều bản: tên lưới → vật liệu, lưới, các ma trận đặt. */
  inst: Map<string, { k: Key; g: BufferGeometry; at: Matrix4[] }>;
};
/** Thêm một bản của lưới `id` (dựng một lần). */
function put(s: Set3, k: Key, id: string, make: () => BufferGeometry, m: Matrix4): void {
  const e = s.inst.get(id) ?? { k, g: make(), at: [] };
  e.at.push(m);
  s.inst.set(id, e);
}

/** Hướng nhà: mặt chính nhìn ra −z, mặt hông nhìn ra +x (gốc ở góc phố, trục x cục bộ âm khi đi vào trong). */
const front = (x: number, z: number) => new Frame([x, 0, z], [0, -1]);
const side = (x: number, z: number) => new Frame([x, 0, z], [1, 0]);

// ---------- cửa sổ ----------
let winSeq = 0;
type WinOpt = {
  d?: number;
  col?: number;
  ys?: number[];
  c?: Rgb;
  /** Các cột mở hé (chỉ số cột đầu, số cột). */
  open?: [number, number];
  /** Hàng của ô mở, mặc định hàng dưới. */
  row?: number;
  wall?: Rgb;
  bar?: number;
  rev?: boolean;
};
/** Một phòng: má tường, khung nhôm sẫm, ô kính lệch sắc; cả phòng thuộc nhóm sáng hoặc tối lúc chập tối. */
function win(s: Set3, f: Frame, r: Rect, o: WinOpt = {}): void {
  const [x0, x1, y0, y1] = r;
  const d = o.d ?? 0.22;
  const id = winSeq++;
  const glass = hash(id, 17, 2312) < 0.45 ? s.m.lit : s.m.glass;
  if (o.rev !== false) reveal(s.m.wall, f, r, d + 0.02, o.wall ?? OFF);
  const mb = s.m.frame;
  const xs = steps(x0, x1, o.col ?? 1.05);
  const ys = o.ys ?? [y0, y0 + (y1 - y0) * 0.68, y1];
  const e = 0.07;
  const w = o.bar ?? 0.05;
  const z0 = -d;
  const z1 = -d + 0.08;
  mb.box(f, x0, x1, y0, y0 + e, z0, z1, { b: 0, skip: "klrd" });
  mb.box(f, x0, x1, y1 - e, y1, z0, z1, { b: 0, skip: "klrt" });
  mb.box(f, x0, x0 + e, y0 + e, y1 - e, z0, z1, { b: 0, skip: "ktdl" });
  mb.box(f, x1 - e, x1, y0 + e, y1 - e, z0, z1, { b: 0, skip: "ktdr" });
  for (const x of xs.slice(1, -1))
    mb.box(f, x - w / 2, x + w / 2, y0 + e, y1 - e, z0, z1, { b: 0, skip: "ktd" });
  for (const y of ys.slice(1, -1))
    mb.box(f, x0 + e, x1 - e, y - w / 2, y + w / 2, z0, z1 - 0.012, { b: 0, skip: "klr" });
  const base = o.c ?? BLUE_GLASS;
  const row = o.row ?? 0;
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ys.length; j++) {
      const [a, b, c, g] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      const open = o.open && j === row && i >= o.open[0] && i < o.open[0] + o.open[1];
      const v = 0.72 + 0.5 * hash(id * 7 + i, j, 5);
      const col = (x: number, y: number): Rgb => {
        const cl = Math.max(0, fbm((f.o.x + f.o.z + x) * 0.16, y * 0.2, 4, 3) - 0.46) * 2.2;
        const k = open ? 0.22 : v * (0.85 + 0.2 * (y / 58));
        return [
          Math.min(1, base[0] * k + cl * 0.2),
          Math.min(1, base[1] * k + cl * 0.24),
          Math.min(1, base[2] * k + cl * 0.27),
        ];
      };
      const n = f.dir((hash(id, i, 1) - 0.5) * 0.03, (hash(id, j + i * 3, 2) - 0.5) * 0.024, 1);
      glass.quad(
        f.pt(a, c, z0 + 0.015),
        f.pt(b, c, z0 + 0.015),
        f.pt(b, g, z0 + 0.015),
        f.pt(a, g, z0 + 0.015),
        {
          n,
          c: [col(a, c), col(b, c), col(b, g), col(a, g)],
        },
      );
      if (open)
        sash(
          s,
          f,
          [a + 0.03, b - 0.03, c + 0.03, g - 0.03],
          z1,
          0.42 + 0.25 * hash(id, i, 8),
          glass,
          base,
        );
    }
}

/** Cánh hất mở ra ngoài, bản lề ở mép trên. */
function sash(
  s: Set3,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  z: number,
  a: number,
  glass: Mb,
  c: Rgb,
): void {
  const h = y1 - y0;
  const t = 0.05;
  const e = 0.07;
  const at = (x: number, u: number, d: number): V3 =>
    f.pt(x, y1 - u * h * Math.cos(a) + d * Math.sin(a), z + u * h * Math.sin(a) + d * Math.cos(a));
  const bar = (a0: number, a1: number, u0: number, u1: number) => {
    const mb = s.m.frame;
    mb.quad(at(a0, u1, t), at(a1, u1, t), at(a1, u0, t), at(a0, u0, t));
    mb.quad(at(a1, u1, 0), at(a0, u1, 0), at(a0, u0, 0), at(a1, u0, 0));
    mb.quad(at(a0, u1, 0), at(a1, u1, 0), at(a1, u1, t), at(a0, u1, t));
    mb.quad(at(a0, u1, 0), at(a0, u1, t), at(a0, u0, t), at(a0, u0, 0));
    mb.quad(at(a1, u1, t), at(a1, u1, 0), at(a1, u0, 0), at(a1, u0, t));
  };
  const k = e / h;
  bar(x0, x1, 0, k);
  bar(x0, x1, 1 - k, 1);
  bar(x0, x0 + e, k, 1 - k);
  bar(x1 - e, x1, k, 1 - k);
  const q: V3[] = [
    at(x0 + e, 1 - k, 0.025),
    at(x1 - e, 1 - k, 0.025),
    at(x1 - e, k, 0.025),
    at(x0 + e, k, 0.025),
  ];
  const lc = mul([c[0] + 0.12, c[1] + 0.14, c[2] + 0.14], 1.25).map((v) => Math.min(1, v)) as Rgb;
  glass.quad(q[0], q[1], q[2], q[3], { c: lc });
  glass.quad(q[1], q[0], q[3], q[2], { c: mul(c, 0.7) });
}

// ---------- lan can, gờ ----------
/** Lan can song đứng cao `h`, trụ mỗi chừng 1,6 m. */
function railing(
  s: Set3,
  f: Frame,
  x0: number,
  x1: number,
  y: number,
  z: number,
  h = 1.05,
  pitch = 0.13,
): void {
  const mb = s.m.rail;
  mb.box(f, x0, x1, y + h - 0.06, y + h, z - 0.05, z + 0.05, { b: 0.01, skip: "lr" });
  mb.box(f, x0, x1, y + 0.1, y + 0.15, z - 0.025, z + 0.025, { b: 0, skip: "lr" });
  mb.box(f, x0, x1, y + h - 0.2, y + h - 0.17, z - 0.02, z + 0.02, { b: 0, skip: "lr" });
  for (const x of steps(x0 + 0.03, x1 - 0.03, 1.6))
    mb.box(f, x - 0.03, x + 0.03, y, y + h - 0.06, z - 0.03, z + 0.03, { b: 0, skip: "td" });
  for (const x of steps(x0 + 0.1, x1 - 0.1, pitch))
    mb.box(f, x - 0.018, x + 0.018, y + 0.15, y + h - 0.2, z - 0.012, z + 0.018, {
      b: 0,
      skip: "tdk",
    });
}

type Ring = { x: number; z: number; L: number; D: number; from?: number };
/** Băng ngang ôm góc phố: chạy `L` m dọc mặt chính và `D` m dọc mặt hông, mặt ngoài nhô `out`, dày `th`. */
function ringBand(
  s: Set3,
  g: Ring,
  y0: number,
  y1: number,
  out: number,
  th: number,
  c: Rgb = W,
  b = 0.03,
): void {
  const a = front(g.x, g.z);
  const h = side(g.x, g.z);
  const xs = steps(-out, g.L, 6);
  for (let i = 0; i + 1 < xs.length; i++)
    s.m.wall.box(a, xs[i], xs[i + 1], y0, y1, out - th, out, {
      b,
      c,
      skip: (i ? "l" : "") + (i + 2 < xs.length ? "r" : ""),
    });
  const zs = steps(-g.D, out - th, 6);
  for (let i = 0; i + 1 < zs.length; i++)
    s.m.wall.box(h, zs[i], zs[i + 1], y0, y1, out - th, out, {
      b,
      c,
      skip: i ? "lr" : "r",
    });
}
/** Hàng răng nhỏ dưới gờ. */
function dentils(s: Set3, g: Ring, y: number, out: number, pitch: number, w = 0.11): void {
  for (const [f, a, b] of [
    [front(g.x, g.z), -out + 0.1, g.L - 0.1],
    [side(g.x, g.z), -g.D + 0.1, out - 0.1],
  ] as [Frame, number, number][])
    for (const x of steps(a, b, pitch))
      s.m.wall.box(f, x - w / 2, x + w / 2, y - 0.1, y, out - 0.08, out, { b: 0, skip: "kt" });
}
/** Gờ đủ lớp: băng trắng, chỉ xám lùi, hàng răng. */
function cornice(
  s: Set3,
  g: Ring,
  y0: number,
  y1: number,
  out: number,
  th: number,
  pitch: number,
): void {
  ringBand(s, g, y0, y1, out, th);
  ringBand(s, g, y0 - 0.12, y0, out - 0.08, th - 0.08, OFF, 0);
  ringBand(s, g, y0 - 0.26, y0 - 0.12, out - 0.2, th - 0.2, LIP, 0);
  dentils(s, g, y0 - 0.12, out - 0.1, pitch);
}

// ---------- chữ nổi ----------
type P2 = [number, number];
const box2 = (x: number, y: number, w: number, h: number): P2[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
/** Cung vành khăn elip từ góc a0 tới a1 (độ), bán kính ngoài (rx, ry), nét t. */
const arc = (
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  t: number,
  a0: number,
  a1: number,
): P2[] => {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 15));
  const at = (k: number, i: number): P2 => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + (rx - k * t) * Math.cos(a), cy + (ry - k * t * 0.82) * Math.sin(a)];
  };
  return [
    ...Array.from({ length: n + 1 }, (_, i) => at(0, i)),
    ...Array.from({ length: n + 1 }, (_, i) => at(1, n - i)),
  ];
};
/** Bộ chữ khối cao 1, nét `t`, chân vuông `sl` (0 là không chân). Trả về các mảnh chồng nhau và bề rộng. */
function letter(ch: string, t: number, sl: number): { p: P2[][]; w: number } {
  const st = (x: number): P2[][] =>
    sl
      ? [box2(x, 0, t, 1), box2(x - sl, 0, t + 2 * sl, 0.1), box2(x - sl, 0.9, t + 2 * sl, 0.1)]
      : [box2(x, 0, t, 1)];
  const h = t * 0.82;
  const x0 = sl;
  const E = (): P2[][] => [
    ...st(x0),
    box2(x0, 0, 0.6, h),
    box2(x0, 1 - h, 0.6, h),
    box2(x0, 0.5 - h / 2, 0.5, h),
  ];
  const acute = (cx: number, y: number): P2[] => [
    [cx - 0.09, y],
    [cx + 0.04, y],
    [cx + 0.2, y + 0.19],
    [cx + 0.02, y + 0.19],
  ];
  const hat = (cx: number): P2[][] => [
    [
      [cx - 0.24, 1.05],
      [cx - 0.1, 1.05],
      [cx + 0.07, 1.2],
      [cx - 0.07, 1.2],
    ],
    [
      [cx + 0.1, 1.05],
      [cx + 0.24, 1.05],
      [cx + 0.07, 1.2],
      [cx - 0.07, 1.2],
    ],
  ];
  const dot = (cx: number) => box2(cx - 0.085, -0.24, 0.17, 0.16);
  const O = (): P2[][] => [
    arc(0.43, 0.5, 0.43, 0.52, t, 0, 180),
    arc(0.43, 0.5, 0.43, 0.52, t, 180, 360),
  ];
  const P = (): P2[][] => [
    ...st(x0),
    box2(x0, 1 - h, 0.36, h),
    box2(x0, 0.4, 0.36, h),
    arc(x0 + 0.35, 0.7, 0.3, 0.3, t, -90, 90),
  ];
  const A = (): P2[][] => [
    [
      [0, 0],
      [t * 1.08, 0],
      [0.46 + t * 0.4, 1],
      [0.46 - t * 0.55, 1],
    ],
    [
      [0.88 - t * 1.08, 0],
      [0.88, 0],
      [0.42 + t * 0.55, 1],
      [0.42 - t * 0.4, 1],
    ],
    box2(0.18, 0.2, 0.52, h * 0.9),
    ...(sl ? [box2(-0.05, 0, 0.36, 0.1), box2(0.57, 0, 0.36, 0.1)] : []),
  ];
  switch (ch) {
    case " ":
      return { p: [], w: 0.34 };
    case ".":
      return { p: [box2(0.02, 0, 0.19, 0.19)], w: 0.24 };
    case "I":
      return { p: st(x0), w: t + 2 * sl };
    case "Í":
      return { p: [...st(x0), acute(x0 + t / 2, 1.05)], w: t + 2 * sl };
    case "H":
      return {
        p: [...st(x0), ...st(x0 + 0.52), box2(x0, 0.5 - h / 2, 0.6, h)],
        w: 0.52 + t + 2 * sl,
      };
    case "N":
      return {
        p: [
          ...st(x0),
          ...st(x0 + 0.54),
          [
            [x0, 1],
            [x0 + 0.54, 0],
            [x0 + 0.54 + t, 0],
            [x0 + t, 1],
          ],
        ],
        w: 0.54 + t + 2 * sl,
      };
    case "M":
      return {
        p: [
          ...st(x0),
          ...st(x0 + 0.72),
          [
            [x0, 1],
            [x0 + 0.36, 0.12],
            [x0 + 0.36 + t, 0.12],
            [x0 + t, 1],
          ],
          [
            [x0 + 0.72, 1],
            [x0 + 0.36, 0.12],
            [x0 + 0.36 + t, 0.12],
            [x0 + 0.72 + t, 1],
          ],
        ],
        w: 0.72 + t + 2 * sl,
      };
    case "K":
      return {
        p: [
          ...st(x0),
          [
            [x0 + t * 0.7, 0.36],
            [x0 + t * 0.7, 0.62],
            [x0 + 0.5, 1],
            [x0 + 0.8, 1],
          ],
          [
            [x0 + 0.2, 0.52],
            [x0 + 0.44, 0.68],
            [x0 + 0.86, 0],
            [x0 + 0.55, 0],
          ],
        ],
        w: 0.86 + sl,
      };
    case "T":
      return {
        p: [
          box2(0, 1 - h, 0.76, h),
          ...st(0.38 - t / 2).slice(0, 2),
          ...(sl ? [box2(0, 0.7, 0.1, 0.3), box2(0.66, 0.7, 0.1, 0.3)] : []),
        ],
        w: 0.76,
      };
    case "E":
      return { p: E(), w: 0.6 + sl };
    case "Ế":
      return { p: [...E(), ...hat(0.32), acute(0.44, 1.2)], w: 0.6 + sl };
    case "F":
      return {
        p: [...st(x0), box2(x0, 1 - h, 0.58, h), box2(x0, 0.48 - h / 2, 0.46, h)],
        w: 0.58 + sl,
      };
    case "O":
      return { p: O(), w: 0.86 };
    case "Ọ":
      return { p: [...O(), dot(0.43)], w: 0.86 };
    case "Ồ":
      return {
        p: [
          ...O(),
          ...hat(0.43),
          [
            [0.36, 1.4],
            [0.54, 1.4],
            [0.67, 1.21],
            [0.54, 1.21],
          ],
        ],
        w: 0.86,
      };
    case "C":
      return {
        p: [arc(0.43, 0.5, 0.43, 0.52, t, 42, 180), arc(0.43, 0.5, 0.43, 0.52, t, 180, 318)],
        w: 0.8,
      };
    case "Đ":
      return {
        p: [
          ...st(x0),
          box2(x0, 0, 0.36, h),
          box2(x0, 1 - h, 0.36, h),
          arc(x0 + 0.33, 0.5, 0.45, 0.5, t, -90, 90),
          box2(-0.1, 0.5 - h * 0.35, 0.5, h * 0.7),
        ],
        w: x0 + 0.78,
      };
    case "Ạ":
      return { p: [...A(), dot(0.44)], w: 0.88 };
    case "P":
      return { p: P(), w: x0 + 0.65 };
    case "R":
      return {
        p: [
          ...P(),
          [
            [x0 + 0.28, 0.45],
            [x0 + 0.52, 0.45],
            [x0 + 0.72, 0],
            [x0 + 0.46, 0],
          ],
        ],
        w: x0 + 0.72,
      };
    case "U":
      return {
        p: [
          box2(0, 0.38, t, 0.62),
          box2(0.78 - t, 0.38, t, 0.62),
          arc(0.39, 0.4, 0.39, 0.41, t, 180, 360),
        ],
        w: 0.78,
      };
    case "V":
      return {
        p: A()
          .slice(0, 2)
          .map((q) => q.map(([x, y]) => [x, 1 - y] as P2)),
        w: 0.88,
      };
    case "Y":
      return {
        p: [
          box2(0.42 - t / 2, 0, t, 0.5),
          [
            [0, 1],
            [t * 1.1, 1],
            [0.42 + t / 2, 0.42],
            [0.42 - t / 2, 0.42],
          ],
          [
            [0.84 - t * 1.1, 1],
            [0.84, 1],
            [0.42 + t / 2, 0.42],
            [0.42 - t / 2, 0.42],
          ],
        ],
        w: 0.84,
      };
    case "S":
      return {
        p: [arc(0.35, 0.72, 0.35, 0.3, t, 20, 270), arc(0.35, 0.28, 0.35, 0.3, t, -160, 90)],
        w: 0.7,
      };
    default:
      throw new Error(`Thiếu chữ "${ch}"`);
  }
}
/** Dòng chữ nổi đặt vừa `w` m từ x0, chân chữ ở y, dày `dep`; dáng chữ giữ tỉ lệ, khoảng cách tự co giãn. */
function lettering(
  mb: Mb,
  f: Frame,
  text: string,
  x0: number,
  y: number,
  z: number,
  h: number,
  w: number,
  dep: number,
  t = 0.23,
  sl = 0.055,
): number[] {
  const gl = [...text].map((c) => letter(c, t, sl));
  const sum = gl.reduce((a, g) => a + g.w * h, 0);
  // Chữ dài quá thì ép ngang, luôn chừa khe tối thiểu giữa hai chữ.
  const sq = Math.min(1, (w - 0.13 * h * (gl.length - 1)) / sum);
  const gap = (w - sum * sq) / (gl.length - 1);
  const mids: number[] = [];
  let x = x0;
  for (const g of gl) {
    if (g.p.length) {
      // Gộp các mảnh chồng nhau thành một hình liền rồi đùn, không còn mặt trong.
      const r = union(g.p.map((p) => region([area2(p) > 0 ? p : [...p].reverse()])));
      const at = ([a, b]: XZ, d: number): V3 => f.pt(x + a * h * sq, y + b * h, z + d);
      const n = f.dir(0, 0, 1);
      for (const q of triangles(r)) {
        const cw =
          (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]) < 0;
        const v = (cw ? [q[0], q[2], q[1]] : q).map((k) => mb.v(at(k, dep), n));
        mb.i.push(v[0], v[1], v[2]);
        const u = (cw ? [q[0], q[1], q[2]] : [q[0], q[2], q[1]]).map((k) =>
          mb.v(at(k, 0), f.dir(0, 0, -1), [0, 0], [0.5, 0.5, 0.5]),
        );
        mb.i.push(u[0], u[1], u[2]);
      }
      for (const ring of r.toPolygons() as XZ[][])
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          mb.quad(at(a, 0), at(b, 0), at(b, dep), at(a, dep), { c: [0.62, 0.62, 0.66] });
        }
    }
    mids.push(x + (g.w * h * sq) / 2);
    x += g.w * h * sq + gap;
  }
  return mids;
}
const area2 = (p: P2[]) =>
  p.reduce((a, q, i) => {
    const b = p[(i + 1) % p.length];
    return a + q[0] * b[1] - b[0] * q[1];
  }, 0);

// ---------- khối đế ----------
/** Tâm năm trụ đôi trên mặt chính, tính từ góc phố. */
const COL = [0.8, 12.9, 24.9, 35.2, 45.2];
const PW = 46;
const PD = 39;
const POD: Ring = { x: 22, z: 11, L: PW, D: PD };

/** Lam ngang nâu xen thanh đỏ, ba cột so le, trong khung [x0, x1, y0, y1]. */
function louvres(
  s: Set3,
  f: Frame,
  [x0, x1, y0, y1]: Rect,
  z: number,
  cols: number,
  seed: number,
): void {
  const mb = s.m.slat;
  const xs = steps(x0, x1, (x1 - x0) / cols);
  const n = Math.round((y1 - y0) / 0.24);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < n; j++) {
      const y = y0 + ((j + 0.5) * (y1 - y0)) / n;
      const fromTop = n - 1 - j;
      const red =
        fromTop < 9 ? (fromTop + i * 2 + seed) % 4 === 0 : (j * 3 + i * 5 + seed) % 17 === 0;
      const k = 0.85 + 0.3 * hash(i, j, seed);
      const c: Rgb = red ? lin("#c4442c") : mul(lin("#6a5f5a"), k);
      const o = red ? 0.07 : 0;
      mb.box(f, xs[i] + 0.012, xs[i + 1] - 0.012, y - 0.06, y + 0.06, z - 0.08, z + 0.08 + o, {
        b: 0,
        skip: "k",
        c,
      });
    }
    mb.box(f, xs[i] - 0.03, xs[i] + 0.03, y0, y1, z - 0.2, z - 0.08, {
      b: 0,
      skip: "ktd",
      c: lin("#4a4644"),
    });
  }
}

/** Mảng tường trắng có lỗ cửa: tường phẳng chia nhỏ sau, mỗi lỗ một cửa sổ. */
function wallWin(
  s: Set3,
  f: Frame,
  a: Rect,
  wins: Rect[],
  c: Rgb,
  o: WinOpt = {},
  extra: Rect[] = [],
): void {
  plainWall(s.plain, f, a, [...wins, ...extra], c);
  for (const [i, r] of wins.entries()) {
    const wide = r[1] - r[0] > 2.2;
    const op =
      !o.open && hash(winSeq, i, 91) < 0.18
        ? ([wide ? 1 : 0, wide ? 2 : 1] as [number, number])
        : o.open;
    win(s, f, r, { wall: c, ...o, open: op });
  }
}

function podium(s: Set3): void {
  const f = front(22, 11);
  const h = side(22, 11);
  const { wall, frame, black, wood, lamp } = s.m;
  // Trụ đôi: hai bản trắng kẹp khe xám, chân đá đen.
  for (const [i, x] of COL.entries()) {
    const d = i ? 1.05 : 1.6;
    for (const k of [-1, 1]) {
      const a = x + (k < 0 ? -0.8 : 0.24);
      wall.box(f, a, a + 0.56, 0.95, Y.ledge, -d, 0.12, { b: 0.035, skip: "td" });
      black.box(f, a - 0.02, a + 0.58, 0, 0.95, -d - 0.02, 0.14, { b: 0.02, skip: "d" });
    }
    wall.box(f, x - 0.24, x + 0.24, 0.95, Y.ledge, -d + 0.03, -0.12, {
      b: 0,
      skip: "tdlr",
      c: lin("#b9a69a"),
    });
    black.box(f, x - 0.22, x + 0.22, 0, 0.95, -d + 0.03, -0.08, { b: 0, skip: "dlr" });
  }
  // Mặt hông của trụ góc cũng chia đôi.
  // Dầm tầng 2: hai lớp gờ trắng, chỉ xám, chừa trong lòng trụ.
  const xs = COL;
  for (let i = 0; i < 4; i++) {
    const [a, b] = [xs[i] + 0.8, xs[i + 1] - 0.8];
    wall.box(f, a, b, 5.45, 5.9, -0.9, -0.12, { b: 0.03, skip: "lr" });
    wall.box(f, a, b, 5.3, 5.45, -0.9, -0.24, { b: 0, skip: "lrt", c: LIP });
    wall.box(f, a, b, Y.slab, 5.3, -0.9, -0.2, { b: 0.02, skip: "lrt" });
    wall.box(f, a, b, 5.9, 6.02, -0.9, -0.04, { b: 0.02, skip: "lr", c: OFF });
  }
  // Sàn tầng 2 và trần sảnh ngoài.
  wall.box(f, 1.6, PW - 0.2, Y.slab + 0.02, Y.f2, -9.6, -0.5, { b: 0, skip: "lr", c: W });
  // Tấm trần nâu lõm giữa mỗi khoang, đèn âm trần.
  for (let i = 0; i < 4; i++) {
    const [a, b] = [xs[i] + 1.7, xs[i + 1] - 1.7];
    wood.box(f, a, b, 4.95, Y.slab + 0.02, -3.0, -1.2, { b: 0, skip: "t" });
    for (const x of steps(a + 0.8, b - 0.8, 2.2))
      for (const z of [-1.55, -2.65])
        lamp.box(f, x - 0.11, x + 0.11, 4.92, 4.95, z - 0.11, z + 0.11, { b: 0, skip: "t" });
  }
  ground(s, f, h);
  // Khoang 1: lam kín hai tầng, màn hình LED.
  frame.box(f, 1.7, 12, Y.f2, Y.ledge, -1.5, -1.0, { b: 0, skip: "tdlr", c: [0.8, 0.75, 0.72] });
  louvres(s, f, [1.62, 12.08, 6.1, Y.ledge - 0.08], -0.42, 3, 1);
  frame.box(f, 2.7, 10.9, 7.25, 11.35, -0.3, 0.02, { b: 0.02, c: [1.4, 1.4, 1.4] });
  s.m.led.face(f, 2.82, 10.78, 7.37, 11.23, 0.024, { step: 2 });
  // Khoang 2, 3: lô gia tầng 2 cao thoáng, lam treo phía trên, trần nan nâu đỏ.
  for (const i of [1, 2]) {
    const [a, b] = [xs[i] + 0.8, xs[i + 1] - 0.8];
    louvres(s, f, [a + 0.02, b - 0.02, 10.9, Y.ledge - 0.08], -0.42, 3, i * 3);
    frame.box(f, a, b, 10.9, Y.ledge, -1.5, -1.0, { b: 0, skip: "tdlr", c: [0.8, 0.75, 0.72] });
    for (const z of steps(-5, -0.95, 0.3))
      wood.box(f, a, b, 10.75, 10.95, z - 0.1, z + 0.1, { b: 0, skip: "lr" });
    wall.box(f, a, b, 10.95, 11.05, -5.2, -0.9, { b: 0, skip: "tlrkf", c: lin("#5d3a30") });
    railing(s, f, a, b, Y.f2, -0.35, 1.15, 0.14);
    // Tường sau lô gia với cửa kính tối.
    const w1: Rect = [a + 0.8, a + 4.6, 6.05, 9];
    const w2: Rect = [b - 3.2, b - 0.8, 6.9, 9];
    wallWin(s, f.shift(0, 0, -5), [a - 0.8, b + 0.8, 6, 10.95], [w1, w2], CREAM, { c: DARK_GLASS });
    // Vách ngăn hai đầu lô gia.
    wall.box(f, a - 0.8, a, 6, 10.95, -5, -1.04, { b: 0, skip: "tdlkf", c: CREAM });
    wall.box(f, b, b + 0.8, 6, 10.95, -5, -1.04, { b: 0, skip: "tdrkf", c: CREAM });
  }
  // Khoang 4: hai hàng cửa hẹp giữa các gờ đứng.
  {
    const [a, b] = [xs[3] + 0.8, xs[4] - 0.8];
    const q = f.shift(0, 0, -0.45);
    const wins: Rect[] = [];
    const w = (b - a) / 4;
    for (let i = 0; i < 4; i++)
      for (const [y0, y1] of [
        [6.6, 9.1],
        [10.1, 12.6],
      ])
        wins.push([a + i * w + 0.42, a + (i + 1) * w - 0.42, y0, y1]);
    wallWin(s, q, [a, b, 6, Y.ledge], wins, W, { c: DARK_GLASS, d: 0.3, col: 0.8 });
    wall.box(q, a, b, 9.45, 9.75, 0, 0.16, { b: 0.03, skip: "klr" });
  }
  // Gờ lớn mang chữ, băng ban công giữa, lan can mái: ôm góc phố, chạy hết hai mặt.
  ringBand(s, POD, Y.ledge, Y.b1 - 0.25, 0.85, 2, W, 0.04);
  ringBand(s, POD, Y.b1 - 0.25, Y.b1, 1.0, 2.2, W, 0.03);
  const up: Ring = { ...POD, D: 22.6 };
  cornice(s, up, 17.05, 17.75, 0.35, 0.75, 0.3);
  cornice(s, up, 20.35, Y.para, 0.35, 0.6, 0.3);
  // Sàn ban công (mặt trên) và trần: tấm liền sau gờ.
  wall.box(f, 0.3, PW - 0.3, Y.ledge + 0.02, Y.b1 - 0.02, -3.2, -1.2, {
    b: 0,
    skip: "lrk",
    c: OFF,
  });
  wall.box(f, 0.3, PW - 0.3, 17.15, Y.b2, -3.2, -0.4, { b: 0, skip: "lrk", c: OFF });
  wall.box(f, 0.3, PW - 0.3, 20.5, Y.roof, -3.2, -0.25, { b: 0, skip: "lrk", c: OFF });
  // Hai tầng ban công: trụ, tường kem lùi 2,6 m, cửa tối, ống nước, lan can.
  for (const [y0, y1] of [
    [Y.b1, 16.8],
    [Y.b2, 20.12],
  ]) {
    for (const [i, x] of xs.entries())
      wall.box(
        f,
        i ? x - 0.5 : 0,
        i === 4 ? PW : i ? x + 0.5 : 1.1,
        y0,
        y1,
        i === 3 ? -2.7 : -1.1,
        0.02,
        {
          b: 0.03,
          skip: "td",
        },
      );
    const wins: Rect[] = [];
    const doors: Rect[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i ? xs[i] : 1.2) + 1;
      wins.push([a, a + 4.4, y0 + 0.75, y1 - 0.25]);
      doors.push([xs[i + 1] - 2.4, xs[i + 1] - 1.4, y0, y1 - 0.4]);
    }
    const back = f.shift(0, 0, -2.6);
    wallWin(s, back, [2.6, xs[3] - 0.4, y0, y1 + 0.2], [...wins, ...doors], CREAM, {
      c: DARK_GLASS,
      d: 0.14,
    });
    for (let i = 0; i < 3; i++) {
      const x = (i ? xs[i] : 1.2) + 6.3;
      s.m.body.rod(back.pt(x, y0, 0.08), back.pt(x, y1, 0.08), 0.045, 6);
      s.m.body.rod(back.pt(x, y1 - 0.35, 0.08), back.pt(x + 0.5, y1 - 0.1, 0.08), 0.045, 6);
      const [a, b] = [i ? xs[i] + 0.5 : 1.1, xs[i + 1] - 0.5];
      railing(s, f, a, b, y0, -0.12);
    }
    railing(s, h, -2.6, -1.1, y0, -0.12);
    // Cánh cửa sổ lớn ở khoang 4.
    const [a, b] = [xs[3] + 0.5, xs[4] - 0.5];
    const m = (a + b) / 2;
    const q = f.shift(0, 0, -0.18);
    wallWin(
      s,
      q,
      [a, b, y0, y1 + 0.2],
      [
        [a + 0.15, m - 0.4, y0 + 0.45, y1],
        [m + 0.4, b - 0.15, y0 + 0.45, y1],
      ],
      W,
      { c: DARK_GLASS, d: 0.16, open: y0 > 15 ? [1, 2] : undefined, row: 0 },
    );
    // Mặt hông: tường trắng, cửa kính xanh ngọc cao.
    const S = (s0: number, s1: number, a0 = y0 + 0.35, a1 = y1 - 0.05): Rect => [-s1, -s0, a0, a1];
    wallWin(s, h, [-22.6, -2.6, y0, y1 + 0.24], [S(3.6, 5.8), S(8, 11.2), S(12.2, 17.2)], W, {
      c: TEAL_GLASS,
      col: 1.05,
    });
    // Ô cửa có lan can lửng gần trục thang.
    railing(s, h, -21.9, -19.9, y0, 0.06, 1.0);
  }
  // Mặt hông tầng 2–3: lam ở góc, tường trắng, bốn hốc xám hẹp, hàng cửa sau.
  frame.box(h, -6, -1.7, Y.f2, Y.ledge, -1.5, -1.0, { b: 0, skip: "tdlr", c: [0.8, 0.75, 0.72] });
  louvres(s, h, [-5.6, -1.66, 6.1, Y.ledge - 0.08], -0.42, 2, 2);
  const niches: Rect[] = [10.2, 12.8, 15.4, 18].map((q) => [-q - 1.5, -q, 10.4, 12.7]);
  const low: Rect[] = [9.4, 13.4, 17.4].map((q) => [-q - 2.4, -q, 6.8, 9]);
  const rear: Rect[] = [24.6, 28.4, 32.2, 35.6].flatMap((q) => [
    [-q - 2.4, -q, 6.8, 9] as Rect,
    [-q - 2.4, -q, 10.2, 12.4] as Rect,
  ]);
  wallWin(s, h, [-PD, -5.6, 5, Y.ledge], [...low, ...rear], W, { c: DARK_GLASS }, niches);
  for (const r of niches) {
    reveal(wall, h, r, 0.3, OFF);
    wall.face(h, ...r, -0.3, { c: GREY });
    for (const y of steps(r[2] + 0.1, r[3] - 0.1, 0.16))
      wall.box(h, r[0], r[1], y - 0.02, y + 0.03, -0.3, -0.24, {
        b: 0,
        skip: "klr",
        c: mul(GREY, 0.8),
      });
  }
  wall.box(h, -PD, -5.6, 5.3, 5.75, 0, 0.16, { b: 0.03, skip: "k" });
  wall.box(h, -PD, -5.6, 9.5, 9.66, 0, 0.08, { b: 0.02, skip: "k" });
  wall.box(h, -5.7, -5.6, 5, Y.ledge, -1.1, 0.0, { b: 0, skip: "tdlf" });
  // Biển ngân hàng để trơn: nền trắng, xanh lá, chỉ vàng; không chữ, không logo.
  for (const [g, a, b] of [
    [f, 1.65, 12.05],
    [h, -14, -5.7],
    [h, -31, -24.5],
  ] as [Frame, number, number][]) {
    const z = g === f ? -0.05 : 0.2;
    const paint = s.m.paint;
    paint.box(g, a, b, 3.9, 5.08, z - 0.35, z, { b: 0.01, c: lin("#1fa35b") });
    const w = Math.min(2.6, (b - a) * 0.28);
    paint.quad(
      g.pt(a + 0.02, 3.92, z + 0.006),
      g.pt(a + w - 0.5, 3.92, z + 0.006),
      g.pt(a + w, 5.06, z + 0.006),
      g.pt(a + 0.02, 5.06, z + 0.006),
      { c: lin("#f4f6f3") },
    );
    paint.face(g, a + w - 0.35, b - 0.02, 3.92, 4.02, z + 0.006, { c: lin("#e7d23a") });
  }
  // Tường hồi −x và mặt sau: phẳng, cửa sổ đều.
  const west = new Frame([-24, 0, 11], [-1, 0]);
  const rearF = new Frame([-24, 0, 50], [0, 1]);
  for (const [g, L] of [
    [west, PD],
    [rearF, PW],
  ] as [Frame, number][]) {
    const wins: Rect[] = [];
    for (const y of [2, 6.9, 10.3, 14.8, 18.2])
      for (const x of steps(3.4, L - 3.4, 5)) wins.push([x - 1.1, x + 1.1, y, y + 1.8]);
    // Lối hiên trệt thông ra đầu hồi phía tây.
    const arcade: Rect[] = g === west ? [[1.2, 3.4, 0, 4.9]] : [];
    if (g === west) wins.splice(0, 1);
    wallWin(s, g, [0, L, 0, Y.para], wins, W, { c: DARK_GLASS }, arcade);
    for (const y of [5.4, 13.2, 17.05, 20.5])
      wall.box(g, 0, L, y, y + 0.35, 0, 0.14, { b: 0.03, skip: "k" });
    wall.box(g, 0, L, Y.roof, Y.para, -0.3, 0, { b: 0.02, skip: "dfk" });
    wall.face2(g, 0, L, Y.para, -0.3, 0, W);
  }
  // Đầu hồi phía −x của các tầng ban công và gầm ngoài.
  // Mái đế.
  s.m.roof.face2(f, 0.2, PW - 0.2, Y.roof + 0.02, -PD + 0.2, -0.2, W);
  const roofUnits: [number, number][] = [
    [41.6, -3.4],
    [43.6, -3.4],
    [43.4, -12],
    [43.4, -15],
  ];
  for (const [x, z] of roofUnits) acUnit(s.m.body, frame, f.shift(x, Y.roof + 0.02, z));
  // Chậu cây trên lan can mái đế.
}

/** Tầng trệt: sảnh kính lùi 3,5 m, trụ ốp đá, quầy trong sảnh; góc phố để trống thành lối đi có mái. */
function ground(s: Set3, f: Frame, h: Frame): void {
  const { wall, frame, black, stone, clear, lamp } = s.m;
  const z = -3.5;
  const y0 = 0.12;
  const q = f.shift(0, 0, z);
  // Bậc thềm đá đen và sàn sảnh.
  black.box(f, 3.05, PW - 0.4, 0, y0, -9.6, z + 0.45, { b: 0.02, skip: "dk" });
  // Khung kính suốt: khoang 1 (cửa hàng), khoang 2 (cửa chính), nửa khoang 3.
  const glassy: Rect[] = [
    [3.5, 11.6, y0, 4.9],
    [14.3, 22.6, y0, 4.9],
    [27.2, 31.2, y0, 4.9],
  ];
  for (const r of glassy) {
    const [a, b] = r;
    const xs = steps(a, b, 2);
    for (const x of xs)
      frame.box(q, x - 0.035, x + 0.035, y0, 4.9, -0.05, 0.05, { b: 0.008, skip: "td" });
    for (const y of [y0 + 0.03, 3.1, 4.87])
      frame.box(q, a, b, y - 0.035, y + 0.035, -0.04, 0.04, { b: 0, skip: "lr" });
    clear.quad(q.pt(a, y0, 0), q.pt(b, y0, 0), q.pt(b, 4.9, 0), q.pt(a, 4.9, 0));
  }
  // Mảng tường giữa các khoang kính.
  plainWall(
    s.plain,
    q,
    [2.6, PW - 0.3, y0, 5.02],
    [...glassy, [36.4, 39.6, y0, 3.4], [40.6, 44, 1.1, 3.6]],
    CREAM,
  );
  win(s, q, [36.4, 39.6, y0, 3.4], { c: DARK_GLASS, col: 1.1 });
  win(s, q, [40.6, 44, 1.1, 3.6], { c: DARK_GLASS, col: 1.1 });
  // Trụ ốp đá kem.
  for (const [a, b] of [
    [23.0, 25.4],
    [31.6, 33.6],
    [34.6, 36],
  ])
    stone.box(q, a, b, y0, 5.02, 0.0, 0.95, { b: 0.03, skip: "ktd" });
  // Tay nắm cửa chính.
  for (const x of [18.3, 18.6]) s.m.metal.rod(q.pt(x, 0.95, 0.1), q.pt(x, 1.95, 0.1), 0.02, 6);
  // Trong sảnh: vách sau, quầy, đèn trần.
  const back = f.shift(0, 0, -9.5);
  plainWall(s.plain, back, [1.8, 34, y0, 5.02], [], lin("#d9c7ab"));
  for (const x of [12.9, 24.4])
    wall.box(f, x - 0.15, x + 0.15, y0, 5.02, -9.5, z - 0.06, { b: 0, skip: "tdkf", c: CREAM });
  wall.box(f, 33.8, 34, y0, 5.02, -9.5, z - 0.06, { b: 0, skip: "tdk", c: CREAM });
  wall.box(f, 3.52, 3.62, y0, 5.02, -9.5, z - 0.06, { b: 0, skip: "tdlk", c: CREAM });
  stone.box(f, 16.2, 21, y0, 1.2, -7.6, -6.8, { b: 0.03, skip: "d" });
  s.m.wood.box(f, 15.4, 21.8, 1.6, 4.1, -9.46, -9.36, { b: 0.02, skip: "k" });
  for (const x of [5, 7.6, 10.2, 15.5, 18.4, 21.3, 28, 30.6])
    for (const w of [-5, -7.6])
      lamp.box(f, x - 0.45, x + 0.45, 4.93, 5.0, w - 0.1, w + 0.1, { b: 0, skip: "t" });
  // Chậu trắng trồng cây hai bên cửa chính.
  for (const x of [15, 22.1, 10.6]) {
    s.m.body.add(
      new CylinderGeometry(0.24, 0.17, 0.75, 14).applyMatrix4(f.matrix(x, y0 + 0.375, z + 0.3)),
    );
    s.m.blade.add(tuft(x, 22, 0.85), W, f.matrix(x, y0 + 0.72, z + 0.3));
  }
  // Mặt hông: góc trống tới s = 8,5; sau đó tường sát mép có cửa kính tối giữa các trụ.
  const hg = h.shift(0, 0, z);
  plainWall(s.plain, hg, [-9.5, -3.5, y0, 5.02], [[-8.9, -4.2, 0.5, 4.4]], CREAM);
  win(s, hg, [-8.9, -4.2, 0.5, 4.4], { c: DARK_GLASS, col: 1.2 });
  black.box(h, -9.6, -3.05, 0, y0, -4, z + 0.45, { b: 0.02, skip: "dkl" });
  // Trụ vuông đỡ góc hông, trần lối đi.
  wall.box(h, -8.5, -7.7, 0.95, 5.02, -1.0, 0.0, { b: 0.03, skip: "td" });
  black.box(h, -8.52, -7.68, 0, 0.95, -1.02, 0.02, { b: 0.02, skip: "d" });
  const hw = h.shift(0, 0, -0.35);
  const cuts: Rect[] = [];
  for (const x of [9.3, 14, 18.7, 24.8, 29.5, 34.2]) cuts.push([-x - 3.6, -x, 0.5, 3.8]);
  plainWall(s.plain, hw, [-PD, -8.5, 0, 5.05], cuts, W);
  for (const r of cuts) win(s, hw, r, { c: DARK_GLASS, col: 1.2, d: 0.3 });
  wall.box(h, -8.5, -8.3, 0, 5.02, -3.6, -0.35, { b: 0, skip: "tdlkf" });
  for (const x of [8.75, 13.45, 18.15, 23.6, 28.95, 33.65, 38.5]) {
    wall.box(h, -x - 0.45, -x + 0.45, 0.6, 5.3, -0.35, 0.08, { b: 0.03, skip: "ktd" });
    black.box(h, -x - 0.47, -x + 0.47, 0, 0.6, -0.35, 0.1, { b: 0.02, skip: "kd" });
  }
  wall.box(h, -8.4, -1.6, Y.slab + 0.02, 5.9, -9, -0.12, { b: 0.02, skip: "lkt" });
}

// ---------- tháp ----------
const TX = 21.8;
const TZ = 16;
const TW = 41.3;
/** Khoang kính mặt chính tháp tính từ góc: A, B dưới các băng; C, D, E chạy suốt chiều cao. */
const BAY: [number, number][] = [
  [2.5, 8.7],
  [11.8, 18.5],
  [21.2, 27.6],
  [30.3, 34.4],
  [35.9, 39.7],
];
const Z1 = 19.9;
/** Độ lùi của hàng cửa dưới băng trắng. */
const REC = 0.72;

function tower(s: Set3): void {
  const f = front(TX, TZ);
  const h = side(TX, 11);
  const { wall, frame } = s.m;
  const g: Ring = { x: TX, z: TZ, L: Z1, D: 17.6 };
  // Sáu băng trắng ôm góc, chỉ xám và hàng răng ở đáy.
  for (let k = 1; k <= 6; k++) cornice(s, g, yk(k) - 0.42, yk(k) + 1.05, 0, 0.78, 0.42);
  // Đáy khối trên cùng.
  const T7 = yk(7) - 0.5;
  ringBand(s, g, T7 - 0.14, T7, -0.08, 0.7, OFF, 0);
  ringBand(s, g, T7 - 0.28, T7 - 0.14, -0.2, 0.58, LIP, 0);
  // Tường lùi dưới băng ở mặt chính: ghi sẫm, cửa băng; tầng 1–2 là lô gia đặt cục nóng.
  const w = f.shift(0, 0, -REC);
  for (let k = 0; k <= 6; k++) {
    const y0 = k ? yk(k) + 1 : Y.roof;
    const y1 = yk(k + 1) - 0.66;
    const log = k <= 2;
    const holes: Rect[] = [BAY[0], BAY[1]].map(([a, b]) => [
      log ? a - 0.3 : a,
      log ? b + 0.3 : b,
      log ? yk(k) : y0,
      y1,
    ]);
    if (!log)
      wallWin(s, w, [REC, Z1, y0, y1 + 0.05], holes, GREY, {
        d: 0.16,
        col: 1.03,
        ys: [y0, y0 + 0.95, y1],
        open: k === 3 ? [3, 1] : [9, 0],
        rev: false,
      });
    else {
      plainWall(s.plain, w, [REC, Z1, yk(k), y1 + 0.05], holes, GREY);
      for (const [a, b, c, d] of holes) {
        const q = w.shift(0, 0, -2.2);
        reveal(wall, w, [a, b, c, d + 0.05], 2.2, CREAM);
        wallWin(
          s,
          q,
          [a, b, c, d + 0.05],
          [
            [a + 0.4, a + 3.9, c + 0.9, d - 0.15],
            [b - 1.5, b - 0.6, c, d - 0.3],
          ],
          CREAM,
          { c: DARK_GLASS, d: 0.12 },
        );
        // Cục nóng điều hòa sau lan can băng.
        for (const x of [b - 1.9, b - 0.8])
          if (k) acUnit(s.m.body, frame, w.shift(x, yk(k) + 0.55, 0.3));
      }
    }
  }
  // Mặt hông: tường be, ba cửa mỗi tầng.
  const v = h.shift(0, 0, -REC);
  for (let k = 0; k <= 6; k++) {
    const y0 = k ? yk(k) + 1 : Y.para - 0.05;
    const y1 = yk(k + 1) - 0.66;
    const top = y1 + 0.05;
    const row = (a: number, b: number): Rect => [-b, -a, y0, y1];
    const o = { d: 0.14, col: 1.0, ys: [y0, y0 + (y1 - y0) * 0.6, y1], rev: false };
    plainWall(s.plain, v, [-7, -5 - REC, y0, top], [], mul(GREY, 1.25));
    wallWin(
      s,
      v,
      [-22.6, -7, y0, top],
      [row(8.3, 12.9), row(14.8, 16.6), row(18.6, 21.4)],
      BEIGE,
      o,
    );
  }
  // Khối trên cùng phía hông: tường trắng, hai cửa băng mỗi tầng.
  for (let k = 7; k <= 9; k++) {
    const y0 = k === 7 ? T7 : yk(k) - 0.35;
    const y1 = k === 9 ? TOP : yk(k + 1) - 0.35;
    wallWin(
      s,
      h,
      [-22.6, -5, y0, y1],
      [
        [-15.4, -7.6, yk(k) + 0.75, yk(k) + 2.75],
        [-20.9, -17.7, yk(k) + 0.75, yk(k) + 2.75],
      ],
      W,
      { d: 0.2, col: 1.0 },
    );
    wall.box(h, -22.6, -5.0, y0 - 0.03, y0 + 0.03, 0, 0.025, { b: 0.012, skip: "k", c: OFF });
  }
  // Mặt chính khối trên và ba cột kính suốt: trụ trắng từng tầng, băng mảnh giữa hai ô kính.
  const piers: [number, number, number][] = [
    [0, 2.5, 7],
    [8.7, 11.8, 7],
    [18.5, 21.2, 7],
    [27.6, 30.3, 0],
    [34.4, 35.9, 0],
    [39.7, TW, 0],
  ];
  for (let k = 0; k <= 9; k++) {
    const y0 = k === 7 ? T7 : yk(k) - (k ? 0.35 : 0);
    const y1 = k === 6 ? T7 : yk(k + 1) - 0.35;
    for (const [i, [a, b, from]] of piers.entries()) {
      if (k < from && i !== 2) continue;
      const lo = k === 7 && from === 0 ? yk(7) - 0.35 : y0;
      const hi = k === 6 && from === 0 ? yk(7) - 0.35 : y1;
      wall.box(f, k < from ? Z1 : a, b, lo, hi, -0.7, 0, { b: 0.022, skip: "k" });
    }
    for (const [i, [a, b]] of BAY.entries()) {
      if (i < 2 && k < 7) continue;
      const y = yk(k);
      if (i === 2 && k <= 2) {
        // Lô gia nhỏ có lan can.
        const q = f.shift(0, 0, -2.2);
        wallWin(
          s,
          q,
          [a, b, y, y + F],
          [
            [a + 0.3, a + 3.6, y + 0.8, y + 2.9],
            [b - 1.6, b - 0.7, y + 0.02, y + 2.7],
          ],
          CREAM,
          { c: DARK_GLASS, d: 0.12 },
        );
        wall.box(f, a, b, y + F - 0.6, y + F + 0.02, -2.2, -0.1, { b: 0.02, skip: "klr" });
        wall.box(f, a - 0.02, a, y, y + F, -2.2, -0.7, { b: 0, skip: "tdlkf", c: CREAM });
        wall.box(f, b, b + 0.02, y, y + F, -2.2, -0.7, { b: 0, skip: "tdrkf", c: CREAM });
        railing(s, f, a, b, y + (k ? 0.02 : 0), -0.22, 1.1, 0.16);
        if (k) acUnit(s.m.body, frame, f.shift(b - 2.6, y + 0.05, -0.9));
        continue;
      }
      const c = f.shift(0, 0, -0.3);
      const top = y + F - 0.5;
      const lo = k === 7 && i < 2 ? T7 : y - (k === 3 && i === 2 ? 0 : 0.1);
      const opens = i === 2 ? k % 2 === 1 || k === 8 : i < 2 ? k !== 8 : hash(k, i, 44) < 0.8;
      win(s, c, [a, b, lo + 0.12, top], {
        d: 0.02,
        col: 1.03,
        ys: [lo + 0.12, y + 1.15, y + 2.35, top],
        rev: false,
        open: opens ? [i > 2 ? 1 : 2, 2] : [9, 0],
        row: 1,
      });
      // Má trụ trong lòng ô kính nằm sẵn ở hộp trụ; băng trắng mảnh trên đầu mỗi ô.
      frame.box(c, a, b, top, top + 0.1, -0.02, 0.05, { b: 0, skip: "klr" });
      if (k < 9) wall.box(c, a, b, top + 0.1, y + F + 0.02, -0.05, 0.16, { b: 0.02, skip: "klr" });
    }
  }
  // Diềm mái: khối trắng chạy hết mặt chính, trên hàng kính cao nhất.
  for (const [a, b] of [...BAY])
    wall.box(f, a, b, yk(10) - 0.4, TOP, -0.7, 0, { b: 0.022, skip: "klr" });
  for (const [a, b] of piers)
    wall.box(f, a, b, yk(10) - 0.35, TOP, -0.7, 0, { b: 0.022, skip: "k" });

  // Trục thang phía hông: khe lõm có lan can mỗi tầng, trụ trắng cao, lô gia và cửa.
  const levels = [Y.b1, Y.b2, ...Array.from({ length: 10 }, (_, k) => yk(k))];
  const deep = h.shift(0, 0, -1.7);
  plainWall(
    s.plain,
    deep,
    [-24.4, -22.6, Y.b1, TOP],
    levels.map((y) => [-24.1, -23.1, y + 0.4, y + 2.6]),
    CREAM,
  );
  for (const y of levels) {
    win(s, deep, [-24.1, -23.1, y + 0.4, y + 2.6], { c: DARK_GLASS, d: 0.1, col: 1 });
    wall.box(h, -24.4, -22.6, y - 0.4, y, -1.7, -0.2, { b: 0.02, skip: "klr" });
    railing(s, h, -24.4, -22.6, y, -0.3, 1.05, 0.15);
  }
  // Má khe.
  wall.box(h, -22.62, -22.6, Y.b1, TOP, -1.7, 0, { b: 0, skip: "tdrkf", c: OFF });
  for (const [j, y] of levels.entries()) {
    const y1 = j + 1 < levels.length ? levels[j + 1] : TOP;
    for (const [a, b] of [
      [24.4, 26.6],
      [32.6, 33.8],
      [38, 39],
    ])
      wall.box(h, -b, -a, y - (j ? 0.02 : 0), y1 - 0.02, -1.7, 0, { b: 0.022, skip: "k" });
    if (j < 5) {
      const q = h.shift(0, 0, -1.7);
      wallWin(
        s,
        q,
        [-32.6, -26.6, y, y + F],
        [
          [-30, -27, y + 0.5, y + 2.7],
          [-31.9, -31, y + 0.02, y + 2.6],
        ],
        CREAM,
        { c: DARK_GLASS, d: 0.12 },
      );
      wall.box(h, -32.6, -26.6, y + F - 0.55, y + F + 0.02, -1.7, -0.06, { b: 0.02, skip: "klr" });
      railing(s, h, -32.6, -26.6, y, -0.2, 1.1, 0.16);
    } else {
      const top = j === levels.length - 1 ? y + 2.9 : y + F - 0.5;
      win(s, h.shift(0, 0, -0.3), [-32.6, -26.6, y + 0.05, top], {
        d: 0.02,
        ys: [y + 0.05, y + 1.2, top],
        rev: false,
      });
      wall.box(h, -32.6, -26.6, top, j === levels.length - 1 ? TOP : y + F + 0.07, -0.6, -0.12, {
        b: 0.02,
        skip: "klr",
      });
    }
    const top = j === levels.length - 1 ? y + 2.9 : y + F - 0.5;
    win(s, h.shift(0, 0, -0.3), [-38, -33.8, y + 0.05, top], {
      d: 0.02,
      ys: [y + 0.05, y + 1.2, top],
      rev: false,
    });
    wall.box(h, -38, -33.8, top, j === levels.length - 1 ? TOP : y + F + 0.07, -0.6, -0.12, {
      b: 0.02,
      skip: "klr",
    });
  }
  // Tường hồi −x và mặt sau của tháp.
  const west = new Frame([TX - TW, 0, TZ], [-1, 0]);
  const rear = new Frame([TX - TW, 0, 50], [0, 1]);
  for (const [q, L] of [
    [west, 34],
    [rear, TW],
  ] as [Frame, number][]) {
    const wins: Rect[] = [];
    for (let k = 0; k <= 9; k++)
      for (const x of steps(3.6, L - 3.6, 5.4))
        wins.push([x - 1.3, x + 1.3, yk(k) + 0.95, yk(k) + 2.75]);
    wallWin(s, q, [0, L, Y.roof, TOP], wins, W, { d: 0.18, col: 1.3 });
    for (let k = 1; k <= 9; k++)
      wall.box(q, 0, L, yk(k) - 0.12, yk(k) + 0.12, 0, 0.08, { b: 0.02, skip: "k", c: OFF });
  }
  roofTop(s, f, h);
}

/** Mái tháp: mặt trong lan can, sàn, lan can thép, giàn pin nghiêng, buồng thang, chữ UEH nhìn ra đường ngang. */
function roofTop(s: Set3, f: Frame, h: Frame): void {
  const { wall, metal, solar } = s.m;
  const deck = yk(10);
  s.m.roof.face2(f, 0.05, TW - 0.05, deck, -33.95, -0.05, W);
  // Tường chắn mái dày 0,3 m (mặt trong và đỉnh).
  const rims: [Frame, number, number][] = [
    [f, 0, TW],
    [h, -39, -5],
    [new Frame([TX - TW, 0, TZ], [-1, 0]), 0, 34],
    [new Frame([TX - TW, 0, 50], [0, 1]), 0, TW],
  ];
  for (const [q, a, b] of rims) {
    wall.quad(q.pt(b, deck, -0.7), q.pt(a, deck, -0.7), q.pt(a, TOP, -0.7), q.pt(b, TOP, -0.7), {
      c: OFF,
    });
    wall.face2(q, a, b, TOP + 0.003, -0.7, 0, W);
    metal.box(q, a + 0.3, b - 0.3, TOP + 0.95, TOP + 1.0, -0.35, -0.3, { b: 0, skip: "lr" });
    for (const x of steps(a + 0.3, b - 0.3, 2))
      metal.box(q, x - 0.025, x + 0.025, TOP, TOP + 0.95, -0.35, -0.3, { b: 0, skip: "td" });
  }
  // Giàn pin mặt trời nghiêng trên cột, nhô khỏi mép mái.
  const rack = (q: Frame, x0: number, x1: number, z0: number, z1: number) => {
    const y = (z: number) => TOP + 1.55 + (z - z1) * -0.1;
    const p = (x: number, z: number, d: number) => q.pt(x, y(z) + d, z);
    solar.quad(p(x0, z1, 0.08), p(x1, z1, 0.08), p(x1, z0, 0.08), p(x0, z0, 0.08));
    s.m.body.quad(p(x0, z0, 0), p(x1, z0, 0), p(x1, z1, 0), p(x0, z1, 0));
    metal.quad(p(x0, z1, 0), p(x1, z1, 0), p(x1, z1, 0.08), p(x0, z1, 0.08));
    metal.quad(p(x0, z0, 0), p(x0, z1, 0), p(x0, z1, 0.08), p(x0, z0, 0.08));
    metal.quad(p(x1, z1, 0), p(x1, z0, 0), p(x1, z0, 0.08), p(x1, z1, 0.08));
    for (const x of steps(x0 + 0.3, x1 - 0.3, 3))
      for (const z of [z0 + 0.4, z1 - 0.9])
        metal.box(q, x - 0.05, x + 0.05, deck, y(z), z - 0.05, z + 0.05, { b: 0, skip: "td" });
  };
  rack(f, 6, 9, -3, 0.1);
  rack(f, 14, 20.5, -3, 0.25);
  rack(f, 23.5, 31, -3, 0.25);
  rack(h, -29, -21.5, -3, 0.25);
  rack(h, -38.5, -30.5, -3, 0.25);
  // Buồng thang và bồn nước.
  const core = f.shift(24, 0, -14);
  wall.box(core, -5, 5, deck, deck + 4.2, -8, 0, { b: 0.04, skip: "d" });
  wall.box(core, -5.3, 5.3, deck + 4.2, deck + 4.5, -8.3, 0.3, { b: 0.04 });
  // Chữ UEH và ba dòng tên tiếng Anh, khung thép phía sau.
  const y = TOP + 0.75;
  const sg = h.shift(0, 0, -0.35);
  lettering(s.m.ueh, sg, "UEH", -18.6, y, 0, 3.3, 7.7, 0.28, 0.2, 0);
  for (const [i, t] of ["UNIVERSITY", "OF ECONOMICS", "HO CHI MINH CITY"].entries())
    lettering(s.m.ueh, sg, t, -10.4, y + 2.42 - i * 1.18, 0, 0.84, 5.1, 0.1, 0.16, 0);
  for (const x of steps(-18.8, -5.2, 1.7)) {
    metal.box(sg, x - 0.04, x + 0.04, TOP, y + 3.4, -0.2, -0.12, { b: 0, skip: "d" });
    metal.rod(sg.pt(x, y + 2.6, -0.2), sg.pt(x, deck, -2.4), 0.035, 4);
  }
  for (const yy of [y + 0.1, y + 1.2, y + 2.3, y + 3.3])
    metal.box(sg, -18.8, -5.2, yy - 0.03, yy + 0.03, -0.12, -0.05, { b: 0, skip: "lr" });
}

// ---------- chi tiết trên gờ: chữ, cờ, chậu cây ----------
/**
 * Giàn hoa giấy: sáu đến tám cành vòng cung từ gốc, vươn lên rồi rủ ra trước lan can (+z), thẻ lá nằm phía gốc,
 * thẻ hoa dày dần về ngọn. Không có lõi nên nhìn từ dưới lên vẫn thưa và lởm chởm.
 */
function climber(seed: number, cards: number, bloom: boolean): BufferGeometry {
  const mb = new Mb();
  const arms = 7;
  for (let i = 0; i < cards; i++) {
    const a = i % arms;
    const r = (k: number) => hash(i, k + (bloom ? 40 : 0), seed + 11);
    const dir = -1.25 + (2.5 * (a + 0.5)) / arms + (hash(a, 1, seed) - 0.5) * 0.3;
    const len = 0.75 + 0.55 * hash(a, 2, seed);
    const u = bloom ? 0.25 + 0.75 * Math.sqrt(r(1)) : 0.75 * r(1);
    const up = 0.55 + 0.55 * hash(a, 3, seed);
    const j = 0.17;
    const c = new Vector3(
      Math.sin(dir) * len * u + (r(2) - 0.5) * j * 2,
      up * Math.sin(Math.min(1, u * 1.1) * 2.5) + (r(3) - 0.5) * j * 2,
      0.05 + 0.62 * u * Math.cos(dir * 0.6) + (r(4) - 0.5) * j * 2,
    );
    const n = new Vector3(Math.sin(dir) * 0.5, 0.75, 0.75).normalize();
    const w = new Vector3((r(5) - 0.5) * 1.6, 0.2 + r(6) * 0.8, 0.5 + r(7)).normalize();
    const e = new Vector3(0, 1, 0).cross(w).normalize();
    const v = w.clone().cross(e);
    const th = r(8) * TAU;
    const h = (bloom ? 0.17 : 0.16) + 0.07 * r(9);
    const q = (x: number, y: number): V3 => {
      const p = c
        .clone()
        .addScaledVector(e, (x * Math.cos(th) - y * Math.sin(th)) * h)
        .addScaledVector(v, (x * Math.sin(th) + y * Math.cos(th)) * h);
      return [p.x, p.y, p.z];
    };
    const k = (bloom ? 0.72 : 0.5) + 0.28 * r(10);
    mb.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), {
      n: [n.x, n.y, n.z],
      c: [k, k, k],
      uv: [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
    });
  }
  return mb.geo();
}
function dressing(s: Set3): void {
  const f = front(22, 11);
  const y = Y.b1 + 0.68;
  const mids = lettering(
    s.m.letters,
    f,
    "ĐẠI HỌC KINH TẾ TP. HỒ CHÍ MINH",
    10.6,
    y,
    0.5,
    1.95,
    34.2,
    0.26,
    0.265,
    0.05,
  );
  // Thanh đỡ và chân chữ.
  s.m.metal.box(f, 10.4, 45, Y.b1 + 0.2, Y.b1 + 0.26, 0.42, 0.48, { b: 0 });
  for (const x of mids)
    s.m.metal.box(f, x - 0.03, x + 0.03, Y.b1, y + 1.5, 0.42, 0.48, { b: 0, skip: "d" });
  // Hai lá cờ đỏ sao vàng cắm trên mái đế, trước lô gia tháp.
  for (const [x, a] of [
    [25.6, 0.12],
    [26.7, 0.2],
  ]) {
    const q = f.shift(x, 0, -1.2);
    s.m.metal.rod(q.pt(0, Y.roof, 0), q.pt(a * 3, 27, 0.9), 0.035, 8);
    const at = (u: number, v: number, d: number): V3 => {
      const t = 26.8 - v * 1.25;
      const base = (t - Y.roof) / (27 - Y.roof);
      const wav = Math.sin(u * 6 + x + v) * 0.12 * (0.2 + u);
      return q.pt(a * 3 * base + u * 1.7, t - u * u * 0.45, 0.9 * base + wav + d);
    };
    const N = 10;
    for (let i = 0; i < N; i++)
      s.m.flag.quad(
        at(i / N, 1, 0),
        at((i + 1) / N, 1, 0),
        at((i + 1) / N, 0, 0),
        at(i / N, 0, 0),
        { c: mul(lin("#d3201f"), 0.8 + 0.2 * Math.cos(i * 0.9)) },
      );
    for (const d of [0.02, -0.02])
      for (let i = 0; i < 5; i++) {
        const p = (k: number, r: number) =>
          at(
            0.5 + (Math.sin((k * TAU) / 10) * r) / 1.7,
            0.5 - (Math.cos((k * TAU) / 10) * r) / 1.25,
            d,
          );
        const c = lin("#f6d11c");
        s.m.flag.quad(p(i * 2 - 1, 0.13), p(0, 0), p(i * 2 + 1, 0.13), p(i * 2, 0.34), { c });
      }
  }
  // Hoa giấy ở lô gia tầng 2, chậu xanh trên hai tầng ban công.
  const pot = (x: number, yy: number, z: number, k: number, seed: number) => {
    const g = bougainvilleaPot(seed);
    const m = f.matrix(x, yy, z).multiply(new Matrix4().makeScale(k, k, k));
    s.m.paint.add(g.pot, lin("#e8e6e0"), m);
    s.m.young.add(g.leaves, W, m);
  };
  let n = 3;
  // Hoa giấy đổ tràn qua lan can tầng 2, gốc trong máng trồng dài sau song.
  for (const i of [1, 2])
    s.m.paint.box(f, COL[i] + 0.95, COL[i + 1] - 0.95, Y.f2 + 0.02, Y.f2 + 0.5, -0.85, -0.45, {
      b: 0.02,
      skip: "d",
      c: lin("#8f8a82"),
    });
  for (const [x, k] of [
    [14.4, 0.9],
    [15.5, 1.05],
    [17.7, 0.85],
    [18.7, 1.3],
    [19.8, 1.25],
    [20.7, 0.8],
    [23, 1],
    [26.5, 0.85],
    [28.3, 1.05],
    [29.4, 0.8],
    [31, 1.3],
    [32, 1.05],
    [33.6, 0.85],
  ]) {
    const m = f.matrix(x, Y.f2 + 0.62, -0.5).multiply(new Matrix4().makeScale(k, k, k));
    const id = n % 4;
    put(s, "young", `giay_la_${id}`, () => climber(id, 34, false), m);
    put(s, "bloom", `giay_hoa_${id}`, () => climber(id, 78, true), m);
    n++;
  }
  for (const [x, yy] of [
    [3.2, Y.b1],
    [4.4, Y.b1],
    [8.3, Y.b1],
    [16.5, Y.b1],
    [28, Y.b1],
    [4, Y.b2],
    [15.8, Y.b2],
    [20.6, Y.b2],
    [33, Y.b2],
  ])
    pot(x, yy + 0.15, -0.55, 1.15, n++);
  for (const x of [6, 40.5]) pot(x, Y.para - 0.3, -0.6, 0.9, n++);
}

// ---------- vỉa hè và sân trước ----------
const KX = 29.5;
const X0 = -26;
/** Hình chữ nhật mặt bằng [x0, x1] × [z0, z1]. */
const R4 = (x0: number, x1: number, z0: number, z1: number): Region =>
  region([
    [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
  ]);
/** Bồn cỏ sát đường: [x0, x1, z0, z1]. */
const BEDS: Rect[] = [
  [-24.5, -6, 0.45, 2.15],
  [6, 18, 0.45, 2.15],
];
const BEDS_SIDE: Rect[] = [
  [26.8, 28.8, 9, 24],
  [26.8, 28.8, 28, 44],
];

function site(s: Set3): { pave: BufferGeometry; red: BufferGeometry; yard: BufferGeometry } {
  const { granite: gr, soil } = s.m;
  const rad = 5;
  const shape = (d: number) =>
    union([R4(X0, KX - rad, d, 50), R4(X0, KX - d, rad, 50), disc([KX - rad, rad], rad - d, 96)]);
  const walk = shape(0.28);
  // Bó vỉa granite: vành ngoài, xuống 0,16 m tới lòng đường.
  const kerb: P2[] = [[X0, 0]];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const a = -Math.PI / 2 + ((Math.PI / 2) * i) / N;
    kerb.push([KX - rad + rad * Math.cos(a), rad + rad * Math.sin(a)]);
  }
  kerb.push([KX, 50]);
  const inn = (i: number): P2 => {
    const p = kerb[i];
    if (i === 0) return [X0, 0.28];
    if (i === kerb.length - 1) return [KX - 0.28, 50];
    const c: P2 = [KX - rad, rad];
    const l = Math.hypot(p[0] - c[0], p[1] - c[1]);
    return [c[0] + ((p[0] - c[0]) * (l - 0.28)) / l, c[1] + ((p[1] - c[1]) * (l - 0.28)) / l];
  };
  for (let i = 0; i + 1 < kerb.length; i++) {
    const L = Math.hypot(kerb[i + 1][0] - kerb[i][0], kerb[i + 1][1] - kerb[i][1]);
    const n = Math.max(1, Math.round(L / 1.0));
    const [ia, ib] = [inn(i), inn(i + 1)];
    const lp = (a: P2, b: P2, t: number): P2 => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
    ];
    for (let k = 0; k < n; k++) {
      const e = L > 2 ? 0.006 / L : 0;
      const [t0, t1] = [k / n + e, (k + 1) / n - e];
      const [a, b, c, d] = [
        lp(kerb[i], kerb[i + 1], t0),
        lp(kerb[i], kerb[i + 1], t1),
        lp(ia, ib, t1),
        lp(ia, ib, t0),
      ];
      // Lối xuống trước cổng: bó vỉa hạ dốc.
      const y = 0.012;
      const m = lp(a, d, 0.12);
      const q = lp(b, c, 0.12);
      const uv = (p: P2): [number, number] => [p[0], p[1]];
      gr.quad([d[0], y, d[1]], [c[0], y, c[1]], [q[0], y, q[1]], [m[0], y, m[1]], {
        n: [0, 1, 0],
        uv: [uv(d), uv(c), uv(q), uv(m)],
        c: [0.9, 0.9, 0.9],
      });
      gr.quad([m[0], y, m[1]], [q[0], y, q[1]], [b[0], y - 0.03, b[1]], [a[0], y - 0.03, a[1]], {
        c: [0.95, 0.95, 0.95],
      });
      gr.quad(
        [a[0], y - 0.03, a[1]],
        [b[0], y - 0.03, b[1]],
        [b[0], -0.17, b[1]],
        [a[0], -0.17, a[1]],
        { c: [0.72, 0.72, 0.72] },
      );
    }
  }
  // Mặt lát: vỉa hè vân tròn, mảng đỏ trước cổng, sân trước lát đá lớn.
  const beds = union([...BEDS, ...BEDS_SIDE].map((b) => R4(...b)));
  const redR = R4(-5.6, 5.6, 0.28, 1.3);
  const yardR = R4(X0, 22.6, 6, 50);
  const hole = R4(-23.8, 21.6, 20, 49.8);
  const flat = (r: Region, k: number, y = 0): BufferGeometry => {
    const mb = new Mb();
    for (const t of triangles(r)) {
      const v = t.map((p) => mb.v([p[0], y, p[1]], [0, 1, 0], [p[0] / k, p[1] / k]));
      const [a, b, c] = t;
      const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      mb.i.push(v[0], ...(cr > 0 ? [v[2], v[1]] : [v[1], v[2]]));
    }
    return refine(mb.geo(), (_x, _y, z) => (z < 14 ? 1.6 : 4));
  };
  const pave = flat(walk.subtract(beds).subtract(redR).subtract(yardR), 1.6);
  const red = flat(redR, 1.6);
  const yard = flat(yardR.subtract(hole), 1.6);
  // Bồn cỏ viền granite thấp, hàng rào lá, lưỡi hổ ở giữa.
  const bed = (b: Rect) => {
    const [x0, x1, z0, z1] = b;
    const q = new Frame([0, 0, 0], [0, 1]);
    const t = 0.14;
    for (const [a, c, d, e] of [
      [x0, x1, z0, z0 + t],
      [x0, x1, z1 - t, z1],
      [x0, x0 + t, z0 + t, z1 - t],
      [x1 - t, x1, z0 + t, z1 - t],
    ])
      gr.box(q, a, c, 0, 0.16, d, e, { b: 0.02, skip: "d" });
    soil.face2(q, x0 + t, x1 - t, 0.1, z0 + t, z1 - t);
    const alongX = x1 - x0 > z1 - z0;
    const L = alongX ? x1 - x0 : z1 - z0;
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const wid = (alongX ? z1 - z0 : x1 - x0) - 2 * t;
    const M4 = (u: number, v: number, sc = 1, ry = 0) =>
      new Matrix4()
        .makeTranslation(alongX ? cx + u : cx + v, 0.1, alongX ? cz + v : cz + u)
        .multiply(new Matrix4().makeRotationY((alongX ? 0 : Math.PI / 2) + ry))
        .multiply(new Matrix4().makeScale(sc, sc, sc));
    const n = Math.round((L - 0.5) / 2);
    const step = (L - 2 * t) / n;
    const fit = new Matrix4().makeScale(step / 2, 1, 1);
    // Đầu hàng rào bịt kín, các đoạn nối nhau để hở mặt nối.
    for (const e of [-1, 1])
      for (const v of [-wid / 2 + 0.22, wid / 2 - 0.22]) {
        const end = new Mb();
        end.box(new Frame([0, 0, 0], [0, 1]), -0.03, 0.03, 0, 0.4, -0.21, 0.21, {
          b: 0.02,
          skip: "d",
          uv: 0.55,
        });
        s.m.hedge.add(
          tint(
            refine(end.geo(), () => 0.25),
            hedgeShade,
          ),
          W,
          M4(e * (L / 2 - t - 0.01), v),
        );
      }
    const row = (m: Matrix4) => {
      put(s, "hedge", "hedge", clippedHedge, m);
    };
    for (let i = 0; i < n; i++)
      for (const v of [-wid / 2 + 0.22, wid / 2 - 0.22])
        row(M4(-L / 2 + t + (i + 0.5) * step, v).multiply(fit));
    for (const e of [-1, 1])
      row(
        M4(e * (L / 2 - 0.36), 0, 1, Math.PI / 2).multiply(
          new Matrix4().makeScale((wid - 0.76) / 2, 1, 1),
        ),
      );
    s.m.hedge.face2(q, x0 + 0.3, x1 - 0.3, 0.24, z0 + 0.3, z1 - 0.3, [0.8, 0.85, 0.75]);
    // Lưỡi hổ: lá đứng mép vàng, thành dải; vài khóm cỏ lan.
    for (let i = 0; i < L * 2.4; i++) {
      const u = (hash(i, Math.round(cx), 61) - 0.5) * (L - 2);
      const v = (hash(i, Math.round(cz), 62) - 0.5) * (wid - 1.1);
      const patch = noise2(u * 0.35 + cx, cz, 9) > 0.5;
      if (patch)
        put(
          s,
          "blade",
          `sans_${i % 3}`,
          () => sansevieria(i % 3),
          M4(u, v, 0.9 + 0.3 * hash(i, 2, 8), i),
        );
      else if (i % 3 === 0) put(s, "blade", "tuft", () => tuft(3, 26, 0.7), M4(u, v, 1, i));
    }
  };
  for (const b of [...BEDS, ...BEDS_SIDE]) bed(b);
  planters(s);
  gate(s);
  parking(s);
  return { pave, red, yard };
}

/** Đoạn hàng rào cắt vuông dài 2 m, cao 0,4 m: khối phủ thảm lá, mặt gợn nhẹ, chân sẫm. */
function clippedHedge(): BufferGeometry {
  const mb = new Mb();
  mb.box(new Frame([0, 0, 0], [0, 1]), -1, 1, 0, 0.4, -0.21, 0.21, {
    b: 0.05,
    skip: "dlr",
    uv: 0.55,
  });
  const g = refine(mb.geo(), () => 0.24);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const e = Math.abs(x) > 0.99 ? 0 : 0.05 * (noise2(x * 5, y * 7 + z * 9, 3) - 0.5);
    p.setXYZ(i, x, y + (y > 0.3 ? e : 0), z + Math.sign(z) * e);
  }
  return tint(g, hedgeShade);
}
const hedgeShade = (_x: number, y: number) => 0.36 + 0.5 * Math.min(1, y / 0.34);

/** Khóm lưỡi hổ: tám lá bản dựng đứng, mép vàng. */
function sansevieria(seed: number): BufferGeometry {
  const tmp = new Mb();
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + seed;
    const H = 0.5 + 0.35 * hash(seed, i, 71);
    const d = new Vector3(Math.cos(a), 0, Math.sin(a));
    const w = new Vector3(-d.z, 0, d.x).multiplyScalar(0.045);
    const p = (u: number, side_: number): V3 => {
      const o = 0.03 + (i % 3) * 0.05 + 0.13 * u * u;
      return [d.x * o + w.x * side_, u * H, d.z * o + w.z * side_];
    };
    const n: V3 = [d.x * 0.7, 0.7, d.z * 0.7];
    const dk: Rgb = [0.24, 0.42, 0.24];
    const yl: Rgb = [1, 1, 0.75];
    const v = [
      tmp.v(p(0, -0.7), n, [0, 0], mul(dk, 0.6)),
      tmp.v(p(0, 0.7), n, [0, 0], mul(yl, 0.45)),
      tmp.v(p(0.6, 1.1), n, [0, 0], yl),
      tmp.v(p(0.6, -1.1), n, [0, 0], dk),
      tmp.v(p(1, 0), n, [0, 0], yl),
    ];
    tmp.i.push(v[0], v[1], v[2], v[0], v[2], v[3], v[3], v[2], v[4]);
  }
  return tmp.geo();
}

/** Bồn granite vuông xen bồn dài thấp trồng hoa, dọc ranh vỉa hè và sân; chừa cổng và cửa bãi xe. */
function planters(s: Set3): void {
  const q = new Frame([0, 0, 0], [0, 1]);
  const gr = s.m.granite;
  const cube = (x: number, z: number, w = 1.5) => {
    const h = w / 2;
    gr.box(q, x - h + 0.05, x + h - 0.05, 0.06, 0.92, z - h + 0.05, z + h - 0.05, {
      b: 0.03,
      skip: "d",
    });
    s.m.black.box(q, x - h + 0.14, x + h - 0.14, 0, 0.07, z - h + 0.14, z + h - 0.14, {
      b: 0,
      skip: "td",
    });
    // Miệng bồn dày, lòng đất.
    for (const [a, b, c, d] of [
      [x - h, x + h, z - h, z - h + 0.14],
      [x - h, x + h, z + h - 0.14, z + h],
      [x - h, x - h + 0.14, z - h + 0.14, z + h - 0.14],
      [x + h - 0.14, x + h, z - h + 0.14, z + h - 0.14],
    ])
      gr.box(q, a, b, 0.92, 1.08, c, d, { b: 0.02 });
    s.m.soil.face2(q, x - h + 0.13, x + h - 0.13, 0.99, z - h + 0.13, z + h - 0.13);
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + 0.6;
      flowers(
        x + Math.cos(a) * h * 0.52,
        0.93,
        z + Math.sin(a) * h * 0.52,
        0.42,
        i + Math.round(x * 3),
        8,
      );
    }
  };
  const flowers = (x: number, y: number, z: number, k: number, seed: number, nb: number) => {
    const m = new Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new Matrix4().makeRotationY(seed))
      .multiply(new Matrix4().makeScale(k, k, k));
    const b = ((seed % 3) + 3) % 3;
    put(s, "leaf", `bush_${b}`, () => bush(b, { cards: 26, size: 0.55 }), m);
    if (nb && seed % 2 === 0) put(s, "bloom", `bloom_${b}`, () => bushBlooms(b, nb), m);
  };
  const box = (x0: number, x1: number, z: number, seed: number) => {
    s.m.black.box(q, x0, x1, 0.06, 0.62, z - 0.42, z + 0.42, {
      b: 0.02,
      skip: "d",
      c: [1.1, 0.95, 0.85],
    });
    gr.box(q, x0, x1, 0, 0.1, z - 0.5, z + 0.5, { b: 0.015, skip: "d" });
    s.m.soil.face2(q, x0 + 0.05, x1 - 0.05, 0.625, z - 0.37, z + 0.37);
    const n = Math.round((x1 - x0) / 0.62);
    for (let i = 0; i < n; i++)
      flowers(
        x0 + ((i + 0.5) * (x1 - x0)) / n,
        0.5,
        z + (i % 2 ? 0.1 : -0.1),
        0.72 + 0.14 * hash(i, seed, 3),
        seed + i,
        9,
      );
  };
  const Z = 6;
  cube(-4.95, Z, 1.6);
  cube(4.85, Z - 0.05, 1.3);
  for (const [i, x] of [-13.1, -21.2].entries()) {
    cube(x, Z, 1.6);
    box(x + 0.85, x + 7.3, Z, 20 + i * 9);
  }
  cube(-23.9, Z, 1.4);
  cube(18.7, Z, 1.4);
  box(19.45, 22.4, Z, 51);
  cube(23.2, Z, 1.4);
  // Mặt hông: vài bồn dọc tường.
  for (const z of [17, 22.6]) cube(23.4, z, 1.2);
}

/** Cổng xếp inox kéo gọn cạnh bồn hoa: các khung mắt cáo ép sát, tủ mô tơ đầu cổng. */
function gate(s: Set3): void {
  const q = new Frame([0, 0, 7.15], [0, 1]);
  const { metal, body, frame, paint } = s.m;
  const [x0, x1] = [4.35, 5.55];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * i) / (n - 1);
    for (const z of [-0.26, 0.26])
      metal.box(q, x - 0.02, x + 0.02, 0.1, 1.62, z - 0.025, z + 0.025, { b: 0.006, skip: "d" });
    for (const y of [0.22, 0.6, 1.0, 1.4, 1.6])
      metal.box(q, x - 0.015, x + 0.015, y - 0.015, y + 0.015, -0.24, 0.24, { b: 0, skip: "fk" });
    if (i % 2 === 0)
      for (const z of [-0.26, 0.26])
        frame.rod(q.pt(x - 0.02, 0.06, z), q.pt(x + 0.02, 0.06, z), 0.06, 8);
    if (i % 3 === 0)
      paint.box(q, x - 0.024, x + 0.024, 0.1, 0.26, 0.285, 0.29, {
        b: 0,
        skip: "k",
        c: lin("#e8a21c"),
      });
    if (i + 1 < n) {
      const e = (x1 - x0) / (n - 1);
      for (const z of [-0.26, 0.26])
        for (const y of [0.35, 0.85]) metal.rod(q.pt(x, y, z), q.pt(x + e, y + 0.5, z), 0.012, 4);
    }
  }
  body.box(q, 3.75, 4.28, 0.1, 1.66, -0.33, 0.33, { b: 0.04 });
  metal.box(q, 3.73, 4.3, 1.66, 1.72, -0.35, 0.35, { b: 0.02 });
  frame.box(q, 3.74, 3.76, 1.15, 1.55, -0.24, 0.24, { b: 0, skip: "r" });
  frame.box(q, 3.84, 4.19, 1.15, 1.5, 0.325, 0.34, { b: 0, skip: "k" });
  frame.box(q, 3.84, 4.19, 1.15, 1.5, -0.34, -0.325, { b: 0, skip: "f" });
  for (const x of [3.86, 4.17])
    for (const z of [-0.27, 0.27])
      frame.rod(q.pt(x - 0.04, 0.07, z), q.pt(x + 0.04, 0.07, z), 0.07, 10);
}

/** Bãi xe: vạch trắng mười ô rộng 1 m (x 6–16, z 6,4–8,4) và biển P xanh. */
function parking(s: Set3): void {
  const q = new Frame([0, 0, 0], [0, 1]);
  const c = lin("#f3f3ee");
  for (let i = 0; i <= 10; i++)
    s.m.paint.box(q, 6 + i - 0.04, 6 + i + 0.04, 0, 0.012, 6.4, 8.4, { b: 0, skip: "d", c });
  s.m.paint.box(q, 6.04, 15.96, 0, 0.0115, 8.32, 8.4, { b: 0, skip: "dlr", c });
  const p = new Frame([17, 0, 6.8], [0, -1]);
  s.m.metal.rod([17, 0, 6.8], [17, 2.45, 6.8], 0.04, 10);
  s.m.black.box(q, 16.85, 17.15, 0, 0.05, 6.65, 6.95, { b: 0.01, skip: "d" });
  const blue = lin("#1f5fa8");
  const plate = p.shift(0, 0, 0.05);
  s.m.paint.box(plate, -0.32, 0.32, 1.83, 2.47, 0, 0.03, { b: 0.012, c: lin("#ffffff") });
  s.m.paint.face(plate, -0.29, 0.29, 1.86, 2.44, 0.034, { c: blue });
}

export function cosobModel(): ModelSpec {
  winSeq = 0;
  const s: Set3 = {
    m: Object.fromEntries(Object.keys(MT).map((k) => [k, new Mb()])) as Record<Key, Mb>,
    plain: new Mb(),
    inst: new Map(),
  };
  podium(s);
  tower(s);
  dressing(s);
  const { pave, red, yard } = site(s);
  s.m.wall.add(refine(s.plain.geo(), (_x, y) => (y < 23 ? 1.1 : 1.8)));
  // Vân tường phủ 3 m, không lộ ô lặp.
  const t = s.m.wall.t;
  for (let i = 0; i < t.length; i++) t[i] *= 0.33;

  const geos = new Map<Key, BufferGeometry>();
  for (const k of Object.keys(MT) as Key[]) if (!s.m[k].empty) geos.set(k, s.m[k].geo());
  geos.set("pave", pave);
  geos.set("red", red);
  geos.set("yard", yard);
  // Chữ, lá, kính trong không chắn sáng (lá đã có bóng riêng ở màu đỉnh).
  const skipOcc = new Set<Key>([
    "clear",
    "leaf",
    "young",
    "bloom",
    "blade",
    "pave",
    "red",
    "yard",
    "rail",
  ]);
  const occ = new Occluder([...geos].filter(([k]) => !skipOcc.has(k)).map(([, g]) => g));
  const noAo = new Set<Key>([
    "frame",
    "rail",
    "hedge",
    "glass",
    "lit",
    "clear",
    "lamp",
    "leaf",
    "young",
    "bloom",
    "blade",
    "flag",
    "letters",
    "ueh",
  ]);
  const parts: Part[] = [];
  for (const [k, g] of geos) {
    if (!noAo.has(k))
      bakeAo(g, occ, {
        far: 2.4,
        floor: 0.42,
        ground: ["pave", "red", "yard"].includes(k) ? null : 0,
        pow: 1,
      });
    if (k === "wall") {
      // Tường hồi và mặt sau phẳng: chỉ giữ một phần bóng tiếp xúc để không lộ lưới.
      const [n, c] = [g.getAttribute("normal"), g.getAttribute("color")];
      for (let i = 0; i < n.count; i++)
        if (n.getX(i) < -0.9 || n.getZ(i) > 0.9)
          c.setXYZ(
            i,
            1 - (1 - c.getX(i)) * 0.4,
            1 - (1 - c.getY(i)) * 0.4,
            1 - (1 - c.getZ(i)) * 0.4,
          );
      tint(g, (x, y, z, ny) => {
        // Vệt mưa dọc rất nhẹ, chân tường sẫm.
        if (ny > 0.7) return 0.93;
        const st = fbm((x - z) * 1.1, y * 0.07, 6, 3) - 0.5;
        const lo = Math.max(0, 1 - y / 1.2);
        const c = 1 - 0.07 * Math.max(0, st + 0.12) - 0.1 * lo * lo;
        return [c, c * 0.998, c * 0.99];
      });
    }
    parts.push({ name: `cb_${k}`, geometry: g, material: MT[k] });
  }
  for (const [id, e] of s.inst)
    parts.push({ name: `cb_${id}`, geometry: e.g, material: MT[e.k], instances: e.at });
  // Chữ P của biển bãi xe.
  parts.push({
    name: "cb_sign_p",
    geometry: rect(-0.2, 1.93, 0.4, 0.44, 0.04).applyMatrix4(
      new Frame([17, 0, 6.8], [0, -1]).matrix(0, 0, 0.05),
    ),
    material: M.signP,
  });
  return { name: "coso-b", maxTriangles: 160_000, roots: [{ name: "coso-b", parts }] };
}
