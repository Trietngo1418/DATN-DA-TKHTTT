// Dãy phố nhà ống dọc đoạn xe đạp điện chạy giữa Cơ sở N và Cơ sở B (chương 6), dựng bằng mã ở tỉ lệ thật: mỗi nhà một mặt
// tiền rộng 4–5 m, tầng trệt cửa kính hay cửa cuốn có bảng hiệu, tầng trên ban công, cửa sổ, máy lạnh, chậu cây. Hàm thuần
// trả về hình theo từng vật liệu; `Street.tsx` gắn vật liệu, cây, xe đỗ.
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import { along, EBIKE_PATH } from "./sabanGeo";

/** Đoạn phố thẳng (tỉ lệ tuyến) dựng nhiều chi tiết. */
export const STREET_T: [number, number] = [0.4465, 0.5605];
const A = along(EBIKE_PATH, STREET_T[0]).p;
const B = along(EBIKE_PATH, STREET_T[1]).p;
export const STREET_LEN = Math.hypot(B[0] - A[0], B[1] - A[1]);
const DIR = [(B[0] - A[0]) / STREET_LEN, (B[1] - A[1]) / STREET_LEN] as const;
/** Bên phải chiều chạy. */
const SIDE = [-DIR[1], DIR[0]] as const;
/** Tim đường lệch trái tuyến 4,5 m: xe chạy ở làn phải như luật. */
const AXIS = -4.5;
/** Cao độ mặt đường trong mô hình phố (m). */
export const ROAD_Y = 0.9;
export const ROAD_HALF = 9;
export const WALK = 4.2;
/** Mép nhà tính từ tim đường. */
const FRONT = ROAD_HALF + WALK;
/** Hộp xoay của đoạn phố: phố khối cũ trong hộp này bị cắt bỏ. */
export const STREET_BOX = {
  at: [A[0] + SIDE[0] * AXIS, A[1] + SIDE[1] * AXIS] as const,
  dir: DIR,
  len: STREET_LEN,
  half: FRONT + 15,
};

/** Quãng s (m) dọc phố và d (m) ngang từ tim đường (dương là bên phải) → tọa độ cảnh. */
export function streetPoint(s: number, d: number): [number, number] {
  return [A[0] + DIR[0] * s + SIDE[0] * (d + AXIS), A[1] + DIR[1] * s + SIDE[1] * (d + AXIS)];
}
/** Góc quay quanh trục đứng để mũi vật (+x) hướng theo chiều chạy. */
export const STREET_YAW = Math.atan2(-DIR[1], DIR[0]);

export type PhoMat =
  | "tuong"
  | "kinh"
  | "lancan"
  | "cuon"
  | "bang"
  | "la"
  | "day"
  | "duong"
  | "bovia"
  | "viahe"
  | "vach";
type Buf = { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] };
type P3 = readonly [number, number, number];
type Rgb = readonly [number, number, number];

const lin = (hex: string): Rgb => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
const mul = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];

/** Màu tường nhà phố Sài Gòn: kem, trắng, vàng nhạt, xanh rêu nhạt, hồng đất, xám. */
const WALLS = [
  "#e9e0cb",
  "#f1efe8",
  "#e8d5a4",
  "#cfd9c8",
  "#dfc0a6",
  "#c9cfd2",
  "#e5e2da",
  "#d9b98c",
  "#bfcdd3",
  "#ede6d6",
  "#c98f6d",
  "#b9b5ab",
].map(lin);
const WHITE = lin("#f2f0ea");
const CONC = lin("#a9a59b");
const DARK = lin("#3b3f42");
const RAILS = ["#2f3335", "#e8e6e0", "#5a4634", "#39514b"].map(lin);
const DOORS = ["#8f979b", "#6f8794", "#b3a488", "#7c8a7a", "#a9b0b3"].map(lin);
const LEAVES = ["#6f8f4a", "#86a457", "#587a44"].map(lin);
const POTS = ["#a8634a", "#d9d5cb", "#6d6a64"].map(lin);
/** Số ô bảng hiệu trong ảnh (2 cột). */
export const SIGNS = 12;

export function streetGeometry(blocked: (s: number, side: 1 | -1) => boolean): {
  geos: Record<PhoMat, BufferGeometry>;
  /** Chỗ trồng cây (s, d), chỗ đỗ xe (s, d, quay). */
  trees: [number, number][];
  bikes: [number, number, number][];
} {
  let seed = 91;
  const r = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const names: PhoMat[] = [
    "tuong",
    "kinh",
    "lancan",
    "cuon",
    "bang",
    "la",
    "day",
    "duong",
    "bovia",
    "viahe",
    "vach",
  ];
  const buf = Object.fromEntries(
    names.map((n) => [n, { pos: [], nor: [], uv: [], col: [], idx: [] } as Buf]),
  ) as unknown as Record<PhoMat, Buf>;

  // Khung cục bộ của một nhà: gốc ở mép trái mặt tiền, u dọc mặt tiền, y lên, o ra phía đường.
  let O: P3 = [0, 0, 0];
  let U: Rgb = [1, 0, 0];
  let N: Rgb = [0, 0, 1];
  const world = (p: P3): [number, number, number] => [
    O[0] + U[0] * p[0] + N[0] * p[2],
    O[1] + p[1],
    O[2] + U[2] * p[0] + N[2] * p[2],
  ];
  /** Tứ giác ngược chiều kim đồng hồ nhìn từ mặt ngoài. */
  const quad = (m: PhoMat, a: P3, b: P3, c: P3, d: P3, col: Rgb, uv?: number[]) => {
    const w = [a, b, c, d].map(world);
    const e1 = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]];
    const e2 = [w[3][0] - w[0][0], w[3][1] - w[0][1], w[3][2] - w[0][2]];
    const n = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    const g = buf[m];
    const q = g.pos.length / 3;
    const flat = Math.abs(n[1] / l) > 0.7;
    w.forEach((p, i) => {
      g.pos.push(p[0], p[1], p[2]);
      g.nor.push(n[0] / l, n[1] / l, n[2] / l);
      const src = [a, b, c, d][i];
      if (uv) g.uv.push(uv[i * 2], uv[i * 2 + 1]);
      else g.uv.push((src[0] + (flat ? 0 : src[2])) / 3, (flat ? src[2] : src[1]) / 3);
      g.col.push(col[0], col[1], col[2]);
    });
    g.idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
  };
  const front = (
    m: PhoMat,
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    o: number,
    col: Rgb,
    uv?: number[],
  ) => {
    if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return;
    quad(m, [u0, y0, o], [u1, y0, o], [u1, y1, o], [u0, y1, o], col, uv);
  };
  const box = (
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    o0: number,
    o1: number,
    col: Rgb,
    m: PhoMat = "tuong",
  ) => {
    front(m, u0, u1, y0, y1, o1, col);
    quad(m, [u0, y0, o0], [u0, y0, o1], [u0, y1, o1], [u0, y1, o0], mul(col, 0.94));
    quad(m, [u1, y0, o1], [u1, y0, o0], [u1, y1, o0], [u1, y1, o1], mul(col, 0.94));
    quad(m, [u0, y1, o1], [u1, y1, o1], [u1, y1, o0], [u0, y1, o0], col);
    quad(m, [u0, y0, o0], [u1, y0, o0], [u1, y0, o1], [u0, y0, o1], mul(col, 0.8));
  };
  /** Ô khoét sâu `deep`: bốn mặt bên và kính ở đáy, có khung đố. */
  const opening = (
    u0: number,
    u1: number,
    y0: number,
    y1: number,
    deep: number,
    col: Rgb,
    frame: Rgb,
    split: number,
  ) => {
    const o = -deep;
    const c = mul(col, 0.86);
    quad("tuong", [u0, y0, o], [u0, y1, o], [u0, y1, 0], [u0, y0, 0], c);
    quad("tuong", [u1, y0, 0], [u1, y1, 0], [u1, y1, o], [u1, y0, o], c);
    quad("tuong", [u0, y0, 0], [u1, y0, 0], [u1, y0, o], [u0, y0, o], c);
    quad("tuong", [u0, y1, o], [u1, y1, o], [u1, y1, 0], [u0, y1, 0], mul(c, 0.85));
    front("kinh", u0, u1, y0, y1, o, WHITE);
    const f = 0.055;
    front("tuong", u0, u1, y0, y0 + f, o + 0.05, frame);
    front("tuong", u0, u1, y1 - f, y1, o + 0.05, frame);
    for (let i = 0; i <= split; i++) {
      const x = u0 + ((u1 - u0 - f) * i) / split;
      front("tuong", x, x + f, y0, y1, o + 0.05, frame);
    }
    if (y1 - y0 > 2.1) front("tuong", u0, u1, y1 - 0.62, y1 - 0.62 + f, o + 0.05, frame);
  };
  const plant = (u: number, y: number, o: number, k: number) => {
    const c = pick(LEAVES);
    for (let i = 0; i < 4; i++) {
      const a = r() * Math.PI;
      const w = 0.36 * k;
      const h = (0.5 + r() * 0.35) * k;
      const du = Math.cos(a) * w;
      const dz = Math.sin(a) * w;
      quad(
        "la",
        [u - du, y, o - dz],
        [u + du, y, o + dz],
        [u + du * 1.2, y + h, o + dz * 1.2],
        [u - du * 1.2, y + h, o - dz * 1.2],
        mul(c, 0.8 + r() * 0.4),
        [0, 0, 1, 0, 1, 1, 0, 1],
      );
    }
  };
  const ac = (u: number, y: number) => {
    box(u, u + 0.78, y, y + 0.52, 0, 0.32, WHITE);
    front("tuong", u + 0.08, u + 0.5, y + 0.06, y + 0.46, 0.325, DARK);
  };

  /** Hông nhà nhìn thấy từ đường ngang: gờ sàn, cửa sổ nhỏ có ô văng, cục lạnh, ống thoát nước. `x` là mép nhà, `n` hướng ra. */
  const gable = (x: number, n: 1 | -1, top: number, col: Rgb, trim: Rgb, frame: Rgb) => {
    const side = (
      m: PhoMat,
      o0: number,
      o1: number,
      y0: number,
      y1: number,
      out: number,
      c: Rgb,
    ) => {
      const X = x + n * out;
      if (n > 0) quad(m, [X, y0, o1], [X, y0, o0], [X, y1, o0], [X, y1, o1], c);
      else quad(m, [X, y0, o0], [X, y0, o1], [X, y1, o1], [X, y1, o0], c);
    };
    const slab = (o0: number, o1: number, y0: number, y1: number, out: number, c: Rgb) =>
      box(Math.min(x, x + n * out), Math.max(x, x + n * out), y0, y1, o0, o1, c);
    side("tuong", -14, 0, 0, top, 0.01, mul(col, 0.97));
    slab(-14, 0, 0, 0.7, 0.05, mul(CONC, 0.85));
    for (let y = 3.7; y < top - 1; y += 3.3) {
      slab(-14, 0, y - 0.12, y + 0.05, 0.08, trim);
      for (const o of [-3.4, -7.6, -11.4]) {
        if (r() < 0.22) continue;
        const [a, b] = [o - 0.6, o + 0.6];
        side("tuong", a - 0.07, b + 0.07, y + 0.93, y + 2.32, 0.025, frame);
        side("kinh", a, o - 0.03, y + 1, y + 2.25, 0.04, WHITE);
        side("kinh", o + 0.03, b, y + 1, y + 2.25, 0.04, WHITE);
        slab(a - 0.15, b + 0.15, y + 2.36, y + 2.46, 0.45, trim);
        slab(a - 0.1, b + 0.1, y + 0.84, y + 0.92, 0.12, trim);
        if (r() < 0.4) slab(b + 0.35, b + 1.1, y + 0.5, y + 1.02, 0.34, WHITE);
      }
    }
    for (const o of [-0.5, -9.6]) slab(o - 0.06, o + 0.06, 0.2, top, 0.12, mul(CONC, 1.25));
  };

  const house = (w: number, openL: boolean, openR: boolean) => {
    const col = mul(pick(WALLS), 0.9 + r() * 0.12);
    const trim = r() < 0.55 ? WHITE : mul(col, 0.8);
    const frame = pick(RAILS);
    const rail = pick(RAILS);
    const floors = 2 + Math.floor(r() ** 0.8 * 4);
    const g = 3.7;
    const fh = 3.3;
    const top = g + floors * fh;
    const depth = 14;
    // Tầng trệt.
    const side = 0.22;
    const lintel = 2.85;
    front("tuong", 0, side, 0, g, 0, trim);
    front("tuong", w - side, w, 0, g, 0, trim);
    front("tuong", side, w - side, lintel, g, 0, col);
    const kind = r();
    if (kind < 0.38) {
      const c = pick(DOORS);
      quad(
        "tuong",
        [side, lintel, -0.25],
        [w - side, lintel, -0.25],
        [w - side, lintel, 0],
        [side, lintel, 0],
        DARK,
      );
      front("cuon", side, w - side, 0, lintel, -0.25, c, [
        0,
        0,
        w / 1.5,
        0,
        w / 1.5,
        lintel,
        0,
        lintel,
      ]);
      quad("tuong", [side, 0, -0.25], [side, lintel, -0.25], [side, lintel, 0], [side, 0, 0], trim);
      quad(
        "tuong",
        [w - side, 0, 0],
        [w - side, lintel, 0],
        [w - side, lintel, -0.25],
        [w - side, 0, -0.25],
        trim,
      );
    } else opening(side, w - side, 0.12, lintel, kind < 0.7 ? 0.35 : 1.3, trim, frame, 3);
    front("tuong", side, w - side, 0, 0.12, 0, CONC);
    // Bảng hiệu, mái hiên.
    if (r() < 0.82) {
      const n = Math.floor(r() * SIGNS);
      const cx = n % 2;
      const cy = Math.floor(n / 2);
      const rows = SIGNS / 2;
      const [x0, x1] = [cx / 2, (cx + 1) / 2];
      const [v0, v1] = [1 - (cy + 1) / rows, 1 - cy / rows];
      box(0.1, w - 0.1, 2.95, 3.72, 0, 0.16, DARK);
      front("bang", 0.13, w - 0.13, 2.98, 3.69, 0.175, [1, 1, 1], [x0, v0, x1, v0, x1, v1, x0, v1]);
    }
    if (r() < 0.45) {
      const c = lin(pick(["#8c3b32", "#2f6b62", "#c9a24a", "#40566b", "#ddd8cc"]));
      quad(
        "tuong",
        [0.05, 2.5, 1.5],
        [w - 0.05, 2.5, 1.5],
        [w - 0.05, 2.95, 0.02],
        [0.05, 2.95, 0.02],
        c,
      );
      quad(
        "tuong",
        [0.05, 2.95, 0.02],
        [w - 0.05, 2.95, 0.02],
        [w - 0.05, 2.5, 1.5],
        [0.05, 2.5, 1.5],
        mul(c, 0.6),
      );
      front("tuong", 0.05, w - 0.05, 2.3, 2.5, 1.5, mul(c, 0.88));
    }
    // Các tầng trên: một kiểu cho cả nhà, đôi khi đổi ở tầng một.
    const style = r();
    for (let f = 0; f < floors; f++) {
      const y = g + f * fh;
      const s = f === 0 && r() < 0.3 ? r() : style;
      if (s < 0.5) {
        // Ban công, cửa đi lớn.
        const a = 0.45;
        const b = w - 0.45;
        const t = y + 2.55;
        front("tuong", 0, a, y, t, 0, col);
        front("tuong", b, w, y, t, 0, col);
        front("tuong", 0, w, t, y + fh, 0, col);
        opening(a, b, y + 0.14, t, 0.22, col, frame, 4);
        front("tuong", a, b, y, y + 0.14, 0, trim);
        const o = 0.85 + r() * 0.35;
        box(0, w, y - 0.16, y + 0.06, 0, o, trim);
        if (r() < 0.72) {
          const v = w / 0.9;
          front("lancan", 0.04, w - 0.04, y + 0.06, y + 1.02, o - 0.05, rail, [
            0,
            0,
            v,
            0,
            v,
            1,
            0,
            1,
          ]);
          const e = o / 0.9;
          quad(
            "lancan",
            [0.04, y + 0.06, 0],
            [0.04, y + 0.06, o - 0.05],
            [0.04, y + 1.02, o - 0.05],
            [0.04, y + 1.02, 0],
            rail,
            [0, 0, e, 0, e, 1, 0, 1],
          );
          quad(
            "lancan",
            [w - 0.04, y + 0.06, o - 0.05],
            [w - 0.04, y + 0.06, 0],
            [w - 0.04, y + 1.02, 0],
            [w - 0.04, y + 1.02, o - 0.05],
            rail,
            [0, 0, e, 0, e, 1, 0, 1],
          );
          box(0.02, w - 0.02, y + 1.0, y + 1.06, o - 0.08, o - 0.02, rail);
        } else {
          box(0, w, y + 0.06, y + 0.98, o - 0.1, o, col);
        }
        const pots = Math.floor(r() * 4);
        for (let i = 0; i < pots; i++) {
          const u = 0.4 + r() * (w - 0.8);
          box(u - 0.14, u + 0.14, y + 0.06, y + 0.36, o - 0.42, o - 0.14, pick(POTS));
          plant(u, y + 0.34, o - 0.28, 0.9 + r() * 0.5);
        }
        if (r() < 0.4) ac(0.5 + r() * (w - 1.8), t + 0.06);
      } else if (s < 0.82) {
        // Hai cửa sổ có ô văng.
        const a = y + 0.95;
        const b = y + 2.45;
        const ww = (w - 1.5) / 2;
        front("tuong", 0, w, y, a, 0, col);
        front("tuong", 0, w, b, y + fh, 0, col);
        front("tuong", 0, 0.5, a, b, 0, col);
        front("tuong", 0.5 + ww, 1 + ww, a, b, 0, col);
        front("tuong", w - 0.5, w, a, b, 0, col);
        for (const u of [0.5, 1 + ww]) {
          opening(u, u + ww, a, b, 0.18, col, frame, 2);
          box(u - 0.1, u + ww + 0.1, b + 0.02, b + 0.12, 0, 0.5, trim);
          box(u - 0.06, u + ww + 0.06, a - 0.09, a, 0, 0.12, trim);
          if (r() < 0.35)
            front("lancan", u, u + ww, a, b, 0.03, rail, [0, 0, ww / 0.9, 0, ww / 0.9, 1, 0, 1]);
        }
        box(0, w, y - 0.08, y + 0.05, 0, 0.1, trim);
        if (r() < 0.55) ac(0.6 + r() * (w - 2), y + 0.25);
      } else {
        // Kính cả tầng, lam đứng.
        front("tuong", 0, w, y, y + 0.35, 0, trim);
        front("tuong", 0, w, y + fh - 0.35, y + fh, 0, trim);
        front("tuong", 0, 0.25, y + 0.35, y + fh - 0.35, 0, trim);
        front("tuong", w - 0.25, w, y + 0.35, y + fh - 0.35, 0, trim);
        opening(0.25, w - 0.25, y + 0.35, y + fh - 0.35, 0.3, trim, frame, 4);
        const n = Math.round(w / 0.7);
        for (let i = 1; i < n; i++) {
          const u = (w * i) / n;
          box(u - 0.03, u + 0.03, y + 0.2, y + fh - 0.2, -0.05, 0.28, trim);
        }
      }
    }
    // Hông, mái, tường chắn mái, buồng thang, bồn nước.
    const hong = mul(CONC, 1.12);
    quad("tuong", [0, 0, -depth], [0, 0, 0], [0, top, 0], [0, top, -depth], hong);
    quad("tuong", [w, 0, 0], [w, 0, -depth], [w, top, -depth], [w, top, 0], hong);
    quad("tuong", [0, top, 0], [w, top, 0], [w, top, -depth], [0, top, -depth], mul(CONC, 0.9));
    quad("tuong", [w, 0, -depth], [0, 0, -depth], [0, top, -depth], [w, top, -depth], hong);
    if (openL) gable(0, -1, top, col, trim, frame);
    if (openR) gable(w, 1, top, col, trim, frame);
    box(0, w, top, top + 0.85, -0.14, 0.12, r() < 0.5 ? trim : col);
    if (r() < 0.6) {
      const h = 2.6;
      box(0.2, w - 0.2, top, top + h, -depth + 2, -5, col);
      box(0, w, top + h, top + h + 0.12, -depth + 1.8, -4.4, lin("#8c4a3a"));
    }
    if (r() < 0.55) {
      const R = 0.55;
      const [cu, co, y] = [w * 0.35, -3.2, top + 1.0];
      for (let i = 0; i < 10; i++) {
        const [a, b] = [(i / 10) * 6.2832, ((i + 1) / 10) * 6.2832];
        const p = (t: number, yy: number): P3 => [cu + Math.cos(t) * R, yy, co + Math.sin(t) * R];
        quad("tuong", p(b, y), p(a, y), p(a, y + 1.5), p(b, y + 1.5), lin("#c9ced1"));
      }
      box(cu - 0.5, cu + 0.5, top, y, co - 0.5, co + 0.5, DARK);
    }
    // Chậu cây trước cửa.
    if (r() < 0.4)
      for (const u of [0.35, w - 0.35]) {
        box(u - 0.2, u + 0.2, 0, 0.42, 0.25, 0.65, pick(POTS));
        plant(u, 0.4, 0.45, 1.6);
      }
  };

  const trees: [number, number][] = [];
  const bikes: [number, number, number][] = [];
  const Y = ROAD_Y + 0.02;
  const YW = Y + 0.16;
  for (const side of [1, -1] as const) {
    // o chỉ vào tim đường; u = y × o.
    const o: Rgb = [-SIDE[0] * side, 0, -SIDE[1] * side];
    const u: Rgb = [o[2], 0, -o[0]];
    const fwd = u[0] * DIR[0] + u[2] * DIR[1] > 0;
    const frameAt = (s: number, d: number, y: number) => {
      const p = streetPoint(s, d * side);
      O = [p[0], y, p[1]];
      U = u;
      N = o;
    };
    // Nhà liền nhau, chừa hẻm và đường ngang.
    let s = 1;
    const open: [number, number][] = [];
    while (s < STREET_LEN - 6) {
      const w = 3.9 + r() * 1.5;
      if (blocked(s + w / 2, side)) {
        const e = s + 1;
        const last = open[open.length - 1];
        if (last && Math.abs(last[1] - s) < 0.01) last[1] = e;
        else open.push([s, e]);
        s = e;
        continue;
      }
      frameAt(fwd ? s : s + w, FRONT, YW);
      const [before, after] = [
        blocked(s - 0.6, side),
        blocked(s + w + 2.6, side) || s + w > STREET_LEN - 6,
      ];
      house(w, fwd ? before : after, fwd ? after : before);
      const k = r();
      if (k < 0.34) {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++)
          bikes.push([s + 0.7 + i * 0.85, side * (FRONT - 1.75), side > 0 ? -1 : 1]);
      }
      s += w;
    }
    const gap = (x: number) => open.some(([a, b]) => x > a - 1.5 && x < b + 1.5);
    // Vỉa hè, bó vỉa từng mét, hạ ở đường ngang.
    const runs: [number, number][] = [];
    let from = 0;
    for (const [a, b] of [...open, [STREET_LEN, STREET_LEN] as [number, number]]) {
      if (a > from) runs.push([from, a]);
      from = b;
    }
    for (const [a, b] of runs) {
      const L = b - a;
      frameAt(fwd ? a : b, FRONT, Y);
      quad(
        "viahe",
        [0, 0.16, WALK - 0.2],
        [L, 0.16, WALK - 0.2],
        [L, 0.16, -1],
        [0, 0.16, -1],
        WHITE,
        [0, 0, L / 2, 0, L / 2, 2.5, 0, 2.5],
      );
      for (const m of ["bovia"] as const) {
        quad(
          m,
          [0, 0.165, WALK],
          [L, 0.165, WALK],
          [L, 0.165, WALK - 0.2],
          [0, 0.165, WALK - 0.2],
          WHITE,
        );
        quad(m, [0, -0.05, WALK], [L, -0.05, WALK], [L, 0.165, WALK], [0, 0.165, WALK], WHITE);
        quad(m, [0, -0.05, -1], [0, -0.05, WALK], [0, 0.165, WALK], [0, 0.165, -1], WHITE);
        quad(m, [L, -0.05, WALK], [L, -0.05, -1], [L, 0.165, -1], [L, 0.165, WALK], WHITE);
      }
    }
    for (let x = 5 + (side > 0 ? 0 : 4); x < STREET_LEN - 4; x += 15 + r() * 4)
      if (!gap(x)) trees.push([x, side * (ROAD_HALF + 1.1)]);
    // Trụ điện, đèn đường, dây võng.
    const poles: number[] = [];
    for (let x = 14; x < STREET_LEN; x += 34) poles.push(gap(x) ? x + 5 : x);
    for (const x of poles) {
      frameAt(x, ROAD_HALF + 0.6, YW);
      for (let i = 0; i < 8; i++) {
        const [a, b] = [(i / 8) * 6.2832, ((i + 1) / 8) * 6.2832];
        const p = (t: number, y: number, R: number): P3 => [Math.cos(t) * R, y, Math.sin(t) * R];
        quad("tuong", p(b, 0, 0.17), p(a, 0, 0.17), p(a, 8.6, 0.11), p(b, 8.6, 0.11), CONC);
      }
      box(-0.05, 0.05, 7.7, 7.8, -0.9, 0.9, DARK);
      box(-0.04, 0.04, 8.2, 8.28, 0, 2.6, CONC);
      box(-0.13, 0.13, 8.16, 8.3, 2.3, 3.0, lin("#d9d9d4"));
    }
    for (let i = 1; i < poles.length; i++) {
      const [a, b] = [poles[i - 1], poles[i]];
      frameAt(fwd ? a : b, ROAD_HALF + 0.6, YW);
      const L = b - a;
      for (let c = 0; c < 7; c++) {
        const oo = c < 4 ? -0.75 + c * 0.5 : 0.1 + (c - 4) * 0.05;
        const h = c < 4 ? 7.82 : 6.2 + (c - 4) * 0.22;
        const sag = 0.45 + r() * 0.5;
        const rad = c < 4 ? 0.016 : 0.03;
        for (let k = 0; k < 8; k++) {
          const y = (t: number) => h - sag * 4 * t * (1 - t);
          const [t0, t1] = [k / 8, (k + 1) / 8];
          const e = (t: number, up: number, out: number): P3 => [
            L * t,
            y(t) + up * rad,
            oo + out * rad,
          ];
          quad("day", e(t0, -1, 1), e(t1, -1, 1), e(t1, 1, 0), e(t0, 1, 0), WHITE);
          quad("day", e(t0, 1, 0), e(t1, 1, 0), e(t1, -1, -1), e(t0, -1, -1), WHITE);
          quad("day", e(t0, -1, -1), e(t1, -1, -1), e(t1, -1, 1), e(t0, -1, 1), WHITE);
        }
      }
    }
  }
  // Mặt đường, vạch: tim đường đôi vàng, vạch làn đứt trắng, vạch mép.
  {
    const p = streetPoint(0, 0);
    O = [p[0], Y, p[1]];
    // u theo chiều chạy, o sang phải: mặt ngửa lên cần u × (−o) hướng lên.
    U = [DIR[0], 0, DIR[1]];
    N = [SIDE[0], 0, SIDE[1]];
    const flat = (m: PhoMat, a: number, b: number, d: number, w: number, y: number, c: Rgb) =>
      quad(m, [a, y, d + w / 2], [b, y, d + w / 2], [b, y, d - w / 2], [a, y, d - w / 2], c);
    for (let x = 0; x < STREET_LEN; x += 40)
      flat("duong", x, Math.min(STREET_LEN, x + 40), 0, ROAD_HALF * 2 + 14, 0, WHITE);
    const YEL = lin("#e2b23c");
    flat("vach", 0, STREET_LEN, 0.14, 0.12, 0.012, YEL);
    flat("vach", 0, STREET_LEN, -0.14, 0.12, 0.012, YEL);
    for (const d of [-4.4, 4.4])
      for (let x = 2; x < STREET_LEN - 4; x += 9) flat("vach", x, x + 3, d, 0.13, 0.012, WHITE);
    for (const d of [-(ROAD_HALF - 0.35), ROAD_HALF - 0.35])
      flat("vach", 0, STREET_LEN, d, 0.13, 0.012, WHITE);
  }
  const geos = {} as Record<PhoMat, BufferGeometry>;
  for (const n of names) {
    const b = buf[n];
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(b.pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(b.nor, 3));
    g.setAttribute("uv", new Float32BufferAttribute(b.uv, 2));
    g.setAttribute("color", new Float32BufferAttribute(b.col, 3));
    g.setIndex(b.idx);
    geos[n] = g;
  }
  return { geos, trees, bikes };
}
