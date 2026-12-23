// Nền của chặng N → B (`chang.ts`): lòng đường, dải phân cách, hè, cầu qua sông, bờ kè, đèn đường và các tòa nhà ở đường
// chân trời. Dựng bằng mã theo hệ (s, d) dọc đường; nhà phố hai bên ở `pho.ts`. Hàm thuần trả về hình theo vật liệu.
import { BufferGeometry, Color, Float32BufferAttribute } from "three";
import {
  at,
  CROSS,
  DIR,
  KERB,
  MEDIAN,
  RIVER,
  ROAD_L,
  ROAD_R,
  roadY,
  S_B,
  S_END,
  S_FROM,
  SIDE,
  WALK,
} from "./chang";

export type NenMat =
  | "duong"
  | "vach"
  | "bovia"
  | "viahe"
  | "co"
  | "betong"
  | "thep"
  | "ke"
  | "bong"
  | "thap0"
  | "thap1"
  | "thap2"
  | "mai";
type Buf = { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] };
type Rgb = readonly [number, number, number];
/** Điểm theo (s, d, y tuyệt đối). */
type Q = readonly [number, number, number];

const lin = (hex: string): Rgb => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};
const WHITE: Rgb = [1, 1, 1];
const zip = (v: number[]) => v.slice(1).map((b, i): [number, number] => [v[i], b]);
/** Mép hai đầu cầu và hè cầu. */
const DECK: [number, number] = [-30, 6];
export const WATER_LEVEL = -1.35;

/** Hè có mặt ở quãng s, bên nào (1 phải, −1 trái)? Bỏ ở đường ngang; sân Cơ sở B có hè riêng trong mô hình. */
const B_WALK: [number, number] = [S_B - 24, CROSS[1][0]];

export function groundGeometry(): {
  geos: Record<NenMat, BufferGeometry>;
  lamps: [number, number][];
  trees: [number, number, number][];
  /** Khúc hàng rào 2 m trên dải phân cách: (s, d). */
  hedges: [number, number][];
} {
  const names: NenMat[] = [
    "duong",
    "vach",
    "bovia",
    "viahe",
    "co",
    "betong",
    "thep",
    "ke",
    "bong",
    "thap0",
    "thap1",
    "thap2",
    "mai",
  ];
  const buf = Object.fromEntries(
    names.map((n) => [n, { pos: [], nor: [], uv: [], col: [], idx: [] } as Buf]),
  ) as unknown as Record<NenMat, Buf>;
  let seed = 517;
  const r = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  /** Tứ giác qua bốn điểm, mặt ngửa về phía `out` (trong hệ s, y, d). */
  const quad = (
    m: NenMat,
    p: readonly [Q, Q, Q, Q],
    out: readonly [number, number, number],
    col: Rgb = WHITE,
    uv?: readonly number[],
  ) => {
    const w = p.map(([s, d, y]) => {
      const [x, z] = at(s, d);
      return [x, y, z];
    });
    const n0 = out[0];
    const nx = DIR[0] * n0 + SIDE[0] * out[2];
    const nz = DIR[1] * n0 + SIDE[1] * out[2];
    const g = buf[m];
    const q = g.pos.length / 3;
    const e1 = [w[1][0] - w[0][0], w[1][1] - w[0][1], w[1][2] - w[0][2]];
    const e2 = [w[2][0] - w[0][0], w[2][1] - w[0][1], w[2][2] - w[0][2]];
    const c = [
      e1[1] * e2[2] - e1[2] * e2[1],
      e1[2] * e2[0] - e1[0] * e2[2],
      e1[0] * e2[1] - e1[1] * e2[0],
    ];
    const l = Math.hypot(c[0], c[1], c[2]) || 1;
    const dir = c[0] * nx + c[1] * out[1] + c[2] * nz >= 0 ? 1 : -1;
    w.forEach((v, i) => {
      g.pos.push(v[0], v[1], v[2]);
      g.nor.push((c[0] / l) * dir, (c[1] / l) * dir, (c[2] / l) * dir);
      g.col.push(col[0], col[1], col[2]);
      if (uv) g.uv.push(uv[i * 2], uv[i * 2 + 1]);
      else if (Math.abs(out[1]) > 0.7) g.uv.push(p[i][0] / 2, p[i][1] / 2);
      else g.uv.push((p[i][0] + p[i][1]) / 2, p[i][2] / 2);
    });
    if (dir > 0) g.idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    else g.idx.push(q, q + 2, q + 1, q, q + 3, q + 2);
  };
  /** Dải dọc đường từ s0 tới s1, mép d0 → d1, cao h0, h1 so với mặt đường: chia đoạn theo độ vồng của cầu. */
  const strip = (
    m: NenMat,
    s0: number,
    s1: number,
    d0: number,
    h0: number,
    d1: number,
    h1: number,
    out: readonly [number, number, number] = [0, 1, 0],
    col: Rgb = WHITE,
  ) => {
    let s = s0;
    while (s < s1 - 1e-6) {
      // Mốc chia đoạn chung cho mọi dải (tính từ S_FROM): vạch sơn gãy đúng chỗ mặt đường gãy nên không chìm.
      const step = s >= 412 - 1e-6 && s < 560 ? 4 : 24;
      const k = Math.floor((s - S_FROM) / step + 1e-6) + 1;
      const e = Math.min(s1, S_FROM + k * step, s < 412 ? 412 : s < 560 ? 560 : s1);
      const [a, b] = [roadY(s), roadY(e)];
      quad(
        m,
        [
          [s, d0, a + h0],
          [e, d0, b + h0],
          [e, d1, b + h1],
          [s, d1, a + h1],
        ],
        out,
        col,
      );
      s = e;
    }
  };
  /** Khối hộp thẳng theo trục đường. */
  const box = (
    m: NenMat,
    s0: number,
    s1: number,
    d0: number,
    d1: number,
    y0: number,
    y1: number,
    col: Rgb = WHITE,
  ) => {
    quad(
      m,
      [
        [s0, d1, y0],
        [s1, d1, y0],
        [s1, d1, y1],
        [s0, d1, y1],
      ],
      [0, 0, 1],
      col,
    );
    quad(
      m,
      [
        [s0, d0, y0],
        [s1, d0, y0],
        [s1, d0, y1],
        [s0, d0, y1],
      ],
      [0, 0, -1],
      col,
    );
    quad(
      m,
      [
        [s0, d0, y0],
        [s0, d1, y0],
        [s0, d1, y1],
        [s0, d0, y1],
      ],
      [-1, 0, 0],
      col,
    );
    quad(
      m,
      [
        [s1, d0, y0],
        [s1, d1, y0],
        [s1, d1, y1],
        [s1, d0, y1],
      ],
      [1, 0, 0],
      col,
    );
    quad(
      m,
      [
        [s0, d0, y1],
        [s1, d0, y1],
        [s1, d1, y1],
        [s0, d1, y1],
      ],
      [0, 1, 0],
      col,
    );
    quad(
      m,
      [
        [s0, d0, y0],
        [s1, d0, y0],
        [s1, d1, y0],
        [s0, d1, y0],
      ],
      [0, -1, 0],
      col,
    );
  };
  /** Trụ tròn đứng, thon dần. */
  const pole = (
    m: NenMat,
    s: number,
    d: number,
    y0: number,
    y1: number,
    r0: number,
    r1: number,
    col: Rgb,
  ) => {
    const N = 10;
    for (let i = 0; i < N; i++) {
      const [a, b] = [(i / N) * 6.28319, ((i + 1) / N) * 6.28319];
      const p = (t: number, rr: number, y: number): Q => [
        s + Math.cos(t) * rr,
        d + Math.sin(t) * rr,
        y,
      ];
      quad(
        m,
        [p(a, r0, y0), p(b, r0, y0), p(b, r1, y1), p(a, r1, y1)],
        [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)],
        col,
      );
    }
  };

  /* ---------- lòng đường, vạch ---------- */
  for (const [a, b] of [ROAD_L, ROAD_R]) strip("duong", S_FROM, S_END, a, 0, b, 0);
  const paint = (s0: number, s1: number, d0: number, d1: number, c: Rgb = WHITE) =>
    strip("vach", s0, s1, d0, 0.012, d1, 0.012, [0, 1, 0], c);
  const zebra: [number, number][] = [
    [S_B - 34, S_B - 29.5],
    [CROSS[1][1] + 2, CROSS[1][1] + 6.5],
    [CROSS[0][0] - 6.5, CROSS[0][0] - 2],
  ];
  const inZebra = (s: number) => zebra.some(([a, b]) => s > a - 4 && s < b + 1.5);
  for (let s = S_FROM + 4; s < S_END; s += 12)
    for (const d of [-3, -20])
      if (!inZebra(s) && !inZebra(s + 5)) paint(s, s + 5, d - 0.08, d + 0.08);
  for (const d of [2.6, -8.6, -13.4, -26.6]) paint(S_FROM + 30, S_END, d - 0.07, d + 0.07);
  for (const [a, b] of zebra)
    for (const [d0, d1] of [ROAD_L, ROAD_R])
      for (let d = d0 + 0.7; d < d1 - 0.8; d += 1.05) paint(a, b, d, d + 0.55);

  /* ---------- dải phân cách ---------- */
  const [m0, m1] = MEDIAN;
  const cuts = [...zebra.map(([a, b]) => [a - 0.6, b + 0.6] as [number, number])].sort(
    (p, q) => p[0] - q[0],
  );
  let from = S_FROM;
  for (const [a, b] of [...cuts, [S_END, S_END] as [number, number]]) {
    if (a > from) {
      const y = (s: number) => roadY(s);
      strip("bovia", from, a, m0, KERB + 0.04, m0 + 0.22, KERB + 0.04);
      strip("bovia", from, a, m1 - 0.22, KERB + 0.04, m1, KERB + 0.04);
      strip("bovia", from, a, m0, 0, m0, KERB + 0.04, [0, 0, -1]);
      strip("bovia", from, a, m1, 0, m1, KERB + 0.04, [0, 0, 1]);
      strip("co", from, a, m0 + 0.22, KERB + 0.06, m1 - 0.22, KERB + 0.06);
      for (const [s, o] of [
        [from, -1],
        [a, 1],
      ] as const)
        quad(
          "bovia",
          [
            [s, m0, y(s)],
            [s, m1, y(s)],
            [s, m1, y(s) + KERB + 0.06],
            [s, m0, y(s) + KERB + 0.06],
          ],
          [o, 0, 0],
        );
    }
    from = b;
  }

  /* ---------- hè hai bên phố, đường ngang ---------- */
  const edges = [
    { d: ROAD_R[1], out: 1 },
    { d: ROAD_L[0], out: -1 },
  ] as const;
  for (const { d, out } of edges) {
    const skip: [number, number][] = [...CROSS];
    if (out > 0) skip.push(B_WALK);
    skip.sort((p, q) => p[0] - q[0]);
    let a0 = 556;
    for (const [a, b] of [...skip, [S_END, S_END] as [number, number]]) {
      if (a > a0) {
        strip("bovia", a0, a, d, KERB, d + out * 0.2, KERB);
        strip("bovia", a0, a, d, -0.05, d, KERB, [0, 0, -out]);
        strip("viahe", a0, a, d + out * 0.2, KERB, d + out * (WALK + 1), KERB);
        for (const [s, o] of [
          [a0, -1],
          [a, 1],
        ] as const)
          quad(
            "bovia",
            [
              [s, d, roadY(s) - 0.05],
              [s, d + out * (WALK + 1), roadY(s) - 0.05],
              [s, d + out * (WALK + 1), roadY(s) + KERB],
              [s, d, roadY(s) + KERB],
            ],
            [o, 0, 0],
          );
      }
      a0 = b;
    }
    for (const [a, b] of CROSS) {
      strip("duong", a - 1, b + 1, d, -0.004, d + out * 130, -0.004);
      const mid = (a + b) / 2;
      for (let x = 6; x < 120; x += 9)
        strip("vach", mid - 0.07, mid + 0.07, d + out * x, 0.01, d + out * (x + 3.5), 0.01);
    }
  }

  // Góc phố trước Cơ sở B: hè của mô hình bo tròn vào đường ngang, phần còn lại là mặt đường.
  strip("duong", S_B + 19, CROSS[1][0] - 1, ROAD_R[1], -0.004, ROAD_R[1] + 60, -0.004);

  // Đại lộ của khuôn viên hẹp hơn lòng đường mới 2,4 m: bó vỉa lượn dần ra, khoảng giữa là cỏ.
  {
    const edge = (x: number) => {
      const t = Math.min(1, Math.max(0, (x - S_FROM) / 34));
      return 0.58 + (ROAD_R[1] - 0.58) * t * t * (3 - 2 * t);
    };
    const N = 20;
    for (let i = 0; i < N; i++) {
      const [a, b] = [S_FROM + (34 * i) / N, S_FROM + (34 * (i + 1)) / N];
      const [p, q] = [edge(a), edge(b)];
      const [ya, yb] = [roadY(a) + KERB, roadY(b) + KERB];
      quad(
        "bovia",
        [
          [a, p, ya - 0.24],
          [b, q, yb - 0.24],
          [b, q, yb],
          [a, p, ya],
        ],
        [0, 0, -1],
      );
      quad(
        "bovia",
        [
          [a, p, ya],
          [b, q, yb],
          [b, q + 0.2, yb],
          [a, p + 0.2, ya],
        ],
        [0, 1, 0],
      );
      quad(
        "co",
        [
          [a, p + 0.2, ya + 0.02],
          [b, q + 0.2, yb + 0.02],
          [b, ROAD_R[1] + 0.2, yb + 0.02],
          [a, ROAD_R[1] + 0.2, ya + 0.02],
        ],
        [0, 1, 0],
      );
    }
  }

  /* ---------- cầu ---------- */
  const [b0, b1] = [430, 546];
  // Lề đường nối vào cầu, hè cầu, gờ chắn, lan can.
  for (const side of [1, -1] as const) {
    const inner = side > 0 ? ROAD_R[1] : ROAD_L[0];
    const outer = side > 0 ? DECK[1] : DECK[0];
    strip("bovia", S_FROM, 556, inner, KERB, inner + side * 0.2, KERB);
    strip("bovia", S_FROM, 556, inner, -0.05, inner, KERB, [0, 0, -side]);
    strip("viahe", S_FROM, 556, inner + side * 0.2, KERB, outer, KERB);
    // Gờ bê tông chân lan can, mặt bên dầm.
    strip("betong", b0, b1, outer - side * 0.28, KERB, outer - side * 0.28, 0.52, [0, 0, -side]);
    strip("betong", b0, b1, outer - side * 0.3, 0.52, outer + side * 0.1, 0.52);
    strip("betong", b0, b1, outer + side * 0.1, 0.52, outer + side * 0.1, -0.9, [0, 0, side]);
    strip("betong", b0, b1, outer + side * 0.1, -0.9, outer - side * 2, -1.35, [0, -1, 0]);
    // Lan can: cột thép bản, tay vịn tròn, bốn thanh ngang.
    const c = lin("#d8dcdc");
    const rail = outer - side * 0.1;
    for (let s = b0 + 1; s < b1; s += 2.4) {
      const y = roadY(s);
      box("thep", s - 0.03, s + 0.03, rail - 0.06, rail + 0.06, y + 0.5, y + 1.24, c);
    }
    for (const [h, t] of [
      [0.68, 0.018],
      [0.84, 0.018],
      [1.0, 0.018],
      [1.22, 0.04],
    ]) {
      strip("thep", b0, b1, rail - t, h, rail - t, h + t * 2, [0, 0, -1], c);
      strip("thep", b0, b1, rail + t, h, rail + t, h + t * 2, [0, 0, 1], c);
      strip("thep", b0, b1, rail - t, h + t * 2, rail + t, h + t * 2, [0, 1, 0], c);
      strip("thep", b0, b1, rail - t, h, rail + t, h, [0, -1, 0], c);
    }
    // Trụ đầu cầu.
    for (const s of [b0 - 0.5, b1 + 0.5]) {
      const y = roadY(s);
      box("betong", s - 0.6, s + 0.6, outer - 0.5, outer + 0.5, y - 0.4, y + 1.55);
      box("bovia", s - 0.7, s + 0.7, outer - 0.6, outer + 0.6, y + 1.55, y + 1.68);
    }
    // Mái taluy đường dẫn hai đầu cầu.
    strip("co", S_FROM, b0, outer, KERB, outer + side * 7, -0.35);
    strip("co", b1, 566, outer, KERB, outer + side * 7, -0.35);
  }
  // Đáy bản, trụ cầu.
  strip("betong", b0, b1, DECK[0] + 2, -1.35, DECK[1] - 2, -1.35, [0, -1, 0]);
  for (const s of [472, 488, 504])
    for (const d of [-26, -12, 2]) {
      pole("betong", s, d, -4, roadY(s) - 1.9, 0.75, 0.75, WHITE);
      box("betong", s - 1, s + 1, d - 4, d + 4, roadY(s) - 1.95, roadY(s) - 1.33);
    }

  /* ---------- bờ sông, mặt đất hai phía ---------- */
  const FAR = 900;
  const Y0 = -0.06;
  const [w0, w1] = RIVER;
  for (const [edge, dir] of [
    [w0, 1],
    [w1, -1],
  ] as const) {
    for (let d = -FAR; d < FAR; d += 60) {
      const e = d + 60;
      quad(
        "bovia",
        [
          [edge, d, Y0 + 0.42],
          [edge, e, Y0 + 0.42],
          [edge - dir * 0.6, e, Y0 + 0.42],
          [edge - dir * 0.6, d, Y0 + 0.42],
        ],
        [0, 1, 0],
      );
      quad(
        "ke",
        [
          [edge, d, Y0 + 0.42],
          [edge, e, Y0 + 0.42],
          [edge + dir * 3.4, e, -2.2],
          [edge + dir * 3.4, d, -2.2],
        ],
        [dir * 0.6, 0.8, 0],
      );
      quad(
        "bovia",
        [
          [edge - dir * 0.6, d, Y0 + 0.42],
          [edge - dir * 0.6, e, Y0 + 0.42],
          [edge - dir * 0.6, e, Y0],
          [edge - dir * 0.6, d, Y0],
        ],
        [-dir, 0, 0],
      );
      // Đường dạo ven sông.
      const [p0, p1] = [edge - dir * 0.6, edge - dir * 5.6];
      if (e < DECK[0] - 6 || d > DECK[1] + 6)
        quad(
          "viahe",
          [
            [p0, d, Y0 + 0.05],
            [p0, e, Y0 + 0.05],
            [p1, e, Y0 + 0.05],
            [p1, d, Y0 + 0.05],
          ],
          [0, 1, 0],
        );
    }
  }
  const land = (s0: number, s1: number, d0: number, d1: number, y = Y0) => {
    for (let s = s0; s < s1; s += 60)
      for (let d = d0; d < d1; d += 60)
        quad(
          "co",
          [
            [s, d, y],
            [Math.min(s1, s + 60), d, y],
            [Math.min(s1, s + 60), Math.min(d1, d + 60), y],
            [s, Math.min(d1, d + 60), y],
          ],
          [0, 1, 0],
        );
  };
  land(S_FROM + 2, w0 - 0.6, DECK[1] + 7, FAR, Y0 - 0.02);
  land(S_FROM + 2, w0 - 0.6, -FAR, DECK[0] - 7, Y0 - 0.02);
  land(w1 + 0.6, 1900, -FAR, FAR, Y0 - 0.06);

  /* ---------- đèn đường giữa dải phân cách: cột đôi ---------- */
  const lamps: [number, number][] = [];
  const steel = lin("#6d7376");
  const mid = (m0 + m1) / 2;
  for (let s = S_FROM + 14; s < S_END - 20; s += 31) {
    const x = zebra.some(([a, b]) => s > a - 1 && s < b + 1) ? s + 8 : s;
    const y = roadY(x) + KERB;
    const H = 9.2;
    pole("thep", x, mid, y, y + 0.9, 0.16, 0.14, steel);
    pole("thep", x, mid, y + 0.9, y + H, 0.1, 0.06, steel);
    for (const o of [1, -1]) {
      box(
        "thep",
        x - 0.04,
        x + 0.04,
        Math.min(mid, mid + o * 2.5),
        Math.max(mid, mid + o * 2.5),
        y + H - 0.1,
        y + H - 0.02,
        steel,
      );
      const c = mid + o * 2.9;
      box("thep", x - 0.15, x + 0.15, c - 0.55, c + 0.55, y + H - 0.13, y + H - 0.02, steel);
      quad(
        "bong",
        [
          [x - 0.12, c - 0.48, y + H - 0.14],
          [x + 0.12, c - 0.48, y + H - 0.14],
          [x + 0.12, c + 0.48, y + H - 0.14],
          [x - 0.12, c + 0.48, y + H - 0.14],
        ],
        [0, -1, 0],
      );
      lamps.push([x, c]);
    }
  }

  /* ---------- nhà cao tầng ở xa ---------- */
  // Mỗi tòa: thân có ô cửa theo tầng 3,4 m và bước 3,2 m, khối tum trên mái; tòa cao có một bậc lùi.
  const TINT = ["#d9dde0", "#c9c4ba", "#b8c4cc", "#e6e0d4", "#a9b4ba", "#cfd6d2"].map(lin);
  const tower = (s: number, d: number, w: number, l: number, h: number) => {
    const m = (["thap0", "thap1", "thap2"] as const)[Math.floor(r() * 3)];
    const c = TINT[Math.floor(r() * TINT.length)];
    const body = (a: number, b: number, y0: number, y1: number) => {
      const u0 = Math.floor(r() * 16);
      const v0 = Math.floor(r() * 16);
      const face = (p: [Q, Q, Q, Q], out: [number, number, number], len: number) => {
        const [u, v] = [Math.round(len / 3.2) / 16, Math.round((y1 - y0) / 3.4) / 16];
        const [a0, c0] = [u0 / 16, v0 / 16];
        quad(m, p, out, c, [a0, c0, a0 + u, c0, a0 + u, c0 + v, a0, c0 + v]);
      };
      const [s0, s1, d0, d1] = [s - a, s + a, d - b, d + b];
      face(
        [
          [s0, d0, y0],
          [s0, d1, y0],
          [s0, d1, y1],
          [s0, d0, y1],
        ],
        [-1, 0, 0],
        b * 2,
      );
      face(
        [
          [s1, d0, y0],
          [s1, d1, y0],
          [s1, d1, y1],
          [s1, d0, y1],
        ],
        [1, 0, 0],
        b * 2,
      );
      face(
        [
          [s0, d0, y0],
          [s1, d0, y0],
          [s1, d0, y1],
          [s0, d0, y1],
        ],
        [0, 0, -1],
        a * 2,
      );
      face(
        [
          [s0, d1, y0],
          [s1, d1, y0],
          [s1, d1, y1],
          [s0, d1, y1],
        ],
        [0, 0, 1],
        a * 2,
      );
      quad(
        "mai",
        [
          [s0, d0, y1],
          [s1, d0, y1],
          [s1, d1, y1],
          [s0, d1, y1],
        ],
        [0, 1, 0],
        c,
      );
    };
    const cut = h > 70 && r() < 0.6 ? 0.72 : 1;
    body(l / 2, w / 2, 0, h * cut);
    if (cut < 1) body(l * 0.36, w * 0.36, h * cut, h);
    const k = cut < 1 ? 0.2 : 0.3;
    box("mai", s - l * k, s + l * k, d - w * k, d + w * k, h, h + 4 + r() * 3, c);
    if (h > 110) box("mai", s - 0.4, s + 0.4, d - 0.4, d + 0.4, h, h + 24, c);
  };
  // Nhà trung bình sau lưng dãy phố.
  for (let s = 600; s < 1240; s += 26 + r() * 22)
    for (const [a, b] of [
      [38, 90],
      [-112, -66],
    ]) {
      if (s > S_B - 40 && s < S_B + 50 && a > 0) continue;
      if (CROSS.some(([x, y]) => s > x - 16 && s < y + 16)) continue;
      if (r() < 0.72) tower(s, a + r() * (b - a), 14 + r() * 12, 14 + r() * 10, 21 + r() * 26);
    }
  // Dãy nhà ven sông, bờ phía thành phố.
  for (const o of [1, -1])
    for (let d = 60; d < 760; d += 28 + r() * 30)
      tower(
        560 + r() * 60,
        o > 0 ? d : -d - 30,
        16 + r() * 14,
        14 + r() * 12,
        16 + r() * 34 + (d > 260 ? r() * 40 : 0),
      );
  // Trung tâm thành phố: cao dần về giữa, chỗ con đường hướng tới.
  for (let i = 0; i < 64; i++) {
    const d = (r() - 0.5) * 1500;
    const s = 1290 + r() * 520;
    if (Math.abs(d + 12) < 34) continue;
    const mid2 = Math.exp(-((d / 420) ** 2));
    tower(s, d, 24 + r() * 22, 24 + r() * 20, 46 + r() * 60 + mid2 * (40 + r() * 130));
  }
  tower(1420, 74, 40, 40, 262);
  tower(1360, -112, 34, 34, 198);

  /* ---------- chỗ trồng cây ---------- */
  const trees: [number, number, number][] = [];
  for (let s = S_FROM + 8; s < S_END - 30; s += 15.5) {
    if (s > 440 && s < 540) continue;
    if (zebra.some(([a, b]) => s > a - 5 && s < b + 5)) continue;
    trees.push([s, mid, 8.5 + r() * 2.5]);
  }
  for (const [edge, dir] of [
    [w0, 1],
    [w1, -1],
  ] as const)
    for (const o of [1, -1])
      for (let d = 18; d < 330; d += 15 + r() * 8)
        trees.push([edge - dir * (8 + r() * 5), o > 0 ? d : -d - 26, 9 + r() * 5]);
  // Hàng rào hoa trang giữa các gốc cây; chừa hai đầu dải và chỗ băng qua đường.
  const hedges: [number, number][] = [];
  for (const [a, b] of zip(trees.filter((t) => t[1] === mid).map((t) => t[0]))) {
    if (b - a > 16) continue;
    for (let s = a + 2.6; s < b - 2.4; s += 2) hedges.push([s, mid]);
  }
  // Lề phải trước cầu và bãi cỏ cuối lòng đường đối diện.
  for (let s = S_FROM + 6; s < 436; s += 10) {
    trees.push([s, 16 + r() * 6, 9 + r() * 4]);
    trees.push([s, -42 - r() * 5, 9 + r() * 4]);
    trees.push([s + 4, -56 - r() * 8, 9 + r() * 4]);
  }

  const geos = {} as Record<NenMat, BufferGeometry>;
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
  return { geos, lamps, trees, hedges };
}
