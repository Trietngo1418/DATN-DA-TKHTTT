// Texture riêng của ký túc xá Green Living Hub, vẽ bằng code (không tải ảnh ngoài).
// Song lan can, song chắn cửa, đá marble đen vân trắng, ván gỗ composite, cục nóng điều hòa.
import type { Tex } from "../gltf.ts";
import { hexRgb, makePng } from "../lib/textures.ts";

/**
 * Lan can song đứng: khung trên (tay vịn) và khung dưới, song tròn đều; ngoài song là trong suốt (alpha cắt).
 * `bars` là số song trên một lần lặp texture; cao texture là cả chiều cao lan can.
 */
export function railBars(
  name: string,
  color: string,
  o: { bars: number; top?: number; bottom?: number; mid?: number; w?: number; h?: number },
): Tex {
  const W = o.w ?? 256;
  const H = o.h ?? 128;
  const [r, g, b] = hexRgb(color);
  const top = o.top ?? 0.07;
  const bottom = o.bottom ?? 0.05;
  const barW = 0.22; // phần của một chu kỳ song
  return makePng(name, W, H, (x, y) => {
    const v = (y + 0.5) / H;
    const u = (((x + 0.5) / W) * o.bars) % 1;
    const rail = v < top || v > 1 - bottom || (o.mid !== undefined && Math.abs(v - o.mid) < 0.025);
    const bar = Math.abs(u - 0.5) < barW / 2;
    if (!rail && !bar) return [0, 0, 0, 0];
    // Song tròn: sáng ở giữa, sẫm ở mép.
    const k = rail
      ? v < top
        ? 1.15 - (v / top) * 0.35
        : 0.9
      : 0.75 + 0.45 * (1 - Math.abs(u - 0.5) / (barW / 2));
    return [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k), 255];
  });
}

/**
 * Song chắn cửa sổ (cánh đông bắc, khối tây nam): song đứng xám đậm dày, một thanh ngang chia hai nửa trên
 * dưới; sau song là kính tối. Không trong suốt: một tấm phủ cả ô cửa.
 */
export function grilleWindow(
  name: string,
  o: { bars: number; glass: string; bar: string; size?: number },
): Tex {
  const S = o.size ?? 256;
  const g = hexRgb(o.glass);
  const b = hexRgb(o.bar);
  return makePng(name, S, S, (x, y) => {
    const u = (x + 0.5) / S;
    const v = (y + 0.5) / S;
    const frame = u < 0.03 || u > 0.97 || v < 0.03 || v > 0.97 || Math.abs(v - 0.55) < 0.018;
    const bu = (u * o.bars) % 1;
    const bar = Math.abs(bu - 0.5) < 0.16;
    if (frame || bar) {
      const k = frame ? 0.85 : 0.75 + 0.35 * (1 - Math.abs(bu - 0.5) / 0.16);
      return [b[0] * k, b[1] * k, b[2] * k, 255];
    }
    // Kính phía sau: trên sáng (phản chiếu trời), dưới tối; chia đôi khung đứng.
    const mull = Math.abs(u - 0.5) < 0.012;
    const k = mull ? 0.5 : 0.75 + 0.5 * (1 - v);
    return [g[0] * k, g[1] * k, g[2] * k, 255];
  });
}

/** Băng cửa kính khung xám đen (thân chính): ô kính chia đứng, khung ngang trên thấp; trên sáng dưới tối. */
export function glazingBand(
  name: string,
  o: { cols: number; frame: string; glass: string; size?: number },
): Tex {
  const S = o.size ?? 256;
  const f = hexRgb(o.frame);
  const g = hexRgb(o.glass);
  return makePng(name, S, S, (x, y) => {
    const u = (x + 0.5) / S;
    const v = (y + 0.5) / S;
    const cu = (u * o.cols) % 1;
    const frame = cu < 0.035 || cu > 0.965 || v < 0.03 || v > 0.97 || Math.abs(v - 0.24) < 0.016;
    if (frame) return [f[0], f[1], f[2], 255];
    const sky = v < 0.24 ? 1.2 : 1.05 - 0.45 * v;
    const streak = 0.06 * Math.sin((u * 7 + v * 2) * Math.PI);
    const k = sky + streak;
    return [Math.min(255, g[0] * k), Math.min(255, g[1] * k), Math.min(255, g[2] * k), 255];
  });
}

/**
 * Đá marble đen của tầng trệt (ảnh mt-06, mt-08): nền xám than, thớ mảnh trắng xám chạy xiên cùng một hướng, dày
 * mỏng không đều, vài vệt đậm. Lặp liền hai chiều vì mọi nhiễu lấy trên lưới tuần hoàn.
 */
export function blackMarble(name: string, size = 256): Tex {
  const h = (i: number, j: number, s: number, per: number) => {
    let t =
      Math.imul(((i % per) + per) % per, 374761393) +
      Math.imul(((j % per) + per) % per, 668265263) +
      s * 1442695041;
    t = Math.imul(t ^ (t >>> 13), 1274126177);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
  const f = (t: number) => t * t * (3 - 2 * t);
  const n = (u: number, v: number, per: number, s: number) => {
    const [x, y] = [u * per, v * per];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [f(x - i), f(y - j)];
    return (
      (h(i, j, s, per) * (1 - a) + h(i + 1, j, s, per) * a) * (1 - b) +
      (h(i, j + 1, s, per) * (1 - a) + h(i + 1, j + 1, s, per) * a) * b
    );
  };
  return makePng(name, size, size, (x, y) => {
    const u = x / size;
    const v = y / size;
    const bend = 0.16 * (n(u, v, 3, 1) - 0.5) + 0.02 * (n(u, v, 17, 2) - 0.5);
    // Tọa độ ngang thớ: u + v nguyên lần nên lặp liền.
    const t = u + v + bend;
    const vein = (k: number, w: number, s: number) => {
      const p = t * k;
      const d = Math.abs(p - Math.round(p)) / w;
      const on = Math.max(0, n(u, v, 3, s) * 1.7 - 0.6);
      return Math.max(0, 1 - d) * on;
    };
    const c = 44 + 12 * (n(u, v, 6, 5) - 0.5) + 9 * (n(u, v, 90, 6) - 0.5);
    const k = c + 95 * vein(3, 0.02, 11) + 60 * vein(11, 0.06, 12) + 34 * vein(29, 0.18, 13);
    const q = Math.round(Math.min(225, k) / 6) * 6;
    return [q, q, Math.min(255, q + 3), 255];
  });
}

/** Ván gỗ composite sọc dọc (bậc ngồi): mỗi ván có rãnh, sắc lệch nhẹ từng ván. */
export function deckBoards(name: string, color: string, boards = 8, size = 256): Tex {
  const [r, g, b] = hexRgb(color);
  return makePng(name, size, size, (x, y) => {
    const v = ((y + 0.5) / size) * boards;
    const i = Math.floor(v);
    const fv = v - i;
    const tone = 0.9 + ((Math.imul(i + 7, 2654435761) >>> 0) / 2 ** 32) * 0.2;
    const groove = Math.abs(fv - 0.5) < 0.42 ? 1 : 0.55;
    const rib = 0.96 + 0.04 * Math.sin(((x + 0.5) / size) * Math.PI * 2 * 3 + i);
    const ribbed = Math.abs(((fv * 6) % 1) - 0.5) < 0.1 ? 0.92 : 1;
    const k = tone * groove * rib * ribbed;
    return [r * k, g * k, b * k, 255];
  });
}

/** Mặt trước cục nóng điều hòa: vỏ trắng, quạt tròn có lưới. */
export function acFront(name: string, size = 128): Tex {
  return makePng(name, size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const dx = u - 0.38;
    const dy = v - 0.5;
    const d = Math.hypot(dx, dy);
    if (d < 0.3) {
      const ring = Math.abs(((d * 40) % 1) - 0.5) < 0.18 ? 0.55 : 0.85;
      return [200 * ring, 202 * ring, 204 * ring, 255];
    }
    const vent = u > 0.75 && Math.abs(((v * 12) % 1) - 0.5) < 0.2 ? 0.86 : 1;
    return [232 * vent, 233 * vent, 230 * vent, 255];
  });
}

// ---------- chữ khối riêng cho bảng tên (UNIVERSITY, GREEN LIVING, hub) ----------
type Poly = [number, number][];
const T = 1.35;
const r = (x: number, y: number, w: number, h: number): Poly => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
/** Ô chữ 5 × 9 (y xuống dưới), nét dày T. */
const GLYPH: Record<string, { w: number; p: Poly[] }> = {
  " ": { w: 2.4, p: [] },
  U: { w: 5, p: [r(0, 0, T, 9), r(5 - T, 0, T, 9), r(0, 9 - T, 5, T)] },
  P: { w: 5, p: [r(0, 0, T, 9), r(0, 0, 5, T), r(0, 4.2, 5, T), r(5 - T, 0, T, 4.2 + T)] },
  N: {
    w: 5,
    p: [
      r(0, 0, T, 9),
      r(5 - T, 0, T, 9),
      [
        [0, 0],
        [T + 0.3, 0],
        [5, 9],
        [5 - T - 0.3, 9],
      ],
    ],
  },
  I: { w: T, p: [r(0, 0, T, 9)] },
  V: {
    w: 5.4,
    p: [
      [
        [0, 0],
        [T + 0.1, 0],
        [2.7 + T / 2, 9],
        [2.7 - T / 2, 9],
      ],
      [
        [5.4 - T - 0.1, 0],
        [5.4, 0],
        [2.7 + T / 2, 9],
        [2.7 - T / 2, 9],
      ],
    ],
  },
  E: { w: 4.6, p: [r(0, 0, T, 9), r(0, 0, 4.6, T), r(0, 3.85, 4.0, T), r(0, 9 - T, 4.6, T)] },
  R: {
    w: 5,
    p: [
      r(0, 0, T, 9),
      r(0, 0, 4.4, T),
      r(5 - T, 0.5, T, 3.8),
      r(0, 3.85, 4.4, T),
      [
        [2.2, 4.5],
        [3.6, 4.5],
        [5, 9],
        [3.6, 9],
      ],
    ],
  },
  S: {
    w: 5,
    p: [
      r(0, 0, 5, T),
      r(0, 0, T, 5.1),
      r(0, 3.85, 5, T),
      r(5 - T, 3.85, T, 5.15),
      r(0, 9 - T, 5, T),
    ],
  },
  T: { w: 5, p: [r(0, 0, 5, T), r(2.5 - T / 2, 0, T, 9)] },
  Y: {
    w: 5.4,
    p: [
      [
        [0, 0],
        [T + 0.1, 0],
        [2.7 + T / 2, 4.6],
        [2.7 - T / 2, 5.2],
      ],
      [
        [5.4 - T - 0.1, 0],
        [5.4, 0],
        [2.7 + T / 2, 5.2],
        [2.7 - T / 2, 4.6],
      ],
      r(2.7 - T / 2, 4.6, T, 4.4),
    ],
  },
  G: {
    w: 5,
    p: [
      r(0, 0, 5, T),
      r(0, 0, T, 9),
      r(0, 9 - T, 5, T),
      r(5 - T, 4.2, T, 4.8),
      r(2.6, 4.2, 2.4, T),
    ],
  },
  L: { w: 4.4, p: [r(0, 0, T, 9), r(0, 9 - T, 4.4, T)] },
  "-": { w: 3.4, p: [r(0, 3.85, 3.4, T)] },
  "0": { w: 5, p: [r(0, 0, 5, T), r(0, 9 - T, 5, T), r(0, 0, T, 9), r(5 - T, 0, T, 9)] },
  "1": { w: 3, p: [r(3 - T, 0, T, 9), r(0.6, 0, 2.4 - T + 0.4, T)] },
  "2": {
    w: 5,
    p: [
      r(0, 0, 5, T),
      r(5 - T, 0, T, 5.1),
      r(0, 3.85, 5, T),
      r(0, 3.85, T, 5.15),
      r(0, 9 - T, 5, T),
    ],
  },
  "3": { w: 5, p: [r(0, 0, 5, T), r(0, 3.85, 5, T), r(0, 9 - T, 5, T), r(5 - T, 0, T, 9)] },
  "4": { w: 5, p: [r(0, 0, T, 5.2), r(0, 3.85, 5, T), r(5 - T, 0, T, 9)] },
  "5": {
    w: 5,
    p: [
      r(0, 0, 5, T),
      r(0, 0, T, 5.1),
      r(0, 3.85, 5, T),
      r(5 - T, 3.85, T, 5.15),
      r(0, 9 - T, 5, T),
    ],
  },
  "6": {
    w: 5,
    p: [r(0, 0, 5, T), r(0, 0, T, 9), r(0, 3.85, 5, T), r(5 - T, 3.85, T, 5.15), r(0, 9 - T, 5, T)],
  },
  "7": {
    w: 5,
    p: [
      r(0, 0, 5, T),
      [
        [5 - T, 0],
        [5, 0],
        [2.4, 9],
        [2.4 - T, 9],
      ],
    ],
  },
  "8": {
    w: 5,
    p: [r(0, 0, 5, T), r(0, 3.85, 5, T), r(0, 9 - T, 5, T), r(0, 0, T, 9), r(5 - T, 0, T, 9)],
  },
  "9": {
    w: 5,
    p: [r(0, 0, 5, T), r(0, 0, T, 5.1), r(0, 3.85, 5, T), r(5 - T, 0, T, 9), r(0, 9 - T, 5, T)],
  },
  h: { w: 5, p: [r(0, 0, T, 9), r(0, 3.8, 5, T), r(5 - T, 3.8, T, 5.2)] },
  u: { w: 5, p: [r(0, 3.8, T, 5.2), r(5 - T, 3.8, T, 5.2), r(0, 9 - T, 5, T)] },
  b: { w: 5, p: [r(0, 0, T, 9), r(0, 3.8, 5, T), r(5 - T, 3.8, T, 5.2), r(0, 9 - T, 5, T)] },
};
function inPoly(x: number, y: number, p: Poly): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i];
    const [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** Dòng chữ khối màu `color` trên nền trong suốt; cao ảnh `height`, rộng theo chữ. Khoảng chữ 1,1 ô. */
export function blockText(name: string, text: string, color: string, height = 96): Tex {
  const pad = 0.6;
  const gap = 1.1;
  const unit = height / (9 + pad * 2);
  const xs: { x: number; g: (typeof GLYPH)[string] }[] = [];
  let x = pad;
  for (const ch of text) {
    const g = GLYPH[ch];
    if (!g) throw new Error(`blockText thiếu ký tự "${ch}"`);
    xs.push({ x, g });
    x += g.w + gap;
  }
  const W = Math.ceil((x - gap + pad) * unit);
  const [cr, cg, cb] = hexRgb(color);
  return makePng(name, W, height, (px, py) => {
    let hit = 0;
    for (let sy = 0; sy < 4; sy++)
      for (let sx = 0; sx < 4; sx++) {
        const gx = (px + (sx + 0.5) / 4) / unit;
        const gy = (py + (sy + 0.5) / 4) / unit - pad;
        for (const { x: x0, g } of xs) {
          if (gx < x0 || gx > x0 + g.w) continue;
          if (g.p.some((p) => inPoly(gx - x0, gy, p))) {
            hit++;
            break;
          }
        }
      }
    return [cr, cg, cb, Math.round((hit / 16) * 255)];
  });
}

/** Ô chữ của dòng `text` trong lưới chữ riêng (cao 9 ô, khoảng chữ 1,1): độ rộng và phép thử một điểm. */
function glyphLine(text: string) {
  const gap = 1.1;
  const xs: { x: number; g: (typeof GLYPH)[string] }[] = [];
  let x = 0;
  for (const ch of text) {
    const g = GLYPH[ch];
    if (!g) throw new Error(`glyphLine thiếu ký tự "${ch}"`);
    xs.push({ x, g });
    x += g.w + gap;
  }
  const w = x - gap;
  const hit = (gx: number, gy: number) => {
    if (gy < 0 || gy > 9) return false;
    for (const { x: x0, g } of xs) {
      if (gx < x0 || gx > x0 + g.w) continue;
      return g.p.some((p) => inPoly(gx - x0, gy, p));
    }
    return false;
  };
  return { w, hit };
}

/** Nhãn QR bo góc kèm mã xe bên dưới (như nhãn của N-05), dùng bộ chữ riêng có đủ chữ số. */
export async function qrLabelThu(
  name: string,
  payload: string,
  code: string,
  ink: string,
  card: string,
): Promise<Tex> {
  const QRCode = (await import("qrcode")).default;
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const W = 1024;
  const H = 1408;
  const quiet = 4;
  const cell = Math.floor(W / (n + quiet * 2));
  const qrPx = cell * (n + quiet * 2);
  const ox = Math.floor((W - qrPx) / 2);
  const [ir, ig, ib] = hexRgb(ink);
  const [cr, cg, cb] = hexRgb(card);
  const line = glyphLine(code);
  const unit = Math.floor((W * 0.62) / line.w);
  const tx = Math.floor((W - line.w * unit) / 2);
  const ty = qrPx + Math.floor((H - qrPx - 9 * unit) / 2);
  const radius = 64;
  return makePng(name, W, H, (x, y) => {
    const qx0 = Math.min(Math.max(x, radius), W - radius);
    const qy0 = Math.min(Math.max(y, radius), H - radius);
    if ((x - qx0) ** 2 + (y - qy0) ** 2 > radius ** 2) return [cr, cg, cb, 0];
    const qx = Math.floor((x - ox) / cell) - quiet;
    const qy = Math.floor(y / cell) - quiet;
    if (y < qrPx && qx >= 0 && qy >= 0 && qx < n && qy < n && qr.modules.get(qy, qx))
      return [ir, ig, ib, 255];
    let hit = 0;
    for (let sy = 0; sy < 4; sy++)
      for (let sx = 0; sx < 4; sx++)
        if (line.hit((x + (sx + 0.5) / 4 - tx) / unit, (y + (sy + 0.5) / 4 - ty) / unit)) hit++;
    const t = hit / 16;
    return [
      Math.round(cr + (ir - cr) * t),
      Math.round(cg + (ig - cg) * t),
      Math.round(cb + (ib - cb) * t),
      255,
    ];
  });
}
