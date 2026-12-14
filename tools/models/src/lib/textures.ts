// Texture tự sinh lúc build (PNG qua pngjs), không tải ảnh ngoài.
// Chữ vẽ bằng bộ glyph khối chữ nén (gần dáng Barlow Condensed in hoa), lấy mẫu 4×4 mỗi điểm
// ảnh để mép mịn; nhãn QR vẽ từ ma trận của thư viện qrcode, đủ nét khi máy đẩy sát.
import { PNG } from "pngjs";
import QRCode from "qrcode";
import type { Tex } from "../gltf.ts";

type RGBA = [number, number, number, number];

export function hexRgb(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Vẽ ảnh theo hàm điểm ảnh (giá trị 0–255). */
export function makePng(
  name: string,
  w: number,
  h: number,
  px: (x: number, y: number) => RGBA,
): Tex {
  const png = new PNG({ width: w, height: h });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = px(x, y);
      const i = (y * w + x) * 4;
      png.data[i] = r;
      png.data[i + 1] = g;
      png.data[i + 2] = b;
      png.data[i + 3] = a;
    }
  }
  return { name, png: new Uint8Array(PNG.sync.write(png)) };
}

/** Nhiễu giá trị lặp liền (tileable), tất định theo hạt giống. */
function valueNoise(seed: number, cells: number): (u: number, v: number) => number {
  const grid: number[] = [];
  let s = seed >>> 0;
  for (let i = 0; i < cells * cells; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    grid.push(s / 2 ** 32);
  }
  const at = (i: number, j: number) =>
    grid[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (u, v) => {
    const x = u * cells;
    const y = v * cells;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const a = at(i, j) + (at(i + 1, j) - at(i, j)) * fx;
    const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Texture nhám/kim loại glTF (G = nhám, B = kim loại) có vân rất nhẹ, để sơn và nhựa không phẳng lì. */
export function grainRoughness(
  name: string,
  opts: { base: number; amp: number; metal: number; seed: number; size?: number; streak?: number },
): Tex {
  const size = opts.size ?? 256;
  const n1 = valueNoise(opts.seed, 8);
  const n2 = valueNoise(opts.seed + 7, 32);
  const n3 = valueNoise(opts.seed + 13, 96);
  return makePng(name, size, size, (x, y) => {
    const u = x / size;
    // Vân xước theo một chiều (nhôm xước) khi streak > 1: kéo dài nhiễu theo trục u.
    const v = (y / size) * (opts.streak ?? 1);
    const n = 0.5 * n1(u, v) + 0.33 * n2(u, v) + 0.17 * n3(u, v);
    const r = Math.max(0, Math.min(1, opts.base + (n - 0.5) * 2 * opts.amp));
    return [255, Math.round(r * 255), Math.round(opts.metal * 255), 255];
  });
}

/** Gân lốp: ảnh pháp tuyến các rãnh chéo chạy quanh vòng lốp (u theo chu vi, v theo bề ngang). */
export function treadNormal(name: string): Tex {
  const w = 512;
  const h = 64;
  return makePng(name, w, h, (x, y) => {
    const u = x / w;
    const v = y / h;
    // Rãnh hình chữ V lặp 48 lần quanh chu vi.
    const phase = (u * 48 + Math.abs(v - 0.5) * 1.6) % 1;
    const d = Math.sin(phase * Math.PI * 2) * 0.55;
    const nx = Math.round((0.5 + 0.5 * d) * 255);
    return [nx, 128, 255, 255];
  });
}

// --- Chữ khối nén đậm (gần Barlow Condensed 700 in hoa): lưới 5 × 9 ô, nét dày 1,7 ô. ---
// Mỗi glyph là các đa giác (danh sách đỉnh theo ô lưới, gốc trên trái).
type Poly = [number, number][];
const T = 1.7;
const rect = (x: number, y: number, w: number, h: number): Poly => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
const GLYPHS: Record<string, Poly[]> = {
  U: [rect(0, 0, T, 7.4), rect(5 - T, 0, T, 7.4), rect(0, 9 - T, 5, T), rect(0.4, 7.2, 4.2, 1.4)],
  E: [rect(0, 0, T, 9), rect(0, 0, 5, T), rect(0, 3.7, 4.3, 1.6), rect(0, 9 - T, 5, T)],
  H: [rect(0, 0, T, 9), rect(5 - T, 0, T, 9), rect(0, 3.7, 5, 1.6)],
  N: [
    rect(0, 0, T, 9),
    rect(5 - T, 0, T, 9),
    [
      [0.2, 0],
      [T + 0.5, 0],
      [4.8, 9],
      [5 - T - 0.5, 9],
    ],
  ],
  "0": [rect(0, 0, T, 9), rect(5 - T, 0, T, 9), rect(0, 0, 5, T), rect(0, 9 - T, 5, T)],
  "5": [
    rect(0, 0, 5, T),
    rect(0, 0, T, 5),
    rect(0, 3.6, 5, T),
    rect(5 - T, 3.6, T, 5.4),
    rect(0, 9 - T, 5, T),
  ],
  // Các chữ số còn lại (mã xe theo dữ liệu nạp, story 14.10): cùng nét, cùng vạch giữa như "5".
  "1": [rect(2.6, 0, T, 9), rect(1.1, 0, 1.6, T), rect(0.9, 9 - T, 4.1, T)],
  "2": [
    rect(0, 0, 5, T),
    rect(5 - T, 0, T, 5.3),
    rect(0, 3.6, 5, T),
    rect(0, 3.6, T, 5.4),
    rect(0, 9 - T, 5, T),
  ],
  "3": [rect(0, 0, 5, T), rect(5 - T, 0, T, 9), rect(0.8, 3.6, 4.2, T), rect(0, 9 - T, 5, T)],
  "4": [rect(0, 0, T, 5.3), rect(0, 3.6, 5, T), rect(5 - T, 0, T, 9)],
  "6": [
    rect(0, 0, 5, T),
    rect(0, 0, T, 9),
    rect(0, 3.6, 5, T),
    rect(5 - T, 3.6, T, 5.4),
    rect(0, 9 - T, 5, T),
  ],
  "7": [rect(0, 0, 5, T), rect(5 - T, 0, T, 9)],
  "8": [
    rect(0, 0, T, 9),
    rect(5 - T, 0, T, 9),
    rect(0, 0, 5, T),
    rect(0, 3.6, 5, T),
    rect(0, 9 - T, 5, T),
  ],
  "9": [
    rect(0, 0, 5, T),
    rect(0, 0, T, 5.3),
    rect(5 - T, 0, T, 9),
    rect(0, 3.6, 5, T),
    rect(0, 9 - T, 5, T),
  ],
  "-": [rect(0.5, 3.75, 4, 1.5)],
  " ": [],
  D: [rect(0, 0, T, 9), rect(0, 0, 4.1, T), rect(0, 9 - T, 4.1, T), rect(5 - T, 1.1, T, 6.8)],
  A: [
    [
      [0, 9],
      [1.65, 0],
      [3.0, 0],
      [T + 0.1, 9],
    ],
    [
      [5, 9],
      [3.35, 0],
      [2.0, 0],
      [5 - T - 0.1, 9],
    ],
    rect(1.2, 5.3, 2.6, 1.4),
  ],
  I: [rect(2.5 - T / 2, 0, T, 9)],
  O: [rect(0, 0, T, 9), rect(5 - T, 0, T, 9), rect(0, 0, 5, T), rect(0, 9 - T, 5, T)],
  C: [rect(0, 0, T, 9), rect(0, 0, 5, T), rect(0, 9 - T, 5, T)],
  K: [
    rect(0, 0, T, 9),
    [
      [1.5, 4.3],
      [3.3, 0],
      [5, 0],
      [2.8, 5.3],
    ],
    [
      [1.8, 4.1],
      [3.2, 3.5],
      [5, 9],
      [3.3, 9],
    ],
  ],
  T: [rect(0, 0, 5, T), rect(2.5 - T / 2, 0, T, 9)],
};
// Chữ có dấu: chữ gốc cộng nét dấu (nằm ngoài khung 5 × 9: trên tới −3,4, dưới tới 11,2).
GLYPHS.Đ = [...GLYPHS.D, rect(-0.7, 3.8, 3.1, 1.4)];
GLYPHS.Ạ = [...GLYPHS.A, rect(1.85, 9.8, 1.3, 1.3)];
GLYPHS.Ọ = [...GLYPHS.O, rect(1.85, 9.8, 1.3, 1.3)];
GLYPHS.Ế = [
  ...GLYPHS.E,
  [
    [0.9, -0.5],
    [2.4, -2.1],
    [3.9, -0.5],
    [3.0, -0.5],
    [2.4, -1.2],
    [1.8, -0.5],
  ],
  [
    [3.5, -2.0],
    [4.7, -3.4],
    [5.4, -2.9],
    [4.2, -1.6],
  ],
];

function inPoly(poly: Poly, x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Ô có thuộc chữ không (tọa độ theo ô lưới, gốc trên trái). */
function inGlyph(ch: string, gx: number, gy: number): boolean {
  if (gx < -0.8 || gx > 5.5 || gy < -3.5 || gy > 11.3) return false;
  return (GLYPHS[ch] ?? []).some((p) => inPoly(p, gx, gy));
}

/** Độ phủ của chuỗi chữ tại điểm (px, py) trong khung chữ (đơn vị ô lưới, khoảng chữ 1,4 ô). */
function textCoverage(text: string, gx: number, gy: number): boolean {
  const advance = 6.4;
  const i = Math.floor(gx / advance);
  if (i < 0 || i >= text.length) return false;
  return inGlyph(text[i], gx - i * advance, gy);
}

/** Báo lỗi ngay khi chuỗi có ký tự chưa có glyph (nếu không, chữ đó thành ô trống mà không ai biết). */
function assertGlyphs(text: string): void {
  for (const ch of text)
    if (!(ch in GLYPHS)) throw new Error(`Bộ chữ khối thiếu ký tự "${ch}" (trong "${text}")`);
}

export function textWidthCells(text: string): number {
  assertGlyphs(text);
  return text.length * 6.4 - 1.4;
}

/** Nhãn dán QR trên hộp pin: nền trắng ngà bo góc, mã QR, mã xe chữ khối bên dưới. */
export async function qrLabel(
  name: string,
  payload: string,
  code: string,
  ink: string,
  card: string,
): Promise<Tex> {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const W = 1024;
  const H = 1408;
  const quiet = 4;
  const cell = Math.floor(W / (n + quiet * 2));
  const qrPx = cell * (n + quiet * 2);
  const ox = Math.floor((W - qrPx) / 2);
  const inkRgb = hexRgb(ink);
  const cardRgb = hexRgb(card);
  // Chữ mã xe: cao 9 ô, căn giữa dưới mã QR.
  const textCells = textWidthCells(code);
  const unit = Math.floor((W * 0.62) / textCells);
  const tx = Math.floor((W - textCells * unit) / 2);
  const ty = qrPx + Math.floor((H - qrPx - 9 * unit) / 2);
  const radius = 64;
  const inRounded = (x: number, y: number) => {
    const cx = Math.min(Math.max(x, radius), W - radius);
    const cy = Math.min(Math.max(y, radius), H - radius);
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
  };
  return makePng(name, W, H, (x, y) => {
    if (!inRounded(x, y)) return [cardRgb[0], cardRgb[1], cardRgb[2], 0];
    const qx = Math.floor((x - ox) / cell) - quiet;
    const qy = Math.floor(y / cell) - quiet;
    if (y < qrPx && qx >= 0 && qy >= 0 && qx < n && qy < n && qr.modules.get(qy, qx)) {
      return [inkRgb[0], inkRgb[1], inkRgb[2], 255];
    }
    // Chữ khối: lấy mẫu 4×4 cho mép mịn.
    let hit = 0;
    for (let sy = 0; sy < 4; sy++) {
      for (let sx = 0; sx < 4; sx++) {
        const gx = (x + (sx + 0.5) / 4 - tx) / unit;
        const gy = (y + (sy + 0.5) / 4 - ty) / unit;
        if (textCoverage(code, gx, gy)) hit++;
      }
    }
    const t = hit / 16;
    return [
      Math.round(cardRgb[0] + (inkRgb[0] - cardRgb[0]) * t),
      Math.round(cardRgb[1] + (inkRgb[1] - cardRgb[1]) * t),
      Math.round(cardRgb[2] + (inkRgb[2] - cardRgb[2]) * t),
      255,
    ];
  });
}

/** Chữ đơn màu trên nền trong suốt (dùng làm decal: chữ UEH trên thân xe, quảng trường). */
export function wordDecal(name: string, text: string, color: string, height = 256): Tex {
  const cells = textWidthCells(text);
  const pad = 0.6;
  const unit = height / (9 + pad * 2);
  const W = Math.ceil((cells + pad * 2) * unit);
  const rgb = hexRgb(color);
  return makePng(name, W, height, (x, y) => {
    let hit = 0;
    for (let sy = 0; sy < 4; sy++) {
      for (let sx = 0; sx < 4; sx++) {
        const gx = (x + (sx + 0.5) / 4) / unit - pad;
        const gy = (y + (sy + 0.5) / 4) / unit - pad;
        if (textCoverage(text, gx, gy)) hit++;
      }
    }
    return [rgb[0], rgb[1], rgb[2], Math.round((hit / 16) * 255)];
  });
}

/** Nan hoa xe đạp vẽ lên đĩa trong suốt (u, v là tọa độ phẳng của đĩa bánh). */
export function spokes(name: string, color: string, count = 32): Tex {
  const S = 512;
  const rgb = hexRgb(color);
  const c = S / 2;
  return makePng(name, S, S, (x, y) => {
    const dx = x + 0.5 - c;
    const dy = y + 0.5 - c;
    const r = Math.hypot(dx, dy) / c;
    if (r > 0.97 || r < 0.08) return [rgb[0], rgb[1], rgb[2], 0];
    const a = Math.atan2(dy, dx);
    // Nan hoa đan chéo: hai họ tia lệch góc, mỗi tia mảnh 1,4 px ở vành.
    let alpha = 0;
    for (const twist of [0.18, -0.18]) {
      const k = ((a + twist * (1 - r)) * count) / (2 * Math.PI);
      const d = Math.abs(k - Math.round(k)) * ((2 * Math.PI * r * c) / count);
      alpha = Math.max(alpha, Math.max(0, 1 - d / 1.1));
    }
    return [rgb[0], rgb[1], rgb[2], Math.round(alpha * 255)];
  });
}

/** Xích: dải mắt xích lặp theo chiều u (dán quanh hình xích). */
export function chain(name: string, color: string): Tex {
  const W = 512;
  const H = 32;
  const rgb = hexRgb(color);
  return makePng(name, W, H, (x, y) => {
    const u = (x / W) * 64;
    const f = u - Math.floor(u);
    const v = Math.abs(y / H - 0.5) * 2;
    const link = f < 0.55 ? v < 0.85 : v < 0.45;
    const shade = link ? 1 - v * 0.35 : 0;
    return [
      Math.round(rgb[0] * (0.6 + 0.4 * shade)),
      Math.round(rgb[1] * (0.6 + 0.4 * shade)),
      Math.round(rgb[2] * (0.6 + 0.4 * shade)),
      link ? 255 : 0,
    ];
  });
}

/**
 * Texture màu lặp liền cho mặt đất: nền `color` có vân lốm đốm (nhựa đường, cỏ) hoặc mạch lát (vỉa hè).
 * `amp` là biên độ sáng tối (0–1), `cells` là số ô nhiễu trên một cạnh, `joints` là số viên lát mỗi cạnh.
 */
export function surfaceTexture(
  name: string,
  color: string,
  o: { amp: number; cells: number; seed: number; size?: number; joints?: number; fine?: number },
): Tex {
  const size = o.size ?? 256;
  const [r, g, b] = hexRgb(color);
  const coarse = valueNoise(o.seed, o.cells);
  const fine = valueNoise(o.seed + 17, o.fine ?? o.cells * 6);
  return makePng(name, size, size, (x, y) => {
    const u = x / size;
    const v = y / size;
    let k = 1 + o.amp * ((coarse(u, v) - 0.5) * 1.2 + (fine(u, v) - 0.5) * 0.8);
    if (o.joints) {
      const fu = (u * o.joints) % 1;
      const fv = (v * o.joints) % 1;
      const edge = Math.min(fu, 1 - fu, fv, 1 - fv);
      if (edge < 0.035) k *= 0.86;
    }
    const c = (ch: number) => Math.max(0, Math.min(255, Math.round(ch * k)));
    return [c(r), c(g), c(b), 255];
  });
}

/** Hàng chữ biển tên (có dấu tiếng Việt): chữ màu `color` trên nền trong suốt, chừa chỗ cho dấu trên dưới. */
export function signDecal(name: string, text: string, color: string, height = 256): Tex {
  const top = 3.8;
  const bottom = 11.6;
  const pad = 0.5;
  const unit = height / (top + bottom + pad * 2);
  const W = Math.ceil((textWidthCells(text) + 1.4 + pad * 2) * unit);
  const rgb = hexRgb(color);
  return makePng(name, W, height, (x, y) => {
    let hit = 0;
    for (let sy = 0; sy < 4; sy++) {
      for (let sx = 0; sx < 4; sx++) {
        const gx = (x + (sx + 0.5) / 4) / unit - pad - 0.7;
        const gy = (y + (sy + 0.5) / 4) / unit - pad - top;
        if (textCoverage(text, gx, gy)) hit++;
      }
    }
    return [rgb[0], rgb[1], rgb[2], Math.round((hit / 16) * 255)];
  });
}

/**
 * Thẻ lá (alpha cắt) cho tán cây: 22 lá thuôn nhọn xếp chồng ngẫu nhiên, gân giữa sẫm, sáng dần về đầu lá.
 * `flowers` thêm chùm hoa (phượng vĩ). Màu là màu thật của lá; vật liệu để trắng, sắc từng cây đi qua màu
 * riêng của bản vẽ.
 */
export function leafCard(
  name: string,
  o: { seed: number; dark: string; light: string; flowers?: string; size?: number },
): Tex {
  const size = o.size ?? 256;
  let st = o.seed >>> 0;
  const rnd = () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 2 ** 32;
  };
  const dark = hexRgb(o.dark);
  const light = hexRgb(o.light);
  type Leaf = {
    x: number;
    y: number;
    a: number;
    len: number;
    w: number;
    tone: number;
    flower: boolean;
  };
  const leaves: Leaf[] = [];
  for (let i = 0; i < 22; i++) {
    // Lá tụ về giữa thẻ để mép thẻ trong suốt (không lộ đường cắt vuông).
    const r = 0.36 * Math.sqrt(rnd());
    const t = rnd() * Math.PI * 2;
    leaves.push({
      x: 0.5 + Math.cos(t) * r,
      y: 0.5 + Math.sin(t) * r,
      a: rnd() * Math.PI * 2,
      len: 0.2 + rnd() * 0.12,
      w: 0.055 + rnd() * 0.03,
      tone: rnd(),
      flower: !!o.flowers && rnd() < 0.3,
    });
  }
  const flower = o.flowers ? hexRgb(o.flowers) : light;
  const sample = (u: number, v: number): RGBA | null => {
    // Lá vẽ sau nằm trên: duyệt ngược để lấy lá trên cùng.
    for (let i = leaves.length - 1; i >= 0; i--) {
      const l = leaves[i];
      const dx = u - l.x;
      const dy = v - l.y;
      const ca = Math.cos(l.a);
      const sa = Math.sin(l.a);
      const along = dx * ca + dy * sa; // từ cuống (−len/2) tới đầu lá (+len/2)
      const across = -dx * sa + dy * ca;
      const t = along / l.len + 0.5;
      if (t < 0 || t > 1) continue;
      if (l.flower) {
        // Chùm hoa: cụm tròn đỏ cam có tâm vàng.
        const d = Math.hypot(along, across) / (l.len * 0.42);
        if (d > 1) continue;
        const k = 0.75 + 0.25 * (1 - d);
        return [flower[0] * k, flower[1] * k * (d < 0.25 ? 1.25 : 1), flower[2] * k, 255];
      }
      const half = l.w * Math.sin(Math.PI * t) ** 0.75;
      if (Math.abs(across) > half) continue;
      const rib = Math.abs(across) < half * 0.12 ? 0.8 : 1;
      const k = (0.7 + 0.3 * t) * rib * (0.88 + 0.12 * (1 - Math.abs(across) / half));
      const mix = (a: number, b: number) => (a + (b - a) * l.tone) * k;
      return [mix(dark[0], light[0]), mix(dark[1], light[1]), mix(dark[2], light[2]), 255];
    }
    return null;
  };
  return makePng(name, size, size, (x, y) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let sy = 0; sy < 2; sy++) {
      for (let sx = 0; sx < 2; sx++) {
        const c = sample((x + (sx + 0.5) / 2) / size, (y + (sy + 0.5) / 2) / size);
        if (!c) continue;
        r += c[0];
        g += c[1];
        b += c[2];
        a += 1;
      }
    }
    if (!a) return [0, 0, 0, 0];
    return [Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round((a / 4) * 255)];
  });
}

/**
 * Mặt kính: lưới `cols` × `rows` ô, mỗi ô lệch sáng ±10% (kính phản chiếu không bao giờ đều màu), viền ô
 * sẫm mảnh. Màu thật đặt ở vật liệu; texture là hệ số nhân quanh 1.
 */
export function glassPanes(
  name: string,
  o: { cols: number; rows: number; seed: number; size?: number },
): Tex {
  const size = o.size ?? 256;
  let st = o.seed >>> 0;
  const rnd = () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 2 ** 32;
  };
  const tone = Array.from({ length: o.cols * o.rows }, () => 0.86 + rnd() * 0.2);
  return makePng(name, size, size, (x, y) => {
    const u = (x / size) * o.cols;
    const v = (y / size) * o.rows;
    const fu = u % 1;
    const fv = v % 1;
    // Nửa trên ô sáng hơn (phản chiếu trời), nửa dưới sẫm hơn (phản chiếu đất).
    let k = tone[Math.floor(v) * o.cols + Math.floor(u)] * (0.92 + 0.12 * (1 - fv));
    if (Math.min(fu, 1 - fu) < 0.02 || Math.min(fv, 1 - fv) < 0.015) k *= 0.55;
    const c = Math.max(0, Math.min(255, Math.round(232 * k)));
    return [c, c, c, 255];
  });
}

/** Hệ số sáng tất định theo ô (i, j), trong khoảng 1 ± amp. */
function cellTone(i: number, j: number, seed: number, amp: number): number {
  let h =
    (Math.imul(i + 1013, 73856093) ^ Math.imul(j + 7919, 19349663) ^ Math.imul(seed, 83492791)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return 1 + ((h / 2 ** 32) * 2 - 1) * amp;
}

/**
 * Gạch lát hoa văn bát giác (lặp liền), như vỉa hè và quảng trường Cơ sở N: `cells` × `cells` viên bát giác
 * màu `base` lệch sắc từng viên, viên vuông nhỏ màu `insert` ghép ở bốn góc, mạch `joint` mảnh; viền đá
 * `border` dọc mép ảnh, nên khi lặp thành ô lát có khung đá xám. Màu nướng vào ảnh, vật liệu để trắng.
 * Nhiễu lượng tử hóa vài mức cho PNG nén gọn.
 */
export function octagonPaver(
  name: string,
  o: {
    base: string;
    insert: string;
    joint: string;
    border: string;
    cells: number;
    /** Bề rộng viền đá mỗi mép, tính theo bề rộng ảnh. */
    borderW: number;
    seed: number;
    size?: number;
  },
): Tex {
  const size = o.size ?? 256;
  const base = hexRgb(o.base);
  const ins = hexRgb(o.insert);
  const jnt = hexRgb(o.joint);
  const brd = hexRgb(o.border);
  const grain = valueNoise(o.seed + 5, 32);
  const cut = 1 - (1 - 1 / (1 + Math.SQRT2)) / 2; // đường vát góc: dx + dy = cut
  const jw = 0.03;
  const sample = (u: number, v: number): [number, number, number] => {
    const g = 0.95 + 0.1 * Math.round(grain(u, v) * 3) * 0.333;
    const e = Math.min(u, 1 - u, v, 1 - v);
    if (e < o.borderW) {
      // Đá viền: hạt lốm đốm; mạch tối ở mép trong và giữa hai ô (mép ảnh).
      const k = (e > o.borderW - 0.006 || e < 0.003 ? 0.78 : 1) * g;
      return [brd[0] * k, brd[1] * k, brd[2] * k];
    }
    const span = 1 - 2 * o.borderW;
    const x = ((u - o.borderW) / span) * o.cells;
    const y = ((v - o.borderW) / span) * o.cells;
    const i = Math.min(o.cells - 1, Math.floor(x));
    const j = Math.min(o.cells - 1, Math.floor(y));
    const dx = Math.abs(x - i - 0.5);
    const dy = Math.abs(y - j - 0.5);
    const toEdge = Math.min(0.5 - dx, 0.5 - dy, Math.abs(dx + dy - cut) / Math.SQRT2);
    if (toEdge < jw) return [jnt[0] * g, jnt[1] * g, jnt[2] * g];
    if (dx + dy > cut) {
      // Viên vuông nhỏ ở góc: thuộc ô góc chung, lấy sắc theo góc đó.
      const k =
        cellTone(i + (x - i > 0.5 ? 1 : 0), j + (y - j > 0.5 ? 1 : 0), o.seed + 1, 0.05) * g;
      return [ins[0] * k, ins[1] * k, ins[2] * k];
    }
    const k = cellTone(i, j, o.seed, 0.045) * g;
    return [base[0] * k, base[1] * k, base[2] * k];
  };
  return makePng(name, size, size, (px, py) => {
    let r = 0;
    let gg = 0;
    let b = 0;
    for (let sy = 0; sy < 2; sy++)
      for (let sx = 0; sx < 2; sx++) {
        const c = sample((px + (sx + 0.5) / 2) / size, (py + (sy + 0.5) / 2) / size);
        r += c[0];
        gg += c[1];
        b += c[2];
      }
    const q = (c: number) => Math.max(0, Math.min(255, Math.round(c / 4)));
    return [q(r), q(gg), q(b), 255];
  });
}

/**
 * Pin mặt trời nhìn từ trên: `cols` × `rows` tấm, mỗi tấm xanh sẫm lệch sắc nhẹ, lưới ô pin mảnh, khung nhôm
 * sáng quanh tấm. Màu nướng vào ảnh.
 */
export function solarPanels(name: string, o: { cols: number; rows: number; size?: number }): Tex {
  const size = o.size ?? 128;
  return makePng(name, size, size, (x, y) => {
    const u = ((x + 0.5) / size) * o.cols;
    const v = ((y + 0.5) / size) * o.rows;
    const fu = u % 1;
    const fv = v % 1;
    if (Math.min(fu, 1 - fu) < 0.035 || Math.min(fv, 1 - fv) < 0.02) return [196, 202, 208, 255];
    const k = cellTone(Math.floor(u), Math.floor(v), 41, 0.06);
    // Ô pin: 6 × 10 ô mỗi tấm, đường chia sáng hơn nền một chút.
    const cu = (fu * 6) % 1;
    const cv = (fv * 10) % 1;
    const line = Math.min(cu, 1 - cu) < 0.06 || Math.min(cv, 1 - cv) < 0.06 ? 1.35 : 1;
    return [Math.round(34 * k * line), Math.round(52 * k * line), Math.round(86 * k * line), 255];
  });
}

/**
 * Thẻ chùm hoa (alpha cắt) cho bụi hoa: 9–12 chùm tròn, mỗi chùm nhiều bông năm cánh trắng ngà có nhụy sẫm
 * hơn. Màu thật của từng bụi (đỏ cam, vàng, hồng sen) đi qua màu riêng của bản vẽ nhân vào.
 */
export function blossomCard(name: string, o: { seed: number; size?: number }): Tex {
  const size = o.size ?? 128;
  let st = o.seed >>> 0;
  const rnd = () => {
    st = (st * 1664525 + 1013904223) >>> 0;
    return st / 2 ** 32;
  };
  type Bloom = { x: number; y: number; r: number; a: number; k: number };
  const blooms: Bloom[] = [];
  const clusters = 15 + Math.floor(rnd() * 4);
  for (let c = 0; c < clusters; c++) {
    const rr = 0.32 * Math.sqrt(rnd());
    const t = rnd() * Math.PI * 2;
    const cx = 0.5 + Math.cos(t) * rr;
    const cy = 0.5 + Math.sin(t) * rr;
    for (let i = 0; i < 11; i++) {
      const d = 0.085 * Math.sqrt(rnd());
      const a = rnd() * Math.PI * 2;
      blooms.push({
        x: cx + Math.cos(a) * d,
        y: cy + Math.sin(a) * d,
        r: 0.032 + rnd() * 0.02,
        a: rnd() * Math.PI,
        k: 0.78 + rnd() * 0.22,
      });
    }
  }
  const sample = (u: number, v: number): RGBA | null => {
    for (let i = blooms.length - 1; i >= 0; i--) {
      const b = blooms[i];
      const dx = u - b.x;
      const dy = v - b.y;
      const d = Math.hypot(dx, dy) / b.r;
      if (d > 1) continue;
      // Năm cánh: bán kính cánh dao động theo góc.
      const petal = 0.62 + 0.38 * Math.abs(Math.cos(((Math.atan2(dy, dx) + b.a) * 5) / 2));
      if (d > petal) continue;
      const k = b.k * (d < 0.22 ? 0.72 : 0.9 + 0.1 * (1 - d));
      return [244 * k, 238 * k, 230 * k, 255];
    }
    return null;
  };
  return makePng(name, size, size, (x, y) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let sy = 0; sy < 2; sy++)
      for (let sx = 0; sx < 2; sx++) {
        const c = sample((x + (sx + 0.5) / 2) / size, (y + (sy + 0.5) / 2) / size);
        if (!c) continue;
        r += c[0];
        g += c[1];
        b += c[2];
        a += 1;
      }
    if (!a) return [0, 0, 0, 0];
    return [Math.round(r / a), Math.round(g / a), Math.round(b / a), Math.round((a / 4) * 255)];
  });
}

/** Mặt nhà dân, chung cư nhìn từ xa: một ô là một cửa sổ của một tầng, tường sáng, kính sẫm. */
export function windowWall(name: string, wall: string, glass: string, size = 128): Tex {
  const w = hexRgb(wall);
  const g = hexRgb(glass);
  return makePng(name, size, size, (x, y) => {
    const u = x / size;
    const v = y / size;
    const inWin = u > 0.14 && u < 0.86 && v > 0.26 && v < 0.78;
    if (!inWin) {
      const k = v > 0.8 && v < 0.86 ? 0.9 : 1; // gờ sàn
      return [w[0] * k, w[1] * k, w[2] * k, 255];
    }
    const k = 0.85 + 0.3 * (1 - (v - 0.26) / 0.52) + (Math.abs(u - 0.5) < 0.015 ? -0.25 : 0);
    return [g[0] * k, g[1] * k, g[2] * k, 255];
  });
}
