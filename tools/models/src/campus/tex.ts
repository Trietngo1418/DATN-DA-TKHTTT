// Texture mặt đất và lá cây tự sinh cho Cơ sở N và ký túc xá. Vân nhỏ (hạt, lá cỏ, mạch gạch) nằm ở đây; vân
// lớn (mảng nắng cháy, vệt ẩm, bóng chân tường) nằm ở màu đỉnh, nên mặt đất không lộ ô lặp.
// Giá trị màu được làm tròn vài mức để PNG nén gọn.
import type { Tex } from "../gltf.ts";
import { hexRgb, makePng } from "../lib/textures.ts";
import { hash } from "./kit.ts";

type RGBA = [number, number, number, number];
const clamp = (v: number) => Math.max(0, Math.min(255, v));
const q = (v: number, step: number) => clamp(Math.round(v / step) * step);

/** Nhiễu trơn lặp liền trên ô [0,1)², `n` mắt lưới mỗi cạnh. */
function tileNoise(u: number, v: number, n: number, seed: number): number {
  const x = u * n;
  const y = v * n;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = (t: number) => t * t * (3 - 2 * t);
  const g = (a: number, b: number) => hash(((a % n) + n) % n, ((b % n) + n) % n, seed);
  const fu = f(x - i);
  const fv = f(y - j);
  const a = g(i, j) + (g(i + 1, j) - g(i, j)) * fu;
  const b = g(i, j + 1) + (g(i + 1, j + 1) - g(i, j + 1)) * fu;
  return a + (b - a) * fv;
}

/** Hạt tế bào lặp liền: khoảng cách tới tâm hạt gần nhất và số hiệu hạt. */
function cells(u: number, v: number, n: number, seed: number): [number, number, number] {
  const x = u * n;
  const y = v * n;
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const a = ((i % n) + n) % n;
      const b = ((j % n) + n) % n;
      const cx = i + 0.15 + 0.7 * hash(a, b, seed);
      const cy = j + 0.15 + 0.7 * hash(a, b, seed + 1);
      const d = Math.hypot(x - cx, y - cy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = hash(a, b, seed + 2);
      } else if (d < d2) d2 = d;
    }
  return [d1, d2, id];
}

/** Bản đồ pháp tuyến từ hàm độ cao lặp liền. */
function normalFrom(
  name: string,
  size: number,
  h: (u: number, v: number) => number,
  k: number,
): Tex {
  const e = 1 / size;
  return makePng(name, size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const dx = (h((u + e) % 1, v) - h((u - e + 1) % 1, v)) * k;
    const dy = (h(u, (v + e) % 1) - h(u, (v - e + 1) % 1)) * k;
    const l = Math.hypot(dx, dy, 1);
    return [q((-dx / l) * 127 + 128, 10), q((dy / l) * 127 + 128, 10), 255, 255];
  });
}

/** Nhựa đường: đá dăm nhiều cỡ trong nhựa sẫm, vài hạt sáng; một ô ảnh phủ chừng 2,4 m. */
export function asphalt(size = 256): { map: Tex; normal: Tex } {
  const stone = (u: number, v: number) => {
    const [d, d2, id] = cells(u, v, 150, 11);
    const edge = Math.min(1, (d2 - d) * 2.4);
    return { edge, id };
  };
  const map = makePng("tex-asphalt", size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const { edge, id } = stone(u, v);
    let k =
      150 +
      34 * edge * (0.35 + id) +
      26 * (tileNoise(u, v, 9, 3) - 0.5) +
      16 * (tileNoise(u, v, 34, 4) - 0.5);
    if (id > 0.93) k += 40 * edge;
    else if (id < 0.12) k -= 26;
    return [q(k * 1.012, 12), q(k, 12), q(k * 0.985, 12), 255];
  });
  const normal = normalFrom("tex-asphalt-n", 256, (u, v) => cells(u, v, 75, 21)[0] * -1, 0.55);
  return { map, normal };
}

/** Cỏ cắt ngắn: hàng nghìn lá cỏ ngắn chồng hướng, sáng ở ngọn, chỗ thưa lộ đất. */
export function grass(size = 256): Tex {
  // Vẽ từng lá vào bộ đệm rồi đọc lại; lá lớp sau đè lớp trước.
  const buf = new Float32Array(size * size * 3);
  const soil = [86, 92, 52];
  for (let i = 0; i < size * size; i++) {
    const n = 0.8 + 0.4 * hash(i % size, (i / size) | 0, 5);
    for (let c = 0; c < 3; c++) buf[i * 3 + c] = soil[c] * n;
  }
  const N = 26000;
  for (let k = 0; k < N; k++) {
    const layer = k / N;
    const x0 = hash(k, 1, 7) * size;
    const y0 = hash(k, 2, 7) * size;
    const patch = tileNoise(x0 / size, y0 / size, 6, 9);
    if (hash(k, 8, 7) > 0.62 + patch * 0.6) continue;
    const a = hash(k, 3, 7) * Math.PI * 2;
    const len = 7 + hash(k, 4, 7) * 11;
    const dry = hash(k, 5, 7) < 0.07 + 0.08 * (1 - patch) ? 1 : 0;
    const tone = 0.55 + 0.45 * layer + 0.25 * (hash(k, 6, 7) - 0.5);
    const base = dry ? [186, 176, 104] : [112 + 34 * hash(k, 9, 7), 160, 62 + 18 * hash(k, 10, 7)];
    const bend = (hash(k, 11, 7) - 0.5) * 0.09;
    for (let s = 0; s < len; s++) {
      const t = s / len;
      const x = x0 + Math.cos(a + bend * s) * s;
      const y = y0 + Math.sin(a + bend * s) * s;
      const w = t < 0.6 ? 1 : 0;
      for (let d = 0; d <= w; d++) {
        const px = (((Math.round(x) + d) % size) + size) % size;
        const py = ((Math.round(y) % size) + size) % size;
        const i = (py * size + px) * 3;
        const g = tone * (0.62 + 0.5 * t);
        for (let c = 0; c < 3; c++) buf[i + c] = base[c] * g;
      }
    }
  }
  return makePng("tex-grass", size, size, (x, y) => {
    const i = (y * size + x) * 3;
    // Độ sáng làm tròn 14 mức, giữ sắc.
    const l = (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
    const k = (Math.round(l / 17) * 17) / Math.max(1, l);
    return [q(buf[i] * k, 12), q(buf[i + 1] * k, 12), q(buf[i + 2] * k, 14), 255];
  });
}

/** Gạch thẻ đá phiến xếp so le: đa số xám đen, xen ngẫu nhiên viên nâu cát (sân trước và sân trong N2). */
export function slateBricks(size = 384): Tex {
  const cols = 8;
  const rows = 16;
  return makePng("tex-slate", size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const j = Math.floor(v * rows);
    const shift = (j % 2) * 0.5;
    const cu = u * cols + shift;
    const i = ((Math.floor(cu) % cols) + cols) % cols;
    const fu = cu - Math.floor(cu);
    const fv = v * rows - j;
    const e = Math.min(fu * 2, (1 - fu) * 2, fv, 1 - fv);
    const id = hash(i, j, 3);
    const tan = id > 0.76;
    const grain = tileNoise(u, v, 90, 7) * 0.5 + tileNoise(u, v, 200, 8) * 0.5;
    const base = tan ? [186, 156, 118] : [96, 95, 100];
    let k = 0.86 + 0.3 * hash(i, j, 4) + 0.22 * (grain - 0.5);
    if (e < 0.045) k *= 0.55;
    else if (e < 0.09) k *= 1.07;
    return [q(base[0] * k, 8), q(base[1] * k, 8), q(base[2] * k, 8), 255];
  });
}

/**
 * Tấm lát chữ nhật (vỉa hè, lối đi, sàn sảnh): `cols` × `rows` viên so le `shift`, mạch lõm sẫm, mặt đá có hạt.
 */
export function slabs(
  name: string,
  o: {
    color: string;
    cols: number;
    rows: number;
    shift?: number;
    seed: number;
    tone?: number;
    joint?: number;
    size?: number;
    speck?: number;
  },
): Tex {
  const size = o.size ?? 512;
  const c = hexRgb(o.color);
  const jw = o.joint ?? 0.02;
  return makePng(name, size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const j = Math.floor(v * o.rows);
    const cu = u * o.cols + (j % 2) * (o.shift ?? 0);
    const i = ((Math.floor(cu) % o.cols) + o.cols) % o.cols;
    const fu = cu - Math.floor(cu);
    const fv = v * o.rows - j;
    const e = Math.min(Math.min(fu, 1 - fu) / o.cols, Math.min(fv, 1 - fv) / o.rows) * o.cols;
    const g = tileNoise(u, v, 48, o.seed) * 0.4 + tileNoise(u, v, 190, o.seed + 1) * 0.6;
    let k = 1 + (o.tone ?? 0.14) * (hash(i, j, o.seed + 2) - 0.5) + (o.speck ?? 0.16) * (g - 0.5);
    if (e < jw * 0.6) k *= 0.62;
    else if (e < jw * 1.3) k *= 1.05;
    return [q(c[0] * k, 7), q(c[1] * k, 7), q(c[2] * k, 7), 255] as RGBA;
  });
}

/** Đá granite: hạt trắng, xám, đen; dùng cho bậc thềm, bó vỉa, bồn. Màu nền trắng để nhân màu vật liệu. */
export function granite(name: string, size = 256): Tex {
  return makePng(name, size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const [d, d2, id] = cells(u, v, 72, 31);
    const e = Math.min(1, (d2 - d) * 3);
    const k = 214 + (id > 0.8 ? 34 : id < 0.18 ? -58 : 0) * e + 22 * (tileNoise(u, v, 12, 5) - 0.5);
    return [q(k, 12), q(k, 12), q(k, 12), 255];
  });
}

/** Bê tông mài, đá ốp hạt mịn: loang rộng nhẹ, hạt cát nhỏ, vài lỗ rỗ. Nền gần trắng để nhân màu đỉnh. */
export function concrete(name: string, size = 256): Tex {
  return makePng(name, size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const [d, , id] = cells(u, v, 40, 47);
    const pit = id > 0.86 ? Math.max(0, 0.32 - d) * 130 : 0;
    const k =
      232 +
      26 * (tileNoise(u, v, 6, 15) - 0.5) +
      16 * (tileNoise(u, v, 24, 16) - 0.5) +
      16 * (tileNoise(u, v, 100, 17) - 0.5) -
      pit;
    return [q(k, 6), q(k, 6), q(k, 6), 255];
  });
}

/**
 * Cành lá dày cho mọi cây bụi và cây tán: chừng 90 lá mọc theo nhánh từ giữa thẻ tỏa ra, lá trong tối, lá ngoài
 * sáng, có gân. Nền gần trắng xanh để màu từng cây nhân vào. `leaf` là hình lá: dài và rộng tính theo cạnh thẻ.
 */
export function leafSpray(
  name: string,
  o: {
    seed: number;
    twigs: number;
    perTwig: number;
    len: number;
    w: number;
    size?: number;
    flowers?: string;
    dark?: string;
    light?: string;
  },
): Tex {
  const S = o.size ?? 512;
  const buf = new Uint8Array(S * S * 4);
  const rnd = (() => {
    let k = 0;
    return () => hash(k++, o.seed, 77);
  })();
  const dark = hexRgb(o.dark ?? "#5c7a40");
  const light = hexRgb(o.light ?? "#c8e08c");
  const put = (x: number, y: number, c: number[]) => {
    const i = (Math.floor(y) * S + Math.floor(x)) * 4;
    if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) return;
    for (let k = 0; k < 3; k++) buf[i + k] = q(c[k], 6);
    buf[i + 3] = 255;
  };
  type L = { x: number; y: number; a: number; s: number; r: number };
  const leaves: L[] = [];
  for (let t = 0; t < o.twigs; t++) {
    const a0 = (t / o.twigs) * Math.PI * 2 + rnd() * 0.7;
    const bend = (rnd() - 0.5) * 0.9;
    const reach = 0.24 + rnd() * 0.17;
    let x = 0.5 + (rnd() - 0.5) * 0.08;
    let y = 0.5 + (rnd() - 0.5) * 0.08;
    for (let k = 0; k < o.perTwig; k++) {
      const f = (k + 1) / o.perTwig;
      const a = a0 + bend * f;
      x += (Math.cos(a) * reach) / o.perTwig;
      y += (Math.sin(a) * reach) / o.perTwig;
      const sway = (k % 2 ? 1 : -1) * (0.55 + rnd() * 0.7);
      leaves.push({ x, y, a: a + sway, s: 0.75 + rnd() * 0.5, r: Math.hypot(x - 0.5, y - 0.5) });
      if (k === o.perTwig - 1) leaves.push({ x, y, a, s: 1, r: 0.5 });
      // Cuống.
      for (let s = 0; s < 1; s += 0.02)
        put(
          (x - Math.cos(a) * (reach / o.perTwig) * s) * S,
          (y - Math.sin(a) * (reach / o.perTwig) * s) * S,
          [92, 78, 52],
        );
    }
  }
  leaves.sort((a, b) => a.r - b.r);
  const fl = o.flowers ? hexRgb(o.flowers) : null;
  for (const l of leaves) {
    const len = o.len * l.s;
    const half = o.w * l.s * 0.5;
    const bloom = fl && rnd() < 0.42;
    const tone = Math.min(1, 0.2 + l.r * 1.5 + (rnd() - 0.5) * 0.35);
    const ca = Math.cos(l.a);
    const sa = Math.sin(l.a);
    const st = 0.55 / S;
    for (let t = 0; t <= 1; t += st / len) {
      const wd = half * Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.04)) ** 0.7 * (1 - 0.35 * t);
      for (let s = -wd; s <= wd; s += st) {
        const px = (l.x + ca * t * len - sa * s) * S;
        const py = (l.y + sa * t * len + ca * s) * S;
        const rib = Math.abs(s) < half * 0.1 ? 0.82 : 1;
        const fold = s > 0 ? 1.06 : 0.9;
        const k = rib * fold * (0.82 + 0.25 * t);
        const c =
          bloom && fl
            ? fl.map((v) => v * (0.8 + 0.3 * t))
            : dark.map((d, i) => (d + (light[i] - d) * tone) * k);
        put(px, py, c);
      }
    }
  }
  // Ô 10 × 10 điểm ở góc trên trái đặc màu lá sẫm: khối lõi trong tán lấy UV ở đây.
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 14; x++) {
      const i = (y * S + x) * 4;
      dark.forEach((d, k) => {
        buf[i + k] = q(d * 0.8, 6);
      });
      buf[i + 3] = 255;
    }
  return makePng(name, S, S, (x, y) => {
    const i = (y * S + x) * 4;
    if (!buf[i + 3]) return [dark[0], dark[1], dark[2], 0];
    return [buf[i], buf[i + 1], buf[i + 2], 255];
  });
}
/** UV của ô đặc màu trong `leafSpray` (dùng cho khối lõi). */
export const SOLID_UV: [number, number] = [6 / 512, 6 / 512];

/** Đá cục lát sân chữ UEH: viên be xám chừng 13 cm xếp hơi lệch, rải viên vàng cách nhau đều đều, vài viên sẫm
 * (video flycam). Một ô ảnh phủ 3,2 m. */
export function yellowSetts(size = 512): Tex {
  const n = 24;
  return makePng("tex-square-setts", size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const wob = 0.18 * (tileNoise(u, v, 12, 91) - 0.5);
    const j0 = v * n + wob;
    const j = ((Math.floor(j0) % n) + n) % n;
    const cu = u * n + (j % 2) * 0.5 + 0.18 * (tileNoise(u, v, 12, 92) - 0.5);
    const i = ((Math.floor(cu) % n) + n) % n;
    const fu = cu - Math.floor(cu);
    const fv = j0 - Math.floor(j0);
    // Viên bo góc: khoảng cách tới mép ô vuông bo.
    const ex = Math.abs(fu - 0.5);
    const ey = Math.abs(fv - 0.5);
    const e = 0.5 - Math.hypot(Math.max(0, ex - 0.3), Math.max(0, ey - 0.3)) - 0.3;
    const id = hash(i, j, 93);
    // Viên vàng: lưới thưa 3 × 2 viên, xê dịch ngẫu nhiên.
    const gi = Math.floor(i / 3);
    const gj = Math.floor(j / 2);
    const gold =
      hash(gi, gj, 94) > 0.34 &&
      i % 3 === Math.floor(hash(gi, gj, 95) * 3) &&
      j % 2 === Math.floor(hash(gi, gj, 96) * 2);
    const base = gold
      ? [214, 188, 124]
      : id < 0.05
        ? [118, 108, 100]
        : id < 0.4
          ? [174, 167, 157]
          : [186, 178, 166];
    let k = 0.9 + 0.18 * hash(i, j, 97) + 0.14 * (tileNoise(u, v, 200, 98) - 0.5);
    if (e < 0.03) k *= 0.62;
    else if (e < 0.07) k *= 0.88;
    return [q(base[0] * k, 9), q(base[1] * k, 9), q(base[2] * k, 9), 255];
  });
}

/** Đá thẻ 10 × 20 cm lát sân hồ và lối dốc: nền xám tím, từng cụm viên sáng (video flycam). Một ô ảnh phủ 3,2 m. */
export function greySetts(size = 512): Tex {
  const cols = 16;
  const rows = 32;
  return makePng("tex-grey-setts", size, size, (x, y) => {
    const u = (x + 0.5) / size;
    const v = (y + 0.5) / size;
    const j = Math.floor(v * rows);
    const cu = u * cols + (j % 2) * 0.5;
    const i = ((Math.floor(cu) % cols) + cols) % cols;
    const fu = cu - Math.floor(cu);
    const fv = v * rows - j;
    const e = Math.min(Math.min(fu, 1 - fu) * 2, Math.min(fv, 1 - fv));
    const id = hash(i, j, 83);
    const patch = tileNoise((i + 0.5) / cols, (j + 0.5) / rows, 5, 84);
    const light = id > 0.93 - 0.42 * Math.max(0, patch - 0.42) * 2;
    const base = light ? [212, 206, 198] : id < 0.14 ? [152, 146, 144] : [178, 171, 167];
    let k = 0.93 + 0.13 * hash(i, j, 85) + 0.16 * (tileNoise(u, v, 210, 86) - 0.5);
    if (e < 0.05) k *= 0.66;
    else if (e < 0.12) k *= 0.93;
    return [q(base[0] * k, 9), q(base[1] * k, 9), q(base[2] * k, 9), 255];
  });
}
