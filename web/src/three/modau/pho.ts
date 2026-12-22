// Dãy phố nhà ống dọc đoạn xe đạp điện chạy giữa Cơ sở N và Cơ sở B (chương 6), dựng bằng mã ở tỉ lệ thật: mỗi nhà một mặt
// tiền rộng 4–5 m, tầng trệt cửa kính hay cửa cuốn có bảng hiệu, tầng trên ban công, cửa sổ, máy lạnh, chậu cây. Hàm thuần
// trả về hình theo từng vật liệu; `Street.tsx` gắn vật liệu, cây, xe đỗ.
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import {
  at,
  CROSS,
  DIR,
  KERB,
  ROAD_L,
  ROAD_R,
  roadY,
  S_B,
  S_END,
  S_STREET,
  SIDE,
  WALK,
} from "./chang";

/** Mép nhà bên phải, bên trái (d). */
const FRONT_R = ROAD_R[1] + WALK;
const FRONT_L = ROAD_L[0] - WALK;
/** Mặt hè dưới chân nhà. */
export const WALK_Y = roadY(S_STREET) + KERB;

export type PhoMat = "tuong" | "kinh" | "lancan" | "cuon" | "bang" | "la" | "day" | "sang";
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
/** Sắc đèn trong nhà. */
const LAMPS = ["#ffd9a0", "#ffe7c4", "#fff3e2", "#ffc987", "#e9f1ff"].map(lin);
/** Số ô bảng hiệu trong ảnh (2 cột). */
export const SIGNS = 12;

export function streetGeometry(): {
  geos: Record<PhoMat, BufferGeometry>;
  /** Chỗ trồng cây (s, d), chỗ đỗ xe (s, d, quay). */
  trees: [number, number][];
  bikes: [number, number, number][];
  /** Cửa hàng sáng đèn (s, d mép nhà, rộng): chỗ hắt sáng ra hè. */
  glow: [number, number, number][];
} {
  let seed = 91;
  const r = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const pick = <T>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const names: PhoMat[] = ["tuong", "kinh", "lancan", "cuon", "bang", "la", "day", "sang"];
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
    // Chừng nửa số ô cửa lên đèn lúc chập tối: mặt kính riêng, sắc vàng hay trắng.
    const lit = r() < (y0 < 1 ? 0.8 : 0.46);
    front(
      lit ? "sang" : "kinh",
      u0,
      u1,
      y0,
      y1,
      o,
      lit ? mul(pick(LAMPS), 0.55 + r() * 0.6) : WHITE,
    );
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
  const glow: [number, number, number][] = [];
  const gapsOf = (side: 1 | -1): [number, number][] => [
    ...CROSS,
    ...(side > 0 ? ([[S_B - 27, S_B + 31]] as [number, number][]) : []),
  ];
  for (const side of [1, -1] as const) {
    const F = side > 0 ? FRONT_R : FRONT_L;
    const curb = side > 0 ? ROAD_R[1] : ROAD_L[0];
    // o chỉ vào tim đường; u = y × o.
    const o: Rgb = [-SIDE[0] * side, 0, -SIDE[1] * side];
    const u: Rgb = [o[2], 0, -o[0]];
    const fwd = u[0] * DIR[0] + u[2] * DIR[1] > 0;
    const frameAt = (s: number, d: number) => {
      const p = at(s, d);
      O = [p[0], WALK_Y, p[1]];
      U = u;
      N = o;
    };
    const gaps = gapsOf(side).sort((p, q) => p[0] - q[0]);
    let s = S_STREET;
    while (s < S_END - 6) {
      let w = 3.9 + r() * 1.5;
      const g = gaps.find(([a, b]) => s + w > a - 1.5 && s < b);
      if (g) {
        // Căn cuối trước đường ngang lấy hết phần còn lại (đủ rộng), không thì chừa khoảng trống nhỏ.
        const rest = g[0] - s;
        if (rest < 3.4) {
          s = g[1];
          continue;
        }
        w = Math.min(6.4, rest);
      }
      frameAt(fwd ? s : s + w, F);
      const first = s === S_STREET || gaps.some(([, b]) => Math.abs(b - s) < 0.01);
      const last =
        gaps.some(([a]) => a - (s + w) < 3.4 && a - (s + w) > -0.01) || s + w > S_END - 12;
      const n0 = buf.sang.pos.length;
      house(w, fwd ? first : last, fwd ? last : first);
      // Tầng trệt sáng đèn (mặt kính thấp hơn 3 m): hắt sáng ra hè.
      if (buf.sang.pos.length > n0 && buf.sang.pos[n0 + 1] < WALK_Y + 1)
        glow.push([s + w / 2, F, w]);
      if (r() < 0.34) {
        const n = 1 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++)
          bikes.push([s + 0.7 + i * 0.85, F - side * 1.75, side > 0 ? -1 : 1]);
      }
      s += w;
    }
    const gap = (x: number) => gaps.some(([a, b]) => x > a - 2 && x < b + 2);
    for (let x = S_STREET + 5 + (side > 0 ? 0 : 6); x < S_END - 14; x += 17 + r() * 5)
      if (!gap(x)) trees.push([x, curb + side * 1.15]);
    // Trụ điện, dây võng (chỉ bên trái, bên phải thoáng cho mặt tiền Cơ sở B).
    if (side > 0) continue;
    const poles: number[] = [];
    for (let x = S_STREET + 12; x < S_END - 20; x += 34) poles.push(gap(x) ? x + 16 : x);
    for (const x of poles) {
      frameAt(x, curb + side * 0.6);
      for (let i = 0; i < 8; i++) {
        const [a, b] = [(i / 8) * 6.2832, ((i + 1) / 8) * 6.2832];
        const p = (t: number, y: number, R: number): P3 => [Math.cos(t) * R, y, Math.sin(t) * R];
        quad("tuong", p(b, 0, 0.17), p(a, 0, 0.17), p(a, 8.6, 0.11), p(b, 8.6, 0.11), CONC);
      }
      box(-0.05, 0.05, 7.7, 7.8, -0.9, 0.9, DARK);
    }
    for (let i = 1; i < poles.length; i++) {
      const [a, b] = [poles[i - 1], poles[i]];
      frameAt(fwd ? a : b, curb + side * 0.6);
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
  return { geos, trees, bikes, glow };
}
