// Vật ngoài trời của Cơ sở N nhìn từ mặt đường: ô tô, nhà để xe mái tôn, trạm xe buýt, đèn đường, khối tượng.
import type { BufferGeometry } from "three";
import { Frame, Mb, type Rgb, type V3 } from "./kit.ts";
import { lin } from "./n1.ts";

const UP = new Frame([0, 0, 0], [0, 1]);

/** Xe sedan bốn chỗ dài 4,3 m, đầu xe về +X. Trả sơn, kính, và phần bánh, đèn, nẹp (màu đỉnh). */
export function sedan(): { paint: BufferGeometry; glass: BufferGeometry; trim: BufferGeometry } {
  // Mặt cắt theo chiều dài: [x, vai xe, nóc, nửa rộng, nửa rộng nóc].
  const ST: [number, number, number, number, number][] = [
    [2.17, 0.5, 0.53, 0.62, 0.52],
    [2.1, 0.62, 0.68, 0.78, 0.66],
    [1.85, 0.72, 0.8, 0.87, 0.74],
    [1.4, 0.8, 0.89, 0.895, 0.76],
    [0.98, 0.85, 0.94, 0.9, 0.76],
    [0.32, 0.88, 1.38, 0.9, 0.62],
    [-0.1, 0.89, 1.46, 0.9, 0.64],
    [-0.95, 0.9, 1.45, 0.9, 0.63],
    [-1.62, 0.92, 1.08, 0.89, 0.7],
    [-1.72, 0.92, 1.04, 0.89, 0.72],
    [-2.08, 0.88, 0.99, 0.85, 0.7],
    [-2.17, 0.62, 0.72, 0.78, 0.64],
  ];
  const ring = ([x, belt, roof, w, wr]: (typeof ST)[number]): V3[] => {
    const half: [number, number][] = [
      [w * 0.93, 0.2],
      [w, 0.36],
      [w * 1.005, 0.58],
      [w * 0.965, belt],
      [wr * 1.02, roof - Math.min(0.06, (roof - belt) * 0.4)],
      [wr * 0.86, roof],
      [0, roof + 0.025],
    ];
    return [
      ...half.map(([z, y]): V3 => [x, y, z]),
      ...half
        .slice(0, -1)
        .reverse()
        .map(([z, y]): V3 => [x, y, -z]),
    ];
  };
  const paint = new Mb();
  const glass = new Mb();
  const trim = new Mb();
  const R = ST.map(ring);
  const n = R[0].length;
  const ids = R.map((g) => g.map((q) => paint.v(q, [0, 0, 0])));
  const tint: Rgb = [1, 1, 1];
  for (let i = 0; i + 1 < R.length; i++)
    for (let j = 0; j + 1 < n; j++) {
      const m = Math.min(j, n - 2 - j); // 0 sườn dưới … 3 kính bên, 4–5 nóc
      const cabin = i >= 4 && i <= 7;
      const isGlass = (m === 3 && cabin && i !== 4 && i !== 7) || (m >= 4 && (i === 4 || i === 7));
      if (isGlass) {
        const q = [R[i][j], R[i + 1][j], R[i + 1][j + 1], R[i][j + 1]];
        const c = q.reduce(
          (a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4],
          [0, 0, 0],
        );
        const k = 0.94;
        const s = q.map((p) => p.map((v, a) => c[a] + (v - c[a]) * k) as V3);
        glass.quad(s[3], s[2], s[1], s[0], { c: tint });
        // Nền sơn đen quanh kính (cột, gioăng).
        trim.quad(q[3], q[2], q[1], q[0], { c: lin("#17191c") });
        continue;
      }
      const [a, b, c, d] = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]];
      paint.i.push(a, c, b, a, d, c);
    }
  // Bịt đầu và đuôi.
  for (const [g, s] of [
    [0, 1],
    [R.length - 1, -1],
  ] as const) {
    const b = R[g].map((q) => paint.v(q, [s, 0, 0]));
    for (let j = 1; j + 1 < b.length; j++)
      paint.i.push(...(s > 0 ? [b[0], b[j], b[j + 1]] : [b[0], b[j + 1], b[j]]));
  }
  const pg = paint.geo();
  pg.computeVertexNormals();
  // Bánh, hốc bánh, đèn, lưới tản nhiệt, cản, gương, tay nắm.
  const rubber = lin("#1b1c1e");
  const rim = lin("#b9bdc2");
  for (const x of [1.33, -1.32])
    for (const s of [-1, 1]) {
      const z = 0.9 * s;
      trim.rod([x, 0.37, z * 0.7], [x, 0.37, z * 1.012], 0.4, 18, lin("#0c0d0e"), 0.4);
      disc(trim, [x, 0.37, z * 1.013], 0.4, s, lin("#0c0d0e"));
      trim.rod([x, 0.32, z * 0.75], [x, 0.32, z * 1.03], 0.32, 18, rubber);
      disc(trim, [x, 0.32, z * 1.031], 0.32, s, rubber);
      disc(trim, [x, 0.32, z * 1.036], 0.21, s, rim);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        disc(
          trim,
          [x + Math.cos(a) * 0.125, 0.32 + Math.sin(a) * 0.125, z * 1.04],
          0.05,
          s,
          lin("#2a2c2f"),
          8,
        );
      }
      disc(trim, [x, 0.32, z * 1.042], 0.045, s, lin("#6d7278"), 8);
    }
  for (const s of [-1, 1]) {
    trim.box(UP, 1.98, 2.13, 0.56, 0.66, s * 0.62 - 0.14, s * 0.62 + 0.14, {
      b: 0.02,
      c: lin("#eef3f7"),
    });
    trim.box(UP, -2.13, -2.02, 0.66, 0.8, s * 0.62 - 0.16, s * 0.62 + 0.16, {
      b: 0.02,
      c: lin("#b3201c"),
    });
    trim.box(UP, 0.62, 0.78, 0.92, 1.04, s * 1.0 - 0.09, s * 1.0 + 0.09, {
      b: 0.03,
      c: lin("#23262a"),
    });
    trim.box(UP, -2.0, 1.95, 0.19, 0.25, s * 0.86 - 0.03, s * 0.86 + 0.03, { b: 0.01, c: rubber });
  }
  trim.box(UP, 2.12, 2.185, 0.3, 0.46, -0.5, 0.5, { b: 0.015, c: rubber });
  trim.box(UP, 2.17, 2.195, 0.33, 0.43, -0.24, 0.24, { b: 0.005, c: lin("#e9e9e4") });
  trim.box(UP, -2.17, -2.13, 0.36, 0.46, -0.24, 0.24, { b: 0.005, c: lin("#e9e9e4") });
  return { paint: pg, glass: glass.geo(), trim: trim.geo() };
}

function disc(mb: Mb, c: V3, r: number, s: number, col: Rgb, seg = 16): void {
  const nn: V3 = [0, 0, s];
  const o = mb.v(c, nn, [0, 0], col);
  const ids = Array.from({ length: seg }, (_, k) => {
    const a = (k / seg) * Math.PI * 2;
    return mb.v([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]], nn, [0, 0], col);
  });
  ids.forEach((q, k) => {
    const w = ids[(k + 1) % seg];
    mb.i.push(...(s > 0 ? [o, q, w] : [o, w, q]));
  });
}

/**
 * Nhà để xe mái tôn sóng (Bãi giảng đường): `f` là khung giữa mép trước (z ra phía sân), rộng `w`, sâu `d`.
 * Mái dốc về sau, sóng tôn 0,24 m, cột thép hộp có bản mã, xà gồ dưới mái, máng nước mép sau.
 */
export function shed(roof: Mb, steel: Mb, f: Frame, w: number, d: number): void {
  const hF = 3.15;
  const hB = 2.65;
  const y = (z: number) => hF + ((hB - hF) * -z) / d;
  const n = Math.round(w / 0.24);
  const zz = [0.35, -d - 0.25];
  // Tôn sóng: bốn mặt mỗi sóng, vẽ cả mặt dưới.
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + (w * i) / n;
    const p = w / n;
    const prof: [number, number][] = [
      [0, 0],
      [0.14 * p, 0.045],
      [0.36 * p, 0.045],
      [0.5 * p, 0],
      [p, 0],
    ];
    for (let k = 0; k + 1 < prof.length; k++) {
      const [a, ya] = prof[k];
      const [b, yb] = prof[k + 1];
      const A = f.pt(x0 + a, y(zz[0]) + 0.16 + ya, zz[0]);
      const B = f.pt(x0 + b, y(zz[0]) + 0.16 + yb, zz[0]);
      const C = f.pt(x0 + b, y(zz[1]) + 0.16 + yb, zz[1]);
      const D = f.pt(x0 + a, y(zz[1]) + 0.16 + ya, zz[1]);
      roof.quad(A, B, C, D);
      roof.quad(D, C, B, A, { c: [0.62, 0.62, 0.63] });
    }
  }
  const beam = (a: V3, b: V3, t: number) => steel.rod(a, b, t, 4);
  const bays = Math.max(1, Math.round(w / 3.6));
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + 0.25 + ((w - 0.5) * i) / bays;
    for (const z of [-0.6, -d + 0.5]) {
      steel.box(f, x - 0.05, x + 0.05, 0.14, y(z) + 0.02, z - 0.05, z + 0.05, {
        b: 0.008,
        skip: "td",
      });
      steel.box(f, x - 0.14, x + 0.14, 0.12, 0.165, z - 0.14, z + 0.14, { b: 0.006, skip: "d" });
      for (const s of [-1, 1])
        beam(
          f.pt(x, y(z) - 0.55, z),
          f.pt(
            x + s * 0.5 * (i === 0 ? Math.max(0, s) : i === bays ? Math.max(0, -s) : 1),
            y(z) - 0.02,
            z,
          ),
          0.028,
        );
    }
    // Kèo dốc theo chiều sâu.
    const [a, b] = [f.pt(x, y(0.25) + 0.05, 0.25), f.pt(x, y(-d - 0.15) + 0.05, -d - 0.15)];
    beam(a, b, 0.075);
  }
  for (let k = 0; k < 6; k++) {
    const z = 0.2 - ((d + 0.3) * k) / 5;
    steel.box(f, -w / 2, w / 2, y(z) + 0.1, y(z) + 0.16, z - 0.03, z + 0.03, { b: 0, skip: "t" });
  }
  // Diềm mép trước và máng nước mép sau.
  steel.box(f, -w / 2 - 0.02, w / 2 + 0.02, y(0.35) + 0.08, y(0.35) + 0.24, 0.35, 0.39, {
    b: 0.01,
  });
  steel.box(f, -w / 2 - 0.02, w / 2 + 0.02, y(-d) + 0.02, y(-d) + 0.18, -d - 0.4, -d - 0.24, {
    b: 0.02,
  });
}

/** Mái bạt căng nhỏ trước nhà để xe: tấm võng màu trên bốn cọc. */
export function sail(cloth: Mb, steel: Mb, f: Frame, w: number, d: number): void {
  const N = 6;
  const h = (i: number, j: number) => {
    const u = i / N;
    const v = j / N;
    const sag = 0.35 * 4 * Math.max(u * (1 - u), v * (1 - v));
    return 3.0 + 0.35 * v - sag * 0.5;
  };
  const pt = (i: number, j: number) => f.pt(-w / 2 + (w * i) / N, h(i, j), -d / 2 + (d * j) / N);
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      cloth.quad(pt(i, j + 1), pt(i + 1, j + 1), pt(i + 1, j), pt(i, j));
      cloth.quad(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1), { c: [0.7, 0.7, 0.7] });
    }
  for (const [i, j] of [
    [0, 0],
    [N, 0],
    [0, N],
    [N, N],
  ]) {
    const p = pt(i, j);
    steel.rod([p[0], 0.14, p[2]], [p[0], p[1] + 0.05, p[2]], 0.045, 8);
  }
}

/** Trạm xe buýt: khung thép xám sẫm ba nhịp, mái tôn mỏng, hai bảng thông tin, ghế băng (ảnh trạm trong trường). */
export function busStop(steel: Mb, paint: Mb, f: Frame): void {
  const W = 6.6;
  const D = 1.5;
  for (const x of [-W / 2, -W / 6 - 0.6, W / 6, W / 2]) {
    steel.box(f, x - 0.06, x + 0.06, 0.14, 2.6, -D / 2, -D / 2 + 0.14, { b: 0.012, skip: "d" });
    steel.rod(f.pt(x, 2.25, -D / 2 + 0.1), f.pt(x, 2.62, D / 2 + 0.2), 0.03, 6);
  }
  steel.box(f, -W / 2 - 0.35, W / 2 + 0.35, 2.62, 2.7, -D / 2 - 0.25, D / 2 + 0.35, { b: 0.02 });
  for (let i = 0; i < 24; i++) {
    const x = -W / 2 - 0.3 + (i * (W + 0.6)) / 23;
    steel.box(f, x - 0.03, x + 0.03, 2.7, 2.75, -D / 2 - 0.25, D / 2 + 0.35, {
      b: 0.01,
      skip: "d",
    });
  }
  for (const y of [0.35, 2.35])
    steel.box(f, -W / 2, W / 2, y, y + 0.07, -D / 2 + 0.02, -D / 2 + 0.1, { b: 0.01 });
  const board = (x0: number, x1: number, bands: [number, number, Rgb][]) => {
    steel.box(f, x0, x1, 0.45, 2.3, -D / 2 + 0.03, -D / 2 + 0.1, { b: 0.01 });
    for (const [a, b, c] of bands) paint.face(f, x0 + 0.05, x1 - 0.05, a, b, -D / 2 + 0.105, { c });
  };
  board(-W / 2 + 0.12, -W / 6 - 0.72, [
    [0.5, 1.95, lin("#eef1ec")],
    [1.95, 2.25, lin("#efc53f")],
  ]);
  for (let k = 0; k < 7; k++)
    paint.face(
      f,
      -W / 2 + 0.3,
      -W / 2 + 0.75 + (k % 3) * 0.25,
      0.7 + k * 0.17,
      0.75 + k * 0.17,
      -D / 2 + 0.11,
      { c: lin("#7b8a92") },
    );
  board(-W / 6 - 0.48, W / 6 - 0.12, [
    [0.5, 0.75, lin("#2fa66a")],
    [0.75, 2.25, lin("#d5efe0")],
  ]);
  paint.face(f, -0.95, 0.15, 1.75, 2.0, -D / 2 + 0.112, { c: lin("#17804c") });
  paint.face(f, -0.75, -0.1, 0.95, 1.55, -D / 2 + 0.112, { c: lin("#ffffff") });
  for (const [a, b] of [
    [-W / 6 - 0.4, W / 6 - 0.2],
    [W / 6 + 0.2, W / 2 - 0.2],
  ]) {
    steel.rod(f.pt(a, 0.62, -0.15), f.pt(b, 0.62, -0.15), 0.035, 8);
    steel.rod(f.pt(a, 0.62, -0.38), f.pt(b, 0.62, -0.38), 0.035, 8);
    for (const x of [a + 0.15, b - 0.15])
      steel.rod(f.pt(x, 0.14, -0.27), f.pt(x, 0.62, -0.27), 0.03, 6);
  }
}

/** Đèn đường cong một tay cần cao 6,5 m, chân đế gang có gờ (dọc đường nội bộ). */
export function armLamp(): { body: BufferGeometry; lens: BufferGeometry } {
  const b = new Mb();
  const l = new Mb();
  b.rod([0, 0.1, 0], [0, 0.32, 0], 0.2, 12, [1, 1, 1], 0.17);
  b.rod([0, 0.32, 0], [0, 0.42, 0], 0.14, 12, [1, 1, 1], 0.12);
  b.rod([0, 0.42, 0], [0, 1.25, 0], 0.105, 12, [1, 1, 1], 0.095);
  b.rod([0, 1.25, 0], [0, 1.32, 0], 0.13, 12);
  b.rod([0, 1.32, 0], [0, 6.0, 0], 0.075, 10, [1, 1, 1], 0.045);
  let p: V3 = [0, 6.0, 0];
  for (let k = 1; k <= 7; k++) {
    const t = k / 7;
    const q: V3 = [1.65 * t ** 1.5, 6.0 + 0.62 * Math.sin((t * Math.PI) / 2), 0];
    b.rod(p, q, 0.042 - 0.012 * t, 7);
    p = q;
  }
  b.box(UP, 1.5, 2.2, 6.56, 6.66, -0.13, 0.13, { b: 0.035 });
  l.box(UP, 1.62, 2.12, 6.545, 6.565, -0.09, 0.09, { b: 0.005 });
  return { body: b.geo(), lens: l.geo() };
}
