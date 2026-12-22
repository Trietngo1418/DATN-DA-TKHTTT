// Bộ dựng lưới dùng chung cho nhà của Cơ sở N và ký túc xá: khung cục bộ của một mặt tường, hộp vát mép bắt
// sáng, ô kính lệch pháp tuyến, chia nhỏ tam giác và nướng bóng tiếp xúc (AO) vào màu đỉnh.
import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from "three";

export type V3 = [number, number, number];
export type Rgb = [number, number, number];
export const WHITE: Rgb = [1, 1, 1];

/** Khung cục bộ của một mặt tường: x sang phải của người đứng ngoài nhìn vào, y lên, z ra ngoài. */
export class Frame {
  readonly o: Vector3;
  readonly r: Vector3;
  readonly n: Vector3;
  constructor(o: V3, n: [number, number]) {
    const l = Math.hypot(n[0], n[1]);
    this.o = new Vector3(...o);
    this.n = new Vector3(n[0] / l, 0, n[1] / l);
    this.r = new Vector3(this.n.z, 0, -this.n.x);
  }
  pt(x: number, y: number, z: number): V3 {
    const { o, r, n } = this;
    return [o.x + r.x * x + n.x * z, o.y + y, o.z + r.z * x + n.z * z];
  }
  dir(x: number, y: number, z: number): V3 {
    const { r, n } = this;
    return [r.x * x + n.x * z, y, r.z * x + n.z * z];
  }
  matrix(x = 0, y = 0, z = 0): Matrix4 {
    return new Matrix4()
      .makeBasis(this.r, new Vector3(0, 1, 0), this.n)
      .setPosition(...this.pt(x, y, z));
  }
  /** Khung khác cùng hướng, dời gốc. */
  shift(x: number, y: number, z: number): Frame {
    return new Frame(this.pt(x, y, z), [this.n.x, this.n.z]);
  }
}

export type BoxOpts = {
  /** Bề rộng mép vát (m). */
  b?: number;
  c?: Rgb;
  /** Bỏ các mặt khuất: "l" trái, "r" phải, "t" trên, "d" dưới, "f" trước, "k" sau. */
  skip?: string;
  /** Mét mỗi vòng UV. */
  uv?: number;
};

/** Lưới có chỉ mục, luôn đủ position, normal, uv, color. */
export class Mb {
  p: number[] = [];
  n: number[] = [];
  t: number[] = [];
  c: number[] = [];
  i: number[] = [];

  v(p: V3, n: V3, uv: [number, number] = [0, 0], c: Rgb = WHITE): number {
    this.p.push(...p);
    this.n.push(...n);
    this.t.push(...uv);
    this.c.push(...c);
    return this.p.length / 3 - 1;
  }

  /** Tứ giác theo chiều ngược kim đồng hồ nhìn từ phía pháp tuyến; `n` mặc định là pháp tuyến phẳng. */
  quad(
    a: V3,
    b: V3,
    c: V3,
    d: V3,
    o: { n?: V3; uv?: [number, number][]; c?: Rgb | Rgb[] } = {},
  ): void {
    const n = o.n ?? faceN(a, b, c, d);
    const uv = o.uv ?? [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    const col = (k: number): Rgb =>
      !o.c ? WHITE : Array.isArray(o.c[0]) ? (o.c as Rgb[])[k] : (o.c as Rgb);
    const s = [a, b, c, d].map((q, k) => this.v(q, n, uv[k], col(k)));
    this.i.push(s[0], s[1], s[2], s[0], s[2], s[3]);
  }

  /** Mặt chữ nhật trên khung `f` ở độ nhô z, chia lưới cạnh không quá `step` mét. */
  face(
    f: Frame,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    o: { step?: number; c?: Rgb; uv?: number } = {},
  ): void {
    const step = o.step ?? 99;
    const nx = Math.max(1, Math.ceil((x1 - x0) / step - 1e-6));
    const ny = Math.max(1, Math.ceil((y1 - y0) / step - 1e-6));
    const k = o.uv ?? 1;
    const n = f.dir(0, 0, 1);
    const base = this.p.length / 3;
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const x = x0 + ((x1 - x0) * i) / nx;
        const y = y0 + ((y1 - y0) * j) / ny;
        this.v(f.pt(x, y, z), n, [x / k, -y / k], o.c);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = base + j * (nx + 1) + i;
        this.i.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
  }

  /** Mặt nằm ngang quay lên ở cao độ y, từ (x0, z0) tới (x1, z1) trong khung `f`. */
  face2(f: Frame, x0: number, x1: number, y: number, z0: number, z1: number, c?: Rgb): void {
    this.quad(f.pt(x0, y, z1), f.pt(x1, y, z1), f.pt(x1, y, z0), f.pt(x0, y, z0), {
      n: [0, 1, 0],
      c,
      uv: [
        [x0, z1],
        [x1, z1],
        [x1, z0],
        [x0, z0],
      ],
    });
  }

  /**
   * Hộp trong khung `f` từ (x0,y0,z0) tới (x1,y1,z1), mép vát `b` với pháp tuyến mượt: 24 đỉnh như hộp thường
   * nhưng mọi cạnh có dải sáng.
   */
  box(
    f: Frame,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    o: BoxOpts = {},
  ): void {
    const b = Math.min(
      o.b ?? 0.02,
      Math.abs(x1 - x0) * 0.4,
      Math.abs(y1 - y0) * 0.4,
      Math.abs(z1 - z0) * 0.4,
    );
    const k = o.uv ?? 1;
    const lo: V3 = [x0, y0, z0];
    const hi: V3 = [x1, y1, z1];
    const key: Record<string, string> = {
      "00": "l",
      "01": "r",
      "10": "d",
      "11": "t",
      "20": "k",
      "21": "f",
    };
    const skip = o.skip ?? "";
    // Phía bị bỏ mặt (nối với khối khác) không vát, để hai đoạn kề khít nhau.
    const cut = (ax: number, s: number) => (skip.includes(key[`${ax}${s}`]) ? 0 : b);
    // ids[trục][phía][su][sv]: đỉnh thu vào `b` của từng mặt.
    const ids: number[][][] = [];
    const has: boolean[][] = [];
    for (let ax = 0; ax < 3; ax++) {
      ids[ax] = [];
      has[ax] = [];
      const u = (ax + 1) % 3;
      const w = (ax + 2) % 3;
      for (let s = 0; s < 2; s++) {
        has[ax][s] = !skip.includes(key[`${ax}${s}`]);
        const nl: V3 = [0, 0, 0];
        nl[ax] = s ? 1 : -1;
        const nn = f.dir(...nl);
        const q: number[] = [];
        for (const [su, sw] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          const l: V3 = [0, 0, 0];
          l[ax] = s ? hi[ax] : lo[ax];
          l[u] = su ? hi[u] - cut(u, 1) : lo[u] + cut(u, 0);
          l[w] = sw ? hi[w] - cut(w, 1) : lo[w] + cut(w, 0);
          const uv: [number, number] =
            ax === 1
              ? [l[0] / k, l[2] / k]
              : ax === 0
                ? [l[2] / k, -l[1] / k]
                : [l[0] / k, -l[1] / k];
          q.push(has[ax][s] || b > 0 ? this.v(f.pt(...l), nn, uv, o.c) : -1);
        }
        ids[ax][s] = q;
        if (has[ax][s])
          this.i.push(
            ...(s ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]),
          );
      }
    }
    if (b <= 0) return;
    // Dải vát ở 12 cạnh: nối hai mặt kề, dùng lại đỉnh của mặt.
    const at = (ax: number, s: number, su: number, sw: number) =>
      ids[ax][s][su ? (sw ? 2 : 1) : sw ? 3 : 0];
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3;
      for (let s = 0; s < 2; s++)
        for (let su = 0; su < 2; su++) {
          if (!has[ax][s] || !has[u][su]) continue;
          // Cạnh chung của mặt (ax,s) và mặt (u,su), chạy theo trục còn lại w.
          const a0 = at(ax, s, su, 0);
          const a1 = at(ax, s, su, 1);
          // Trên mặt (u,su): trục u' = w, trục w' = ax.
          const b0 = at(u, su, 0, s);
          const b1 = at(u, su, 1, s);
          const flip = (s === 1) === (su === 1);
          this.i.push(...(flip ? [a0, b0, b1, a0, b1, a1] : [a0, b1, b0, a0, a1, b1]));
        }
    }
    // Tám góc.
    for (let sx = 0; sx < 2; sx++)
      for (let sy = 0; sy < 2; sy++)
        for (let sz = 0; sz < 2; sz++) {
          if (!has[0][sx] || !has[1][sy] || !has[2][sz]) continue;
          const a = at(0, sx, sy, sz);
          const bb = at(1, sy, sz, sx);
          const c = at(2, sz, sx, sy);
          this.i.push(...((sx + sy + sz) % 2 === 1 ? [a, bb, c] : [a, c, bb]));
        }
  }

  /** Lăng trụ từ đa giác lồi (hệ cảnh, x z) từ y0 tới y1, mép trên vát `b`. */
  prism(
    pts: [number, number][],
    y0: number,
    y1: number,
    o: { b?: number; c?: Rgb; uv?: number; noTop?: boolean; step?: number } = {},
  ): void {
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[(i + 1) % pts.length];
      area += pts[i][0] * q[1] - q[0] * pts[i][1];
    }
    // Chiều mà pháp tuyến cạnh hướng ra ngoài.
    const p = area > 0 ? pts : [...pts].reverse();
    const b = o.b ?? 0.03;
    const k = o.uv ?? 1;
    const top: number[] = [];
    let run = 0;
    const inner = insetConvex(p, b);
    for (let i = 0; i < p.length; i++) {
      const a = p[i];
      const q = p[(i + 1) % p.length];
      const L = Math.hypot(q[0] - a[0], q[1] - a[1]);
      const n: V3 = [(q[1] - a[1]) / L, 0, -(q[0] - a[0]) / L];
      const ns = Math.max(1, Math.ceil(L / (o.step ?? 99) - 1e-6));
      for (let s = 0; s < ns; s++) {
        const t0 = s / ns;
        const t1 = (s + 1) / ns;
        const A: [number, number] = [a[0] + (q[0] - a[0]) * t0, a[1] + (q[1] - a[1]) * t0];
        const B: [number, number] = [a[0] + (q[0] - a[0]) * t1, a[1] + (q[1] - a[1]) * t1];
        const u0 = (run + L * t0) / k;
        const u1 = (run + L * t1) / k;
        this.quad([B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1 - b, A[1]], [B[0], y1 - b, B[1]], {
          n,
          c: o.c,
          uv: [
            [u1, -y0 / k],
            [u0, -y0 / k],
            [u0, -y1 / k],
            [u1, -y1 / k],
          ],
        });
      }
      run += L;
      if (b > 0) {
        const ia = inner[i];
        const iq = inner[(i + 1) % p.length];
        const s0 = this.v([q[0], y1 - b, q[1]], n, [0, 0], o.c);
        const s1 = this.v([a[0], y1 - b, a[1]], n, [0, 0], o.c);
        const s2 = this.v([ia[0], y1, ia[1]], [0, 1, 0], [ia[0] / k, ia[1] / k], o.c);
        const s3 = this.v([iq[0], y1, iq[1]], [0, 1, 0], [iq[0] / k, iq[1] / k], o.c);
        this.i.push(s0, s1, s2, s0, s2, s3);
      }
    }
    if (o.noTop) return;
    for (const q of inner) top.push(this.v([q[0], y1, q[1]], [0, 1, 0], [q[0] / k, q[1] / k], o.c));
    for (let i = 1; i < top.length - 1; i++) this.i.push(top[0], top[i + 1], top[i]);
  }

  /** Ống tròn từ a tới b, `seg` cạnh, pháp tuyến mượt. */
  rod(a: V3, b: V3, r: number, seg = 6, c: Rgb = WHITE, r1 = r): void {
    const A = new Vector3(...a);
    const d = new Vector3(...b).sub(A);
    const L = d.length();
    d.normalize();
    const u = new Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0)
      .cross(d)
      .normalize();
    const w = d.clone().cross(u);
    const base = this.p.length / 3;
    for (let k = 0; k <= seg; k++) {
      const th = (k / seg) * Math.PI * 2;
      const nn = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(w, Math.sin(th));
      for (const [s, rr] of [
        [0, r],
        [L, r1],
      ]) {
        const q = A.clone().addScaledVector(d, s).addScaledVector(nn, rr);
        this.v([q.x, q.y, q.z], [nn.x, nn.y, nn.z], [k / seg, s], c);
      }
    }
    for (let k = 0; k < seg; k++) {
      const q = base + k * 2;
      this.i.push(q, q + 2, q + 3, q, q + 3, q + 1);
    }
  }

  /** Thêm lưới có sẵn (chỉ mục hoặc không), nhân màu `c`. */
  add(g: BufferGeometry, c: Rgb = WHITE, m?: Matrix4): this {
    const s = m ? g.clone().applyMatrix4(m) : g;
    if (!s.getAttribute("normal")) s.computeVertexNormals();
    const p = s.getAttribute("position");
    const n = s.getAttribute("normal");
    const uv = s.getAttribute("uv");
    const col = s.getAttribute("color");
    const base = this.p.length / 3;
    for (let k = 0; k < p.count; k++) {
      this.p.push(p.getX(k), p.getY(k), p.getZ(k));
      this.n.push(n.getX(k), n.getY(k), n.getZ(k));
      this.t.push(uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0);
      this.c.push(
        c[0] * (col ? col.getX(k) : 1),
        c[1] * (col ? col.getY(k) : 1),
        c[2] * (col ? col.getZ(k) : 1),
      );
    }
    const idx = s.getIndex();
    if (idx) for (let k = 0; k < idx.count; k++) this.i.push(base + idx.getX(k));
    else for (let k = 0; k < p.count; k++) this.i.push(base + k);
    return this;
  }

  get empty(): boolean {
    return this.i.length === 0;
  }

  /** Bỏ đỉnh không tam giác nào dùng (mặt bị `skip` của hộp). */
  private compact(): void {
    const n = this.p.length / 3;
    const map = new Int32Array(n).fill(-1);
    let k = 0;
    for (const q of this.i) if (map[q] < 0) map[q] = 0;
    for (let q = 0; q < n; q++) if (map[q] === 0) map[q] = k++;
    if (k === n) return;
    const pick = (a: number[], w: number) => {
      const out: number[] = new Array(k * w);
      for (let q = 0; q < n; q++)
        if (map[q] >= 0) for (let j = 0; j < w; j++) out[map[q] * w + j] = a[q * w + j];
      return out;
    };
    this.p = pick(this.p, 3);
    this.n = pick(this.n, 3);
    this.t = pick(this.t, 2);
    this.c = pick(this.c, 3);
    this.i = this.i.map((q) => map[q]);
  }

  geo(): BufferGeometry {
    this.compact();
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute("normal", new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute("uv", new BufferAttribute(new Float32Array(this.t), 2));
    g.setAttribute("color", new BufferAttribute(new Float32Array(this.c), 3));
    g.setIndex(this.i);
    return g;
  }
}

function faceN(a: V3, b: V3, c: V3, d: V3): V3 {
  const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
  const n: V3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** Thu đa giác (diện tích dương trong hệ x z) vào trong `d`. */
function insetConvex(p: [number, number][], d: number): [number, number][] {
  if (d <= 0) return p;
  const n = p.length;
  return p.map((q, i) => {
    const a = p[(i + n - 1) % n];
    const c = p[(i + 1) % n];
    const l1 = Math.hypot(q[0] - a[0], q[1] - a[1]) || 1;
    const l2 = Math.hypot(c[0] - q[0], c[1] - q[1]) || 1;
    const n1 = [-(q[1] - a[1]) / l1, (q[0] - a[0]) / l1];
    const n2 = [-(c[1] - q[1]) / l2, (c[0] - q[0]) / l2];
    const k = 1 + n1[0] * n2[0] + n1[1] * n2[1];
    const s = k > 0.2 ? d / k : d / 0.2;
    return [q[0] + (n1[0] + n2[0]) * s, q[1] + (n1[1] + n2[1]) * s];
  });
}

/** Các đường cắt trong [a, b]: bỏ trùng (sai số 1 mm), giữ đúng hai đầu mút. */
export function cutLines(v: number[], a: number, b: number): number[] {
  const out = [a];
  for (const q of [...v].sort((p, r) => p - r))
    if (q > out[out.length - 1] + 1e-3 && q < b - 1e-3) out.push(q);
  out.push(b);
  return out;
}

// ---------- nhiễu trơn ----------
const h2 = (i: number, j: number, s: number) => {
  let t = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
/** Nhiễu giá trị trơn 0–1 trên mặt phẳng. */
export function noise2(x: number, y: number, seed = 1): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = (t: number) => t * t * (3 - 2 * t);
  const u = f(x - i);
  const v = f(y - j);
  const a = h2(i, j, seed) * (1 - u) + h2(i + 1, j, seed) * u;
  const b = h2(i, j + 1, seed) * (1 - u) + h2(i + 1, j + 1, seed) * u;
  return a * (1 - v) + b * v;
}
export const fbm = (x: number, y: number, seed = 1, oct = 4): number => {
  let s = 0;
  let a = 0.5;
  let t = 0;
  for (let k = 0; k < oct; k++) {
    s += a * noise2(x * 2 ** k, y * 2 ** k, seed + k * 7);
    t += a;
    a *= 0.5;
  }
  return s / t;
};
export const hash = h2;

// ---------- chia nhỏ tam giác ----------
/**
 * Chia mọi cạnh dài hơn `limit(điểm giữa)` cho tới khi đủ ngắn. Quyết định theo từng cạnh nên hai tam giác chung
 * cạnh luôn chia giống nhau, không hở.
 */
export function refine(
  g: BufferGeometry,
  limit: (x: number, y: number, z: number) => number,
  maxPass = 9,
): BufferGeometry {
  const src = g.getIndex() ? g.toNonIndexed() : g;
  const names = Object.keys(src.attributes);
  const sizes = names.map((k) => src.getAttribute(k).itemSize);
  const stride = sizes.reduce((a, b) => a + b, 0);
  const pOff = sizes.slice(0, names.indexOf("position")).reduce((a, b) => a + b, 0);
  const count = src.getAttribute("position").count;
  let v: number[][] = [];
  for (let i = 0; i < count; i++) {
    const row: number[] = [];
    names.forEach((k, j) => {
      const a = src.getAttribute(k);
      for (let c = 0; c < sizes[j]; c++) row.push(a.array[i * sizes[j] + c]);
    });
    v.push(row);
  }
  const mid = (a: number[], b: number[]) => a.map((q, i) => (q + b[i]) / 2);
  const long = (a: number[], b: number[]) => {
    const L = Math.hypot(a[pOff] - b[pOff], a[pOff + 1] - b[pOff + 1], a[pOff + 2] - b[pOff + 2]);
    return (
      L >
      limit(
        (a[pOff] + b[pOff]) / 2,
        (a[pOff + 1] + b[pOff + 1]) / 2,
        (a[pOff + 2] + b[pOff + 2]) / 2,
      )
    );
  };
  for (let pass = 0; pass < maxPass; pass++) {
    const out: number[][] = [];
    let split = 0;
    for (let i = 0; i < v.length; i += 3) {
      const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
      const e = [long(a, b), long(b, c), long(c, a)];
      const n = +e[0] + +e[1] + +e[2];
      if (!n) {
        out.push(a, b, c);
        continue;
      }
      split++;
      const mab = e[0] ? mid(a, b) : null;
      const mbc = e[1] ? mid(b, c) : null;
      const mca = e[2] ? mid(c, a) : null;
      if (mab && mbc && mca) out.push(a, mab, mca, mab, b, mbc, mca, mbc, c, mab, mbc, mca);
      else if (mab && mbc) out.push(mab, b, mbc, a, mab, mbc, a, mbc, c);
      else if (mbc && mca) out.push(mbc, c, mca, b, mbc, mca, b, mca, a);
      else if (mca && mab) out.push(mca, a, mab, c, mca, mab, c, mab, b);
      else if (mab) out.push(a, mab, c, mab, b, c);
      else if (mbc) out.push(b, mbc, a, mbc, c, a);
      else if (mca) out.push(c, mca, b, mca, a, b);
    }
    v = out;
    if (!split) break;
  }
  const r = new BufferGeometry();
  let off = 0;
  names.forEach((k, j) => {
    const arr = new Float32Array(v.length * sizes[j]);
    for (let i = 0; i < v.length; i++)
      for (let c = 0; c < sizes[j]; c++) arr[i * sizes[j] + c] = v[i][off + c];
    off += sizes[j];
    r.setAttribute(k, new BufferAttribute(arr, sizes[j]));
  });
  if (stride === 0) throw new Error("Lưới rỗng");
  return r;
}

/** Nhân màu đỉnh bằng hàm của vị trí và pháp tuyến. */
export function tint(
  g: BufferGeometry,
  fn: (x: number, y: number, z: number, ny: number) => number | Rgb,
): BufferGeometry {
  const p = g.getAttribute("position");
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const n = g.getAttribute("normal");
  const old = g.getAttribute("color");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = fn(p.getX(i), p.getY(i), p.getZ(i), n.getY(i));
    for (let j = 0; j < 3; j++)
      c[i * 3 + j] = Math.min(
        1,
        (typeof k === "number" ? k : k[j]) * (old ? old.array[i * 3 + j] : 1),
      );
  }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g;
}

// ---------- bóng tiếp xúc ----------
/** Cây hộp bao (chia giữa) của mọi tam giác chắn sáng, chỉ để hỏi khoảng cách chạm gần nhất. */
export class Occluder {
  private tri: Float32Array;
  private box: Float32Array;
  private node: Int32Array; // [con trái | đầu tam giác, số tam giác]
  private used = 0;
  readonly count: number;

  constructor(geos: BufferGeometry[]) {
    const t: number[] = [];
    for (const g of geos) {
      const p = g.getAttribute("position");
      const ix = g.getIndex();
      const n = ix ? ix.count : p.count;
      for (let i = 0; i < n; i++) {
        const k = ix ? ix.getX(i) : i;
        t.push(p.getX(k), p.getY(k), p.getZ(k));
      }
    }
    const nt = t.length / 9;
    this.count = nt;
    const order = Int32Array.from({ length: nt }, (_, i) => i);
    const cen = new Float32Array(nt * 3);
    for (let i = 0; i < nt; i++)
      for (let a = 0; a < 3; a++)
        cen[i * 3 + a] = (t[i * 9 + a] + t[i * 9 + 3 + a] + t[i * 9 + 6 + a]) / 3;
    this.box = new Float32Array(Math.max(1, nt) * 2 * 6);
    this.node = new Int32Array(Math.max(1, nt) * 2 * 2);
    const build = (id: number, lo: number, hi: number) => {
      const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      const cb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
      for (let q = lo; q < hi; q++) {
        const k = order[q];
        for (let a = 0; a < 3; a++) {
          for (let w = 0; w < 3; w++) {
            const x = t[k * 9 + w * 3 + a];
            if (x < b[a]) b[a] = x;
            if (x > b[a + 3]) b[a + 3] = x;
          }
          const x = cen[k * 3 + a];
          if (x < cb[a]) cb[a] = x;
          if (x > cb[a + 3]) cb[a + 3] = x;
        }
      }
      this.box.set(b, id * 6);
      let ax = 0;
      for (let a = 1; a < 3; a++) if (cb[a + 3] - cb[a] > cb[ax + 3] - cb[ax]) ax = a;
      if (hi - lo <= 4 || cb[ax + 3] - cb[ax] < 1e-6) {
        this.node[id * 2] = lo;
        this.node[id * 2 + 1] = hi - lo;
        return;
      }
      const m = (cb[ax] + cb[ax + 3]) / 2;
      let i = lo;
      let j = hi - 1;
      while (i <= j) {
        if (cen[order[i] * 3 + ax] < m) i++;
        else {
          const s = order[i];
          order[i] = order[j];
          order[j] = s;
          j--;
        }
      }
      if (i === lo || i === hi) i = (lo + hi) >> 1;
      const l = this.used;
      this.used += 2;
      this.node[id * 2] = l;
      this.node[id * 2 + 1] = 0;
      build(l, lo, i);
      build(l + 1, i, hi);
    };
    this.used = 1;
    if (nt) build(0, 0, nt);
    this.tri = new Float32Array(nt * 9);
    for (let i = 0; i < nt; i++)
      for (let a = 0; a < 9; a++) this.tri[i * 9 + a] = t[order[i] * 9 + a];
  }

  private stack = new Int32Array(128);
  /** Khoảng cách tới mặt chắn gần nhất dọc tia, tối đa `far` (trả `far` nếu không chạm). */
  hit(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number): number {
    if (!this.count) return far;
    const { box, node, tri, stack } = this;
    const ix = 1 / (dx || 1e-9);
    const iy = 1 / (dy || 1e-9);
    const iz = 1 / (dz || 1e-9);
    let best = far;
    let sp = 0;
    stack[sp++] = 0;
    while (sp) {
      const id = stack[--sp];
      const b = id * 6;
      const x0 = (box[b] - ox) * ix;
      const x1 = (box[b + 3] - ox) * ix;
      const y0 = (box[b + 1] - oy) * iy;
      const y1 = (box[b + 4] - oy) * iy;
      const z0 = (box[b + 2] - oz) * iz;
      const z1 = (box[b + 5] - oz) * iz;
      const tn = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0);
      const tf = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
      if (tn > tf) continue;
      const n = node[id * 2 + 1];
      const l = node[id * 2];
      if (!n) {
        stack[sp++] = l;
        stack[sp++] = l + 1;
        continue;
      }
      for (let k = l; k < l + n; k++) {
        const q = k * 9;
        const e1x = tri[q + 3] - tri[q];
        const e1y = tri[q + 4] - tri[q + 1];
        const e1z = tri[q + 5] - tri[q + 2];
        const e2x = tri[q + 6] - tri[q];
        const e2y = tri[q + 7] - tri[q + 1];
        const e2z = tri[q + 8] - tri[q + 2];
        const px = dy * e2z - dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-10) continue;
        const inv = 1 / det;
        const tx = ox - tri[q];
        const ty = oy - tri[q + 1];
        const tz = oz - tri[q + 2];
        const u = (tx * px + ty * py + tz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y;
        const qy = tz * e1x - tx * e1z;
        const qz = tx * e1y - ty * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (d > 1e-4 && d < best) best = d;
      }
    }
    return best;
  }
}

const RAYS: V3[] = (() => {
  // 28 hướng phân bố theo cosin quanh trục z.
  const N = 28;
  return Array.from({ length: N }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / N);
    const a = i * 2.399963;
    return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)] as V3;
  });
})();

/**
 * Nướng bóng tiếp xúc: mỗi đỉnh bắn 28 tia quanh pháp tuyến, mặt chắn càng gần càng tối. Nhân vào màu đỉnh, tối
 * nhất còn `floor`. `far` là tầm ảnh hưởng (m). Mặt đất tính là một mặt chắn ở `ground`.
 */
export function bakeAo(
  g: BufferGeometry,
  occ: Occluder,
  o: { far?: number; floor?: number; ground?: number | null; pow?: number } = {},
): BufferGeometry {
  const far = o.far ?? 5;
  const floor = o.floor ?? 0.3;
  const ground = o.ground === undefined ? 0 : o.ground;
  const cache = new Map<string, number>();
  const p = g.getAttribute("position");
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  const n = g.getAttribute("normal");
  const old = g.getAttribute("color");
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i);
    const ny = n.getY(i);
    const nz = n.getZ(i);
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const key = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)},${Math.round(nx * 8)},${Math.round(ny * 8)},${Math.round(nz * 8)}`;
    let k = cache.get(key);
    if (k === undefined) {
      // Hệ trục quanh pháp tuyến.
      const s = nz >= 0 ? 1 : -1;
      const a = -1 / (s + nz);
      const b = nx * ny * a;
      const t = [1 + s * nx * nx * a, s * b, -s * nx];
      const w = [b, s + ny * ny * a, -ny];
      const ox = x + nx * 0.03;
      const oy = y + ny * 0.03;
      const oz = z + nz * 0.03;
      let sum = 0;
      for (const [rx, ry, rz] of RAYS) {
        const dx = t[0] * rx + w[0] * ry + nx * rz;
        const dy = t[1] * rx + w[1] * ry + ny * rz;
        const dz = t[2] * rx + w[2] * ry + nz * rz;
        let d = occ.hit(ox, oy, oz, dx, dy, dz, far);
        if (ground !== null && dy < -1e-3) {
          const dg = (ground - oy) / dy;
          if (dg > 0 && dg < d) d = dg;
        }
        const q = 1 - d / far;
        sum += q * q;
      }
      k = Math.max(floor, (1 - sum / RAYS.length) ** (o.pow ?? 1.25));
      cache.set(key, k);
    }
    for (let j = 0; j < 3; j++) c[i * 3 + j] = k * (old ? old.array[i * 3 + j] : 1);
  }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g;
}
