// Cây bóng mát cận cảnh cho trang mở đầu: thân và cành dựng bằng ống thuôn, tán ghép từ nhiều cụm lá, mỗi cụm là
// thẻ cành con mang chừng ba chục chiếc lá thật cỡ. Pháp tuyến lá hướng ra ngoài tán để tán bắt nắng mềm như khối lá
// thật, trong ruột tán sẫm dần. Ba dáng khác nhau; lúc chạy thay cho cây tròn cũ ở đúng chỗ. Cùng tệp có
// khúc hàng rào cắt tỉa (trang đỏ) cho dải phân cách.
import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ModelSpec, PbrMaterial, Tex } from "./gltf.ts";
import { makePng } from "./lib/textures.ts";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Thẻ cành con: một cuống cong giữa thẻ, lá mọc so le hai bên và ở ngọn, có gân, mép sáng, lá non vàng hơn. */
function twigCard(name: string, seed: number): Tex {
  const S = 512;
  const r = rng(seed);
  type Leaf = {
    x: number;
    y: number;
    a: number;
    len: number;
    w: number;
    c: [number, number, number];
    z: number;
  };
  const leaves: Leaf[] = [];
  const twigs: [number, number, number, number][] = [];
  const stem = (t: number): [number, number] => [
    0.5 + 0.07 * Math.sin(t * 2.6 + seed),
    0.97 - t * 0.8,
  ];
  for (let i = 0; i < 14; i++) twigs.push([...stem(i / 14), ...stem((i + 1) / 14)]);
  const add = (x: number, y: number, a: number, len: number) => {
    const k = r();
    const young = r() < 0.09;
    const dark: [number, number, number] = [46, 78, 28];
    const lite: [number, number, number] = young ? [138, 160, 62] : [100, 134, 50];
    leaves.push({
      x,
      y,
      a,
      len,
      w: len * (0.19 + r() * 0.05),
      c: [0, 1, 2].map((i) => dark[i] + (lite[i] - dark[i]) * k) as [number, number, number],
      z: r(),
    });
  };
  for (let side = -1; side <= 1; side += 2)
    for (let i = 0; i < 8; i++) {
      // Nhánh phụ mang năm lá. Thẻ to chừng 1,2 m ngoài đời nên lá dài 10–14 cm.
      const t = 0.08 + (i + (side > 0 ? 0.5 : 0)) * 0.108;
      const [x, y] = stem(t);
      const a = -Math.PI / 2 + side * (0.75 + r() * 0.35);
      const L = 0.3 * (1 - t * 0.45) + r() * 0.04;
      const ex = x + Math.cos(a) * L;
      const ey = y + Math.sin(a) * L;
      twigs.push([x, y, ex, ey]);
      for (let k = 1; k <= 5; k++) {
        const q = 0.15 + (k / 5) * 0.85;
        const px = x + (ex - x) * q;
        const py = y + (ey - y) * q;
        add(
          px,
          py,
          a + (k === 5 ? (r() - 0.5) * 0.5 : (k % 2 ? 0.8 : -0.8) + (r() - 0.5) * 0.4),
          0.092 + r() * 0.034,
        );
      }
    }
  for (let i = 0; i < 8; i++) {
    const [x, y] = stem(0.78 + i * 0.03);
    add(x, y, -Math.PI / 2 + ((i % 5) - 2) * 0.42 + (r() - 0.5) * 0.3, 0.095 + r() * 0.03);
  }
  leaves.sort((a, b) => b.z - a.z);
  const at = (u: number, v: number): [number, number, number] | null => {
    for (const l of leaves) {
      const dx = u - l.x;
      const dy = v - l.y;
      if (dx * dx + dy * dy > l.len * l.len) continue;
      const s = (dx * Math.cos(l.a) + dy * Math.sin(l.a)) / l.len;
      if (s < 0 || s > 1) continue;
      const w = -dx * Math.sin(l.a) + dy * Math.cos(l.a);
      const half = l.w * Math.sin(Math.PI * s ** 0.85) ** 0.8;
      if (Math.abs(w) > half) continue;
      const q = Math.abs(w) / half;
      const vein =
        Math.abs(w) < 0.0024 ? 1.25 : Math.abs(((s * 9 + q * 1.6) % 1) - 0.5) < 0.06 ? 0.9 : 1;
      // Nửa lá hứng sáng, nửa kia khuất: lá có nếp gấp.
      const k = vein * (0.82 + 0.26 * s) * (w > 0 ? 1.08 : 0.88);
      return [l.c[0] * k, l.c[1] * k, l.c[2] * k];
    }
    for (const [x0, y0, x1, y1] of twigs) {
      const vx = x1 - x0;
      const vy = y1 - y0;
      const t = Math.max(0, Math.min(1, ((u - x0) * vx + (v - y0) * vy) / (vx * vx + vy * vy)));
      if (Math.hypot(x0 + vx * t - u, y0 + vy * t - v) < 0.0034) return [92, 84, 58];
    }
    return null;
  };
  return makePng(name, S, S, (x, y) => {
    let a = 0;
    const c = [0, 0, 0];
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) {
        const p = at((x + 0.25 + i * 0.5) / S, (y + 0.25 + j * 0.5) / S);
        if (!p) continue;
        a++;
        for (let k = 0; k < 3; k++) c[k] += p[k];
      }
    // Nền trong suốt vẫn mang màu lá để mép lá không viền tối khi thu nhỏ.
    if (!a) return [74, 104, 40, 0];
    return [c[0] / a, c[1] / a, c[2] / a, (a / 4) * 255].map((v) =>
      Math.min(255, Math.round(v)),
    ) as [number, number, number, number];
  });
}

/** Vỏ cây: rãnh dọc đứt đoạn, mảng rêu xám. */
function bark(name: string): Tex {
  const W = 128;
  const H = 256;
  const h = (i: number, j: number, s: number) => {
    const v = Math.sin(((i % s) + s) * 127.1 + j * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  return makePng(name, W, H, (x, y) => {
    const wob = Math.sin((y / H) * Math.PI * 4) * 3 + Math.sin((y / H) * Math.PI * 10) * 1.4;
    const g = Math.abs(Math.sin(((x + wob) / W) * Math.PI * 9));
    const crack = g < 0.24 && h(Math.floor(x / 7), Math.floor(y / 19), 19) > 0.2 ? 0.62 : 1;
    const n = 0.86 + 0.2 * h(x, y, 128) + 0.12 * h(x >> 3, y >> 4, 16);
    const k = crack * n;
    return [Math.min(255, 126 * k), Math.min(255, 114 * k), Math.min(255, 98 * k), 255];
  });
}

/** Ống thuôn theo đường cong, có UV dọc thân. */
function limb(
  pts: Vector3[],
  r0: number,
  r1: number,
  sides: number,
  rings: number,
): BufferGeometry {
  const c = new CatmullRomCurve3(pts);
  const f = c.computeFrenetFrames(rings, false);
  const len = c.getLength();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const p = c.getPointAt(t);
    const r = r0 + (r1 - r0) * t ** 0.8;
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = f.normals[i]
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(f.binormals[i], Math.sin(a));
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      uv.push((k / sides) * Math.max(1, Math.round(r0 * 9)), (t * len) / 1.2);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let k = 0; k < sides; k++) {
      const q = i * (sides + 1) + k;
      idx.push(q, q + sides + 1, q + 1, q + 1, q + sides + 1, q + sides + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

/**
 * Ba bản của cùng một cây: đủ lá cho cây sát máy; bản vừa còn nửa số thẻ lá; bản xa còn một phần năm, thẻ
 * phẳng. Thẻ giữ lại phóng to để tán vẫn kín; cành mảnh thì bớt cạnh, bản xa bỏ cành phụ.
 */
const LEVELS = [
  { every: 1, grow: 1, flat: false },
  { every: 2, grow: 1.24, flat: false },
  { every: 6, grow: 1.9, flat: true },
] as const;

/** Một cây cao 1 đơn vị (gốc ở y = 0), tán rộng `spread`. */
function tree(
  seed: number,
  o: { spread: number; fork: number; blobs: number; cards: number; card: number },
) {
  const r = rng(seed);
  const wood: BufferGeometry[][] = [[], [], []];
  /** Một khúc gỗ ở cả ba bản: số cạnh và số đốt của từng bản, 0 là bản đó bỏ khúc này. */
  const branch = (pts: Vector3[], r0: number, r1: number, cut: readonly [number, number][]) =>
    cut.forEach(([sides, rings], i) => {
      if (sides) wood[i].push(limb(pts, r0, r1, sides, rings));
    });
  const top = new Vector3((r() - 0.5) * 0.05, o.fork, (r() - 0.5) * 0.05);
  // Gốc loe, thân hơi cong.
  branch([new Vector3(0, -0.01, 0), new Vector3(0.004, 0.03, 0)], 0.024, 0.0145, [
    [12, 4],
    [8, 2],
    [5, 1],
  ]);
  branch(
    [new Vector3(0, 0.01, 0), new Vector3(top.x * 1.8, o.fork * 0.5, top.z * 0.4), top],
    0.0155,
    0.0115,
    [
      [12, 10],
      [8, 5],
      [5, 3],
    ],
  );
  const cy = (o.fork + 1) / 2 + 0.03;
  const ry = (1 - o.fork) / 2 + 0.02;
  const R = o.spread / 2;
  // Các khối lá rải đều quanh tán (xoắn vàng), khối trên cùng nhỏ hơn.
  const blobs: { c: Vector3; s: number }[] = [];
  for (let i = 0; i < o.blobs; i++) {
    const y = 1 - (2 * (i + 0.5)) / o.blobs;
    const ring = Math.sqrt(1 - y * y);
    const a = i * 2.39996 + r() * 0.5;
    // Khối lá lệch cỡ, có khối nhô hẳn ra: đường viền tán lồi lõm như cây thật, không tròn như quả bóng.
    const k = 0.58 + r() * 0.34;
    blobs.push({
      c: new Vector3(Math.cos(a) * ring * R * k, cy + y * ry * 0.66, Math.sin(a) * ring * R * k),
      s: R * (0.32 + r() * 0.17),
    });
  }
  blobs.push({ c: new Vector3(0, cy + 0.02, 0), s: R * 0.55 });
  for (const b of blobs) {
    const mid = top.clone().lerp(b.c, 0.5);
    mid.y += 0.03 + r() * 0.03;
    branch(
      [top.clone().add(new Vector3(0, -0.03 * r(), 0)), mid, b.c],
      0.013 + r() * 0.005,
      0.003,
      [
        [7, 7],
        [4, 4],
        [3, 2],
      ],
    );
    for (let k = 0; k < 3; k++) {
      const d = new Vector3(r() - 0.5, r() * 0.7 - 0.15, r() - 0.5)
        .normalize()
        .multiplyScalar(b.s * 0.8);
      const from = mid.clone().lerp(b.c, 0.3 + r() * 0.6);
      branch([from, from.clone().addScaledVector(d, 0.5), b.c.clone().add(d)], 0.005, 0.0012, [
        [5, 3],
        [3, 2],
        [0, 0],
      ]);
    }
  }
  const crowns = LEVELS.map(() => ({
    pos: [] as number[],
    nor: [] as number[],
    uv: [] as number[],
    col: [] as number[],
    idx: [] as number[],
  }));
  let card = 0;
  const core = new Vector3(0, cy, 0);
  const total = blobs.reduce((a, b) => a + b.s ** 2, 0);
  const up = new Vector3(0, 1, 0);
  for (const b of blobs) {
    const n = Math.round((o.cards * b.s ** 2) / total);
    for (let i = 0; i < n; i++) {
      const dir = new Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      if (dir.lengthSq() > 1 || dir.lengthSq() < 1e-3) {
        i--;
        continue;
      }
      dir.normalize();
      const shell = 0.55 + 0.5 * Math.sqrt(r());
      const p = b.c.clone().add(
        dir
          .clone()
          .multiply(new Vector3(b.s, b.s * 0.8, b.s))
          .multiplyScalar(shell),
      );
      // Cành con chĩa ra ngoài, ngọn hơi rủ; mặt thẻ ngửa lên và ra ngoài.
      const grow = dir
        .clone()
        .add(new Vector3((r() - 0.5) * 1.1, (r() - 0.5) * 0.9 - 0.12, (r() - 0.5) * 1.1))
        .normalize();
      const face = up
        .clone()
        .multiplyScalar(0.75)
        .add(dir)
        .add(new Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.3));
      const side = new Vector3().crossVectors(grow, face).normalize();
      const fn = new Vector3().crossVectors(side, grow).normalize();
      const s = o.card * (0.78 + r() * 0.5);
      // Pháp tuyến: chủ yếu theo khối tán, pha chút hướng của khối lá con.
      const out = p
        .clone()
        .sub(core)
        .multiply(new Vector3(1 / R, 1 / ry, 1 / R));
      const depth = Math.min(1, out.length());
      const nn = out.normalize().multiplyScalar(0.9).add(dir).addScaledVector(fn, 0.22).normalize();
      const lum = (0.42 + 0.62 * depth ** 1.6) * (0.86 + r() * 0.26) * (0.8 + 0.26 * dir.y);
      const warm = r();
      LEVELS.forEach((l, k) => {
        if (card % l.every) return;
        const { pos, nor, uv, col, idx } = crowns[k];
        const base = pos.length / 3;
        const w = s * l.grow;
        // Thẻ gập đôi theo sống (hai mảnh nghiêng 24°) cho cành con có bề dày.
        const fold = l.flat ? 0 : 0.21 * w;
        const put = (su: number, sv: number, lift: number) => {
          const q = p
            .clone()
            .addScaledVector(side, su * w * 0.5)
            .addScaledVector(grow, (sv - 0.3) * w)
            .addScaledVector(fn, lift - 0.12 * w * sv * sv);
          pos.push(q.x, q.y, q.z);
          nor.push(nn.x, nn.y, nn.z);
          uv.push(su * 0.5 + 0.5, 1 - sv);
          col.push(lum * (0.96 + 0.12 * warm), lum, lum * (1.02 - 0.16 * warm));
        };
        const across = l.flat ? [-1, 1] : [-1, 0, 1];
        for (const sv of [0, 1]) for (const su of across) put(su, sv, su ? -fold : 0);
        const n3 = across.length;
        for (let a = 0; a < n3 - 1; a++)
          idx.push(
            base + a,
            base + a + 1,
            base + a + n3,
            base + a + 1,
            base + a + 1 + n3,
            base + a + n3,
          );
      });
      card++;
    }
  }
  return LEVELS.map((_, k) => {
    const { pos, nor, uv, col, idx } = crowns[k];
    const leaves = new BufferGeometry();
    leaves.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    leaves.setAttribute("normal", new BufferAttribute(new Float32Array(nor), 3));
    leaves.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
    leaves.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    leaves.setIndex(idx);
    return { wood: mergeGeometries(wood[k]), leaves };
  });
}

/** Cụm hoa trang đỏ nhìn từ trên: mấy chục bông bốn cánh chụm lại, kẽ hở trong suốt. */
function bloomCard(name: string): Tex {
  const S = 128;
  const r = rng(3);
  const f = Array.from({ length: 46 }, () => {
    const a = r() * 6.283;
    const d = Math.sqrt(r()) * 0.42;
    return {
      x: 0.5 + Math.cos(a) * d,
      y: 0.5 + Math.sin(a) * d,
      t: r() * 1.57,
      k: 0.78 + r() * 0.3,
      w: r(),
    };
  });
  return makePng(name, S, S, (x, y) => {
    const [u, v] = [(x + 0.5) / S, (y + 0.5) / S];
    for (const p of f) {
      const [dx, dy] = [u - p.x, v - p.y];
      const d = Math.hypot(dx, dy);
      if (d > 0.075) continue;
      const a = Math.atan2(dy, dx) + p.t;
      if (d > 0.075 * (0.42 + 0.58 * Math.abs(Math.cos(a * 2)))) continue;
      const k = p.k * (d < 0.014 ? 1.25 : 0.86 + d * 2.4);
      return [Math.min(255, 214 * k), (58 + 34 * p.w) * k, 40 * k, 255];
    }
    return [190, 52, 36, 0];
  });
}

/**
 * Một khúc hàng rào cắt tỉa dài 2 m theo trục x, rộng 1 m, cao 0,62 m: lõi tối, mặt ngoài phủ thẻ cành con nhỏ nên lá
 * chỉ 2–3 cm; mặt trên nhấp nhô, điểm cụm hoa trang. Đặt nối tiếp nhau thành hàng.
 */
function hedge(seed: number, bark: PbrMaterial, leaf: PbrMaterial, bloom: PbrMaterial) {
  const [LX, H, W] = [2, 0.62, 1];
  return LEVELS.slice(0, 3).map((_, lv) => {
    const r = rng(seed);
    const n = [290, 96, 32][lv];
    const size = [0.3, 0.46, 0.78][lv];
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const fpos: number[] = [];
    const fnor: number[] = [];
    const fuv: number[] = [];
    const fidx: number[] = [];
    const up = new Vector3(0, 1, 0);
    const card = (
      out: [number[], number[], number[], number[]],
      p: Vector3,
      nn: Vector3,
      grow: Vector3,
      s: number,
    ) => {
      const side = new Vector3().crossVectors(grow, nn).normalize();
      const b = out[0].length / 3;
      for (const [a, c] of [
        [-0.5, -0.4],
        [0.5, -0.4],
        [0.5, 0.6],
        [-0.5, 0.6],
      ]) {
        const q = p
          .clone()
          .addScaledVector(side, a * s)
          .addScaledVector(grow, c * s);
        out[0].push(q.x, Math.max(0.01, q.y), q.z);
        out[1].push(nn.x, nn.y, nn.z);
        out[2].push(a + 0.5, 0.6 - c);
      }
      out[3].push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (let i = 0; i < n; i++) {
      // Phân đều theo diện tích: mặt trên 45%, hai sườn 55%.
      const x = (r() - 0.5) * LX;
      const top = r() < 0.45;
      const s = r() < 0.5 ? 1 : -1;
      const z = top ? (r() - 0.5) * W * 0.86 : s * W * (0.42 + r() * 0.07);
      const y = top
        ? H * (0.86 + 0.1 * r() + 0.04 * Math.sin(x * 5 + seed))
        : H * (0.1 + 0.8 * r());
      const nn = new Vector3(
        (r() - 0.5) * 0.7,
        top ? 1 : 0.35 + (y / H) * 0.4,
        top ? z * 0.9 + (r() - 0.5) * 0.5 : s * 0.9,
      ).normalize();
      const grow = new Vector3(r() - 0.5, top ? 0.35 : 0.8, r() - 0.5 + (top ? 0 : s * 0.4))
        .addScaledVector(nn, -0.2)
        .normalize();
      card([pos, nor, uv, idx], new Vector3(x, y, z), nn, grow, size * (0.8 + r() * 0.4));
      const l = (0.5 + 0.62 * (y / H)) * (0.82 + r() * 0.3);
      for (let k = 0; k < 4; k++) col.push(l * 0.96, l * 1.02, l * 0.9);
    }
    const blooms = [26, 15, 8][lv];
    for (let i = 0; i < blooms; i++) {
      const x = (r() - 0.5) * LX;
      const z = (r() - 0.5) * W * 0.9;
      const edge = Math.abs(z) / (W / 2);
      const nn = new Vector3((r() - 0.5) * 0.4, 1, z * 1.6).normalize();
      card(
        [fpos, fnor, fuv, fidx],
        new Vector3(x, H * (1.03 - 0.16 * edge ** 3), z),
        nn,
        new Vector3(Math.cos(i * 2.4), 0, Math.sin(i * 2.4)).cross(up).normalize(),
        [0.13, 0.17, 0.24][lv] * (0.8 + r() * 0.5),
      );
    }
    const geo = (p: number[], q: number[], t: number[], j: number[], c?: number[]) => {
      const g = new BufferGeometry();
      g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
      g.setAttribute("normal", new BufferAttribute(new Float32Array(q), 3));
      g.setAttribute("uv", new BufferAttribute(new Float32Array(t), 2));
      if (c) g.setAttribute("color", new BufferAttribute(new Float32Array(c), 3));
      g.setIndex(j);
      return g;
    };
    const core = new BoxGeometry(LX, H * 0.84, W * 0.8).translate(0, H * 0.42, 0);
    core.setAttribute(
      "color",
      new BufferAttribute(
        new Float32Array(
          Array.from({ length: core.getAttribute("position").count }, () => [
            0.16, 0.26, 0.08,
          ]).flat(),
        ),
        3,
      ),
    );
    const name = lv ? `hang_rao_b${lv}` : "hang_rao";
    return {
      name,
      parts: [
        { name: `${name}_loi`, geometry: core, material: bark },
        { name: `${name}_la`, geometry: geo(pos, nor, uv, idx, col), material: leaf },
        { name: `${name}_hoa`, geometry: geo(fpos, fnor, fuv, fidx), material: bloom },
      ],
    };
  });
}

export function cayModel(): ModelSpec {
  const M_BARK: PbrMaterial = {
    name: "cay-vo",
    color: "#ffffff",
    roughness: 0.95,
    metalness: 0,
    map: bark("cay-vo"),
  };
  const M_LEAF: PbrMaterial = {
    name: "cay-la",
    color: "#ffffff",
    roughness: 0.86,
    metalness: 0,
    map: twigCard("cay-la", 5),
    alphaTest: 0.52,
    doubleSided: true,
  };
  const M_BLOOM: PbrMaterial = {
    name: "cay-hoa",
    color: "#ffffff",
    roughness: 0.7,
    metalness: 0,
    map: bloomCard("cay-hoa"),
    alphaTest: 0.45,
    doubleSided: true,
  };
  const M_CORE: PbrMaterial = { name: "cay-loi", color: "#ffffff", roughness: 1, metalness: 0 };
  const shapes = [
    tree(11, { spread: 0.86, fork: 0.34, blobs: 13, cards: 2060, card: 0.103 }),
    tree(29, { spread: 0.98, fork: 0.3, blobs: 15, cards: 2300, card: 0.103 }),
    tree(47, { spread: 0.7, fork: 0.32, blobs: 12, cards: 1820, card: 0.099 }),
  ];
  return {
    name: "cay",
    maxTriangles: 75_000,
    // `cay_a` đủ lá, `cay_a_b1` bản vừa, `cay_a_b2` bản xa. Không đánh số: GLTFLoader đổi tên nút gốc
    // trùng tên cảnh thành `cay_1`, lấy theo tên sẽ ra cả bộ cây chồng lên nhau.
    roots: [
      ...shapes.flatMap((levels, i) =>
        levels.map((s, k) => {
          const name = `cay_${"abc"[i]}${k ? `_b${k}` : ""}`;
          return {
            name,
            parts: [
              { name: `${name}_go`, geometry: s.wood, material: M_BARK },
              { name: `${name}_la`, geometry: s.leaves, material: M_LEAF },
            ],
          };
        }),
      ),
      ...hedge(8, M_CORE, M_LEAF, M_BLOOM),
    ],
  };
}
