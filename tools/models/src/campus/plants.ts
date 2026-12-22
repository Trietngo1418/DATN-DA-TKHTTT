// Cây của Cơ sở N, dựng cho máy quay tầm mặt đường: tán là nhiều lớp thẻ cành lá (alpha cắt) bám quanh từng chùm
// ở đầu cành, pháp tuyến tỏa từ tâm chùm và tâm tán nên nắng đổ thành khối; mỗi chùm có lõi sẫm đặc để
// không thấy thủng; thân có cành chia hai cấp. Đơn vị mét, gốc ở chân vật, Y lên.
import { type BufferGeometry, IcosahedronGeometry, Vector3 } from "three";
import { hash, Mb, noise2, type Rgb, type V3 } from "./kit.ts";
import { SOLID_UV } from "./tex.ts";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const a3 = (v: Vector3): V3 => [v.x, v.y, v.z];

function rand(seed: number): () => number {
  let k = 0;
  return () => hash(k++, seed, 991);
}

/**
 * Một thẻ lá vuông cạnh `s` tại `c`, mặt quay theo `dir` (lệch ngẫu nhiên), pháp tuyến chiếu sáng `n`. Chỉ vẽ
 * mặt trước: thẻ ở nửa khuất của tán tự bị bỏ.
 */
function card(
  mb: Mb,
  c: Vector3,
  dir: Vector3,
  n: Vector3,
  s: number,
  spin: number,
  col: Rgb,
): void {
  const w = dir.clone().normalize();
  const u = V(Math.abs(w.y) > 0.95 ? 1 : 0, Math.abs(w.y) > 0.95 ? 0 : 1, 0)
    .cross(w)
    .normalize();
  const v = w.clone().cross(u);
  const cs = Math.cos(spin) * s * 0.5;
  const sn = Math.sin(spin) * s * 0.5;
  const ex = u.clone().multiplyScalar(cs).addScaledVector(v, sn);
  const ey = u.clone().multiplyScalar(-sn).addScaledVector(v, cs);
  const p = (a: number, b: number) => a3(c.clone().addScaledVector(ex, a).addScaledVector(ey, b));
  const nn = a3(n);
  const ids = [
    mb.v(p(-1, -1), nn, [0, 1], col),
    mb.v(p(1, -1), nn, [1, 1], col),
    mb.v(p(1, 1), nn, [1, 0], col),
    mb.v(p(-1, 1), nn, [0, 0], col),
  ];
  mb.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
}

/** Khối lõi sẫm của một chùm lá: cầu méo ít mặt, lấy màu ở ô đặc của ảnh lá. */
function core(mb: Mb, c: Vector3, rx: number, ry: number, detail: number, shade: number): void {
  const g = new IcosahedronGeometry(1, detail);
  const p = g.getAttribute("position");
  const base = mb.p.length / 3;
  for (let i = 0; i < p.count; i++) {
    const q = V(p.getX(i), p.getY(i), p.getZ(i));
    const k = 0.86 + 0.28 * noise2(q.x * 2.2 + c.x * 3 + 7, q.z * 2.2 + q.y * 2.7 + c.y, 5);
    const n = q.clone().normalize();
    mb.v([c.x + q.x * rx * k, c.y + q.y * ry * k, c.z + q.z * rx * k], a3(n), SOLID_UV, [
      shade,
      shade,
      shade,
    ]);
    mb.i.push(base + i);
  }
}

export type TreeKind = 0 | 1 | 2;

/**
 * Cây tán cao 7–8 m. Loài 0: tán tròn dày (dầu, xà cừ non); 1: tán dù thưa, cành xòe (phượng, lim xẹt);
 * 2: tán xếp tầng ngang (bàng Đài Loan, có nhiều trong khuôn viên). `hi` cho cây sát tuyến máy quay.
 */
export function tree(
  kind: TreeKind,
  hi: boolean,
): { trunk: BufferGeometry; leaves: BufferGeometry } {
  const r = rand(400 + kind * 31);
  const wood = new Mb();
  const lv = new Mb();
  type Puff = { c: Vector3; r: number; flat: number };
  const puffs: Puff[] = [];
  const bark = (y: number): Rgb => {
    const k = 0.62 + 0.38 * Math.min(1, y / 2.2);
    return [k, k, k];
  };
  const limb = (a: Vector3, b: Vector3, r0: number, r1: number, seg: number) => {
    if (!hi) {
      // Bản nhẹ: một đoạn, bỏ cành con (khuất trong tán).
      if (r0 > (a.y > 4.5 ? 0.051 : 0.046)) wood.rod(a3(a), a3(b), r0, 3, bark(a.y), r1);
      return;
    }
    // Hai đoạn hơi cong lên giữa.
    const m = a
      .clone()
      .lerp(b, 0.5)
      .add(V((r() - 0.5) * 0.18, 0.14 * a.distanceTo(b), (r() - 0.5) * 0.18));
    wood.rod(a3(a), a3(m), r0, seg, bark(a.y), (r0 + r1) / 2);
    wood.rod(a3(m), a3(b), (r0 + r1) / 2, seg, bark(b.y), r1);
  };
  const seg = hi ? 8 : 4;
  const fork = kind === 2 ? 2.3 : kind === 1 ? 2.5 : 2.2;
  const lean = V((r() - 0.5) * 0.2, 0, (r() - 0.5) * 0.2);
  // Thân: loe ở gốc.
  wood.rod([0, -0.05, 0], [0, 0.35, 0], 0.27, seg, bark(0), 0.17);
  const top = V(lean.x, fork, lean.z);
  wood.rod([0, 0.35, 0], a3(top), 0.17, seg, bark(1), 0.13);
  if (kind === 2) {
    // Ngọn thẳng, bốn tầng cành ngang.
    const tip = V(lean.x * 2, 7.4, lean.z * 2);
    wood.rod(a3(top), a3(tip), 0.13, seg, bark(3), 0.03);
    const tiers = 5;
    for (let t = 0; t < tiers; t++) {
      const y = fork + 0.25 + t * 1.08;
      const reach = [2.35, 2.5, 2.05, 1.45, 0.75][t];
      const n = [6, 7, 6, 5, 3][t];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + t * 0.7 + r() * 0.4;
        const e = V(Math.cos(a) * reach, y + 0.28, Math.sin(a) * reach);
        limb(V(lean.x, y - 0.1, lean.z), e, 0.05, 0.02, hi ? 5 : 3);
        puffs.push({ c: e, r: 0.78 + r() * 0.22, flat: 0.42 });
        if (reach > 1.6)
          puffs.push({ c: V(e.x * 0.55, y + 0.24, e.z * 0.55), r: 0.72 + r() * 0.16, flat: 0.4 });
      }
    }
    puffs.push({ c: V(tip.x, 7.45, tip.z), r: 0.6, flat: 0.9 });
  } else {
    const main = kind === 1 ? 6 : 5;
    for (let k = 0; k < main; k++) {
      const a = (k / main) * Math.PI * 2 + r() * 0.6;
      const out = kind === 1 ? 1.75 + r() * 0.5 : 1.15 + r() * 0.35;
      const up = kind === 1 ? 1.55 + r() * 0.35 : 1.7 + r() * 0.6;
      const e = V(lean.x + Math.cos(a) * out, fork + up, lean.z + Math.sin(a) * out);
      limb(top, e, 0.1, 0.05, hi ? 6 : 4);
      const subs = 3;
      for (let s = 0; s < subs; s++) {
        const b = a + (s - 1) * 0.75 + (r() - 0.5) * 0.3;
        const l = kind === 1 ? 1.25 : 1.0;
        const e2 = V(
          e.x + Math.cos(b) * l * (0.8 + r() * 0.4),
          e.y + (kind === 1 ? 0.3 + r() * 0.35 : -0.35 + r() * 1.3),
          e.z + Math.sin(b) * l * (0.8 + r() * 0.4),
        );
        limb(e, e2, 0.045, 0.015, hi ? 4 : 3);
        puffs.push({
          c: e2,
          r: (kind === 1 ? 0.92 : 0.98) * (0.85 + r() * 0.3),
          flat: kind === 1 ? 0.52 : 0.82,
        });
      }
      puffs.push({
        c: V(e.x * 0.8, e.y + (kind === 1 ? 0.5 : 0.75), e.z * 0.8),
        r: kind === 1 ? 0.95 : 1.05,
        flat: kind === 1 ? 0.55 : 0.85,
      });
    }
    // Đỉnh tán.
    const crownY = kind === 1 ? fork + 2.5 : fork + 3.2;
    for (let k = 0; k < (kind === 1 ? 3 : 5); k++) {
      const a = (k / 5) * Math.PI * 2 + r();
      const d = kind === 1 ? 0.8 : 0.7;
      puffs.push({
        c: V(Math.cos(a) * d, crownY + (r() - 0.3) * 0.5, Math.sin(a) * d),
        r: 1.0,
        flat: 0.75,
      });
    }
    if (kind === 0) limb(top, V(0, crownY, 0), 0.09, 0.03, hi ? 5 : 3);
  }
  const ys = puffs.flatMap((p) => [p.c.y - p.r * p.flat, p.c.y + p.r * p.flat]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const mid = V(0, y0 + (y1 - y0) * 0.35, 0);
  const use = hi ? puffs : puffs.filter((_, i) => i % 3 === 0);
  for (const p of use) {
    const grow = hi ? 1 : 1.5;
    const R = p.r * grow;
    const k0 = (p.c.y - y0) / (y1 - y0);
    core(lv, p.c, R * 0.55, R * 0.55 * p.flat, hi && p.r > 0.95 ? 1 : 0, 0.28 + 0.2 * k0);
    const n = Math.round((hi ? (kind === 0 ? 5.5 : 8.5) : 1.02) * R * R * (p.flat < 0.6 ? 0.9 : 1));
    for (let i = 0; i < n; i++) {
      // Phân bố xoắn ốc trên ellipsoid, hai lớp vỏ.
      const t = (i + 0.5) / n;
      const h = 1 - 2 * t;
      const a = i * 2.39996 + p.c.x * 5;
      const s = Math.sqrt(1 - h * h);
      const d = V(Math.cos(a) * s, h, Math.sin(a) * s);
      const shell = i % 3 === 0 ? 0.72 : 0.93 + r() * 0.14;
      const c = V(d.x * R * shell, d.y * R * p.flat * shell, d.z * R * shell).add(p.c);
      const wob = V(r() - 0.5, r() - 0.35, r() - 0.5).multiplyScalar(1.15);
      const face = d.clone().add(wob);
      const nrm = d
        .clone()
        .multiplyScalar(0.55)
        .add(c.clone().sub(mid).normalize().multiplyScalar(0.75))
        .normalize();
      const hgt = (c.y - y0) / (y1 - y0);
      // Tối ở mặt dưới chùm và phía trong tán, sáng ở ngọn.
      let k = 0.44 + 0.34 * hgt + 0.26 * d.y + (shell < 0.8 ? -0.14 : 0);
      k = Math.max(0.24, Math.min(1, k + (r() - 0.5) * 0.14));
      const warm = 0.94 + 0.12 * r();
      card(
        lv,
        c,
        face,
        nrm,
        (hi ? (kind === 0 ? 1.7 : 1.42) : 2.58) * (0.85 + r() * 0.35),
        r() * 6.28,
        [k * warm, k, k * (1.9 - warm) * 0.92],
      );
    }
  }
  return { trunk: wood.geo(), leaves: lv.geo() };
}

/** Bụi lá tròn tự nhiên cao chừng 0,95 m: lõi sẫm, thẻ lá phủ kín, mép lởm chởm. */
export function bush(
  seed: number,
  o: { cards?: number; w?: number; h?: number; size?: number } = {},
): BufferGeometry {
  const r = rand(700 + seed);
  const mb = new Mb();
  const W = o.w ?? 0.62;
  const H = o.h ?? 0.86;
  const n = o.cards ?? 24;
  core(mb, V(0, H * 0.42, 0), W * 0.72, H * 0.42, 1, 0.34);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const hh = 1 - 1.45 * t;
    const a = i * 2.39996;
    const s = Math.sqrt(Math.max(0, 1 - hh * hh));
    const d = V(Math.cos(a) * s, hh, Math.sin(a) * s);
    const k = 0.86 + r() * 0.3;
    const c = V(d.x * W * k, H * 0.45 + d.y * H * 0.5 * k, d.z * W * k);
    const face = d.clone().add(V(r() - 0.5, r() * 0.9, r() - 0.5));
    const nrm = d
      .clone()
      .add(V(0, 0.45, 0))
      .normalize();
    const sh = Math.max(0.3, Math.min(1, 0.4 + 0.62 * (c.y / H) + (r() - 0.5) * 0.16));
    card(mb, c, face, nrm, (o.size ?? 0.5) * (0.8 + r() * 0.4), r() * 6.28, [sh, sh, sh * 0.9]);
  }
  return mb.geo();
}

/** Lớp hoa phủ trên bụi `bush` cùng cỡ: thẻ chùm hoa ở nửa trên và hai bên. */
export function bushBlooms(seed: number, cards = 26): BufferGeometry {
  const r = rand(900 + seed);
  const mb = new Mb();
  for (let i = 0; i < cards; i++) {
    const a = i * 2.39996 + r() * 0.5;
    const h = 0.98 - 1.02 * ((i + 0.5) / cards);
    const s = Math.sqrt(Math.max(0, 1 - h * h));
    const d = V(Math.cos(a) * s, h, Math.sin(a) * s);
    const k = 1.0 + r() * 0.2;
    const c = V(d.x * 0.64 * k, 0.4 + d.y * 0.46 * k, d.z * 0.64 * k);
    const sh = 0.72 + 0.28 * r();
    card(
      mb,
      c,
      d.clone().add(V((r() - 0.5) * 0.8, r() * 0.7, (r() - 0.5) * 0.8)),
      d
        .clone()
        .add(V(0, 0.5, 0))
        .normalize(),
      0.26 + r() * 0.14,
      r() * 6.28,
      [sh, sh, sh],
    );
  }
  return mb.geo();
}

/** Đoạn hàng rào cắt tỉa dài 2 m: ruột sẫm vuông, mặt phủ thẻ lá nhỏ gần phẳng nên mép vẫn vuông vức. */
export function hedge(
  height = 0.9,
  width = 0.8,
  cards = 78,
  /** Khối ngắn đứng rời: phủ lá cả hai đầu, lá nhỏ hơn, ruột sáng hơn. */
  cube?: { ends: number; size: number; core: number },
): BufferGeometry {
  const r = rand(1200 + Math.round(height * 10));
  const mb = new Mb();
  const L = 1.0;
  const hx = cube ? L - 0.1 : L + 0.02;
  const [hy, hz] = [height - 0.1, width / 2 - 0.08];
  const solid = (p: V3[], n: V3, k: number[]) => {
    const ids = p.map((q, i) => mb.v(q, n, SOLID_UV, [k[i], k[i], k[i]]));
    mb.i.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  };
  const core = cube?.core ?? 1;
  const lo = 0.28 * core;
  const hi = 0.5 * core;
  solid(
    [
      [-hx, 0, hz],
      [hx, 0, hz],
      [hx, hy, hz],
      [-hx, hy, hz],
    ],
    [0, 0, 1],
    [lo, lo, hi, hi],
  );
  solid(
    [
      [hx, 0, -hz],
      [-hx, 0, -hz],
      [-hx, hy, -hz],
      [hx, hy, -hz],
    ],
    [0, 0, -1],
    [lo, lo, hi, hi],
  );
  solid(
    [
      [-hx, hy, hz],
      [hx, hy, hz],
      [hx, hy, -hz],
      [-hx, hy, -hz],
    ],
    [0, 1, 0],
    [hi, hi, hi, hi],
  );
  solid(
    [
      [hx, 0, hz],
      [hx, 0, -hz],
      [hx, hy, -hz],
      [hx, hy, hz],
    ],
    [1, 0, 0],
    [lo, lo, hi, hi],
  );
  solid(
    [
      [-hx, 0, -hz],
      [-hx, 0, hz],
      [-hx, hy, hz],
      [-hx, hy, -hz],
    ],
    [-1, 0, 0],
    [lo, lo, hi, hi],
  );
  const per = 2 * height + width;
  const ends = cube?.ends ?? 0;
  const size = cube?.size ?? 1;
  for (let i = 0; i < cards + 2 * ends; i++) {
    const x = -L + 0.12 + ((i * 0.618) % 1) * (2 * L - 0.24);
    const s = ((i + 0.5) / cards) * per;
    let c: Vector3;
    let d: Vector3;
    if (i >= cards) {
      // Hai đầu khối: rải đều trên mặt vuông.
      const j = i - cards;
      const side = j % 2 ? 1 : -1;
      const q = (Math.floor(j / 2) + 0.5) / ends;
      c = V(
        side * (L - 0.02),
        0.06 + q * (height - 0.1),
        (((q * ends * 0.618) % 1) - 0.5) * (width - 0.14),
      );
      d = V(side, 0, 0);
    } else if (s < height) {
      c = V(x, s, width / 2 - 0.05);
      d = V(0, 0, 1);
    } else if (s < height + width) {
      c = V(x, height - 0.06, width / 2 - (s - height));
      d = V(0, 1, 0);
    } else {
      c = V(x, per - s, -width / 2 + 0.05);
      d = V(0, 0, -1);
    }
    const face = d.clone().add(V((r() - 0.5) * 0.7, (r() - 0.3) * 0.7, (r() - 0.5) * 0.7));
    const k = Math.max(0.3, Math.min(1, 0.42 + 0.5 * (c.y / height) + (r() - 0.5) * 0.22));
    const red = r() < 0.12 ? 1.25 : 1;
    card(
      mb,
      c,
      face,
      d
        .clone()
        .add(V(0, 0.35, 0))
        .normalize(),
      (0.38 + r() * 0.12) * size,
      r() * 6.28,
      [Math.min(1, k * red), k, k * 0.86],
    );
  }
  return mb.geo();
}

/** Khóm lá dài kiểu cỏ lan chi, dứa cảnh ở gốc cau và mép bồn: lá dải cong tỏa ra. Vật liệu hai mặt. */
export function tuft(seed: number, blades = 26, h = 0.55): BufferGeometry {
  const r = rand(1500 + seed);
  const mb = new Mb();
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 * 3 + r();
    const L = h * (0.7 + r() * 0.6);
    const lean = 0.35 + r() * 0.75;
    const w = 0.014 + r() * 0.012;
    const dir = V(Math.cos(a), 0, Math.sin(a));
    const side = V(-dir.z, 0, dir.x);
    const pts = [0, 0.55, 1].map((t) => {
      const out = lean * L * t * (0.55 + 0.6 * t);
      return V(dir.x * out, L * (t - 0.45 * lean * t * t), dir.z * out);
    });
    const n = V(dir.x * 0.4, 0.9, dir.z * 0.4).normalize();
    const dark: Rgb = [0.3, 0.34, 0.2];
    const mid: Rgb = [0.72, 0.8, 0.45];
    const tip: Rgb = [1, 1, 0.62];
    const v = (p: Vector3, s: number, c: Rgb) =>
      mb.v(a3(p.clone().addScaledVector(side, s)), a3(n), [0, 0], c);
    const q = [
      v(pts[0], -w, dark),
      v(pts[0], w, dark),
      v(pts[1], w * 1.3, mid),
      v(pts[1], -w * 1.3, mid),
      v(pts[2], 0, tip),
    ];
    mb.i.push(q[0], q[1], q[2], q[0], q[2], q[3], q[3], q[2], q[4]);
  }
  return mb.geo();
}

/** Cau vua cao chừng 9,5 m: thân có vòng sẹo, bẹ xanh, mười bốn tàu lá vòm có lá chét dài rủ. */
export function royalPalm(): {
  trunk: BufferGeometry;
  shaft: BufferGeometry;
  fronds: BufferGeometry;
} {
  const r = rand(77);
  const H = 7.4;
  const trunk = new Mb();
  const rad = (y: number) => {
    const t = y / H;
    return (
      0.2 +
      0.17 * Math.exp(-y * 2.6) +
      0.055 * Math.sin(Math.PI * Math.min(1, t * 1.25)) -
      0.055 * t
    );
  };
  const seg = 8;
  const rings: number[][] = [];
  const hs: [number, number][] = [];
  for (let y = 0; y < H - 0.05; y += 0.93) hs.push([y, 1], [y + 0.87, 0.9], [y + 0.905, 0.55]);
  hs.push([H, 0.9]);
  for (const [y, k] of hs) {
    const ring: number[] = [];
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const q = rad(y) * (k < 0.7 ? 0.97 : 1);
      const g = k * (0.86 + 0.14 * noise2(s * 1.7, y * 1.3, 3)) * (y < 0.4 ? 0.72 : 1);
      ring.push(
        trunk.v(
          [Math.cos(a) * q, y, Math.sin(a) * q],
          [Math.cos(a), 0, Math.sin(a)],
          [s / seg, y],
          [g, g, g],
        ),
      );
    }
    rings.push(ring);
  }
  for (let j = 0; j + 1 < rings.length; j++)
    for (let s = 0; s < seg; s++)
      trunk.i.push(
        rings[j][s],
        rings[j + 1][s],
        rings[j + 1][s + 1],
        rings[j][s],
        rings[j + 1][s + 1],
        rings[j][s + 1],
      );
  const shaft = new Mb();
  shaft.rod([0, H - 0.02, 0], [0, H + 0.35, 0], 0.165, 12, [0.8, 0.85, 0.7], 0.2);
  shaft.rod([0, H + 0.35, 0], [0, H + 1.15, 0], 0.2, 12, [1, 1, 1], 0.14);
  shaft.rod([0, H + 1.15, 0], [0, H + 1.7, 0], 0.14, 10, [1, 1, 0.9], 0.04);
  const fr = new Mb();
  const N = 14;
  for (let k = 0; k < N; k++) {
    const az = k * 2.39996 + r() * 0.2;
    const lift = 1.15 - 1.15 * (k / N) + r() * 0.12; // tàu trên dựng, tàu dưới ngả
    const len = 2.9 + r() * 0.5;
    const dir = V(Math.cos(az), 0, Math.sin(az));
    const side = V(-dir.z, 0, dir.x);
    const spine: Vector3[] = [V(dir.x * 0.08, H + 1.2, dir.z * 0.08)];
    const M = 11;
    for (let i = 1; i <= M; i++) {
      const t = i / M;
      const el = lift - 1.75 * t * t - 0.25 * t;
      const step = dir
        .clone()
        .multiplyScalar(Math.cos(el))
        .add(V(0, Math.sin(el), 0))
        .multiplyScalar(len / M);
      spine.push(spine[i - 1].clone().add(step));
    }
    const at = (t: number) => {
      const x = Math.min(M - 1e-4, t * M);
      const i = Math.floor(x);
      return spine[i].clone().lerp(spine[i + 1], x - i);
    };
    // Sống lá.
    for (let i = 0; i < M; i += 2) {
      const b = Math.min(M, i + 2);
      fr.rod(
        a3(spine[i]),
        a3(spine[b]),
        0.032 * (1 - i / M) + 0.006,
        3,
        [0.75, 0.8, 0.5],
        0.032 * (1 - b / M) + 0.006,
      );
    }
    const age = 0.82 + 0.18 * (1 - k / N);
    const J = 15;
    for (let i = 0; i < J; i++) {
      const t = 0.1 + 0.89 * (i / (J - 1));
      const p = at(t);
      const tan = at(Math.min(0.999, t + 0.03))
        .sub(at(Math.max(0, t - 0.03)))
        .normalize();
      const L =
        (0.28 + 0.62 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.1)) ** 0.8) * (0.9 + r() * 0.2);
      for (const s of [-1, 1]) {
        // Lá chét mọc hai mặt phẳng lệch nhau, gập rủ ở nửa ngoài.
        const up = (i % 2 ? 0.35 : -0.05) + (r() - 0.5) * 0.2;
        const d0 = side
          .clone()
          .multiplyScalar(s)
          .addScaledVector(tan, 0.55)
          .add(V(0, up, 0))
          .normalize();
        const m = p.clone().addScaledVector(d0, L * 0.5);
        const tip = m
          .clone()
          .addScaledVector(d0, L * 0.42)
          .add(V(0, -L * 0.34, 0));
        const w = tan.clone().multiplyScalar(0.082);
        const n = V(0, 1, 0)
          .addScaledVector(side, s * 0.35)
          .addScaledVector(dir, 0.2)
          .normalize();
        const dk = 0.42 * age;
        const lt = (0.78 + 0.22 * r()) * age;
        const a = fr.v(a3(p), a3(n), [0, 0], [dk, dk * 1.02, dk * 0.8]);
        const b = fr.v(a3(m.clone().add(w)), a3(n), [0, 0], [lt * 0.86, lt * 0.95, lt * 0.62]);
        const c = fr.v(a3(m.clone().sub(w)), a3(n), [0, 0], [lt * 0.86, lt * 0.95, lt * 0.62]);
        const e = fr.v(a3(tip), a3(n), [0, 0], [lt, lt, lt * 0.62]);
        if (s > 0) fr.i.push(a, b, c, b, e, c);
        else fr.i.push(a, c, b, b, c, e);
      }
    }
  }
  return { trunk: trunk.geo(), shaft: shaft.geo(), fronds: fr.geo() };
}

/** Cọ bạc (Bismarckia): lá quạt lớn xám xanh trên cuống dài, thân ngắn; điểm nhấn trong sân N2 và mép vườn. */
export function fanPalm(): BufferGeometry {
  const r = rand(55);
  const mb = new Mb();
  mb.rod([0, 0, 0], [0, 1.0, 0], 0.22, 9, [0.5, 0.42, 0.33], 0.17);
  const N = 15;
  for (let k = 0; k < N; k++) {
    const az = k * 2.39996;
    const el = 1.25 - 1.15 * (k / N);
    const L = 1.05 + r() * 0.35;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const base = V(0, 0.95, 0);
    const hub = base.clone().addScaledVector(dir, L);
    mb.rod(a3(base), a3(hub), 0.022, 4, [0.62, 0.68, 0.6], 0.014);
    const side = V(-Math.sin(az), 0, Math.cos(az));
    const up = side.clone().cross(dir).normalize();
    const n = up.y < 0 ? up.clone().negate() : up;
    const B = 17;
    const R = 0.95 + r() * 0.2;
    for (let i = 0; i < B; i++) {
      const a = ((i + 0.5) / B - 0.5) * 3.9;
      const d = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
      const tip = hub
        .clone()
        .addScaledVector(d, R)
        .add(V(0, -0.22 * R, 0))
        .addScaledVector(n, 0.12 * Math.abs(Math.sin(a)));
      const m = hub.clone().addScaledVector(d, R * 0.62);
      const w = d.clone().cross(n).multiplyScalar(0.085);
      const dk = 0.5;
      const lt = 0.85 + r() * 0.15;
      const q = [
        mb.v(a3(hub), a3(n), [0, 0], [dk, dk, dk]),
        mb.v(a3(m.clone().add(w)), a3(n), [0, 0], [lt, lt, lt]),
        mb.v(a3(m.clone().sub(w)), a3(n), [0, 0], [lt * 0.8, lt * 0.8, lt * 0.8]),
        mb.v(a3(tip), a3(n), [0, 0], [lt, lt, lt]),
      ];
      mb.i.push(q[0], q[1], q[2], q[1], q[3], q[2]);
    }
  }
  return mb.geo();
}

/** Khung sắt đỡ cây mới trồng: bốn cọc chụm lên, hai đai ngang (ảnh đường nội bộ). */
export function treeGuard(): BufferGeometry {
  const mb = new Mb();
  const c: Rgb = [1, 1, 1];
  const p = (a: number, d: number, y: number): V3 => [Math.cos(a) * d, y, Math.sin(a) * d];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const b = a + Math.PI / 2;
    mb.rod(p(a, 0.62, 0), p(a, 0.34, 1.55), 0.026, 6, c);
    mb.rod(p(a, 0.35, 1.5), p(b, 0.35, 1.5), 0.022, 5, c);
    mb.rod(p(a, 0.48, 0.8), p(b, 0.48, 0.8), 0.018, 5, c);
  }
  return mb.geo();
}
