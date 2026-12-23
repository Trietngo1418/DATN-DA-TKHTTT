// Vật cản vẽ hàng loạt (thân cây, trụ đèn, cọc, hàng rào cây, ô tô): mỗi bản một hình chữ nhật dưới chân,
// xếp vào ô lưới để hỏi nhanh. Phần hình học là hàm thuần, có test.
import { type InstancedMesh, Matrix4, Vector3 } from "three";
import { slice } from "./world";

/** Hình chữ nhật xoay trên mặt đất: tâm, hướng trục dài (đơn vị), nửa hai cạnh (m). */
export type Post = {
  name?: string;
  x: number;
  z: number;
  ux: number;
  uz: number;
  hu: number;
  hv: number;
};

const CELL = 6;
const key = (i: number, k: number) => `${i},${k}`;
/** Chỉ tính phần thân nằm trong tầm xe và người (m trên chân vật): rễ xòe, tán trên cao không tính. */
const LOW = 0.25;
const TALL = 1.1;
/** Thân cây đo ở ngang tay lái: gốc trong mô hình xòe thành ụ đất rộng vài mét nằm chìm dưới mặt đất. */
const TRUNK = /trunk|shaft/;
const TRUNK_LOW = 0.8;
const TRUNK_TALL = 1.4;
const THICK = 0.22;
/** Máy quay cách thân cây ít nhất chừng này (m). */
const TRUNK_CLEAR = 0.55;

/** Khoảng cách từ một điểm tới mép vật (0 là ở trong). */
export function away(p: Post, x: number, z: number): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const u = Math.max(0, Math.abs(dx * p.ux + dz * p.uz) - p.hu);
  const v = Math.max(0, Math.abs(dz * p.ux - dx * p.uz) - p.hv);
  return Math.hypot(u, v);
}

/** Bốn góc của vật trên mặt bằng, theo vòng. */
export function cornersOfPost(p: Post): { x: number; z: number }[] {
  return (
    [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ] as const
  ).map(([a, b]) => ({
    x: p.x + p.ux * p.hu * a - p.uz * p.hv * b,
    z: p.z + p.uz * p.hu * a + p.ux * p.hv * b,
  }));
}

export class Posts {
  private readonly grid = new Map<string, Post[]>();
  count = 0;

  add(p: Post): void {
    this.count++;
    const r = Math.hypot(p.hu, p.hv) + 2;
    for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++)
      for (let k = Math.floor((p.z - r) / CELL); k <= Math.floor((p.z + r) / CELL); k++) {
        const at = this.grid.get(key(i, k));
        if (at) at.push(p);
        else this.grid.set(key(i, k), [p]);
      }
  }

  /** Bề ngang nhỏ nhất, lớn nhất theo tên lưới, cho bản đồ va chạm của bản dev. */
  sizes(): Record<string, string> {
    const by: Record<string, [number, number, number]> = {};
    for (const p of new Set([...this.grid.values()].flat())) {
      by[p.name ?? ""] ??= [9e9, 0, 0];
      const b = by[p.name ?? ""];
      b[0] = Math.min(b[0], p.hu * 2, p.hv * 2);
      b[1] = Math.max(b[1], p.hu * 2, p.hv * 2);
      b[2]++;
    }
    return Object.fromEntries(
      Object.entries(by).map(([k, b]) => [k, `${b[0].toFixed(2)}–${b[1].toFixed(2)} ×${b[2]}`]),
    );
  }

  /** Các vật quanh (x, z). */
  around(x: number, z: number): readonly Post[] {
    return this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? [];
  }

  /** Vật gần nhất cách bao xa (m); quá 2 m thì trả vô cùng. */
  near(x: number, z: number): number {
    let best = Number.POSITIVE_INFINITY;
    for (const p of this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) {
      const d = away(p, x, z);
      if (d <= 2 && d < best) best = d;
    }
    return best;
  }
}

/** Thân cây, trụ đèn chặn tầm nhìn từ (x, z) tới (tx, tz) ở phần thứ mấy (0…1)? Vật thấp thì nhìn qua được. */
export function trunkOnLine(posts: Posts, x: number, z: number, tx: number, tz: number): number {
  const len = Math.hypot(tx - x, tz - z);
  for (let d = 0.3; d < len; d += 0.12) {
    const px = x + ((tx - x) * d) / len;
    const pz = z + ((tz - z) * d) / len;
    for (const p of posts.around(px, pz))
      if (TRUNK.test(p.name ?? "") && away(p, px, pz) < TRUNK_CLEAR) return d / len;
  }
  return 1;
}

const v = new Vector3();
const one = new Matrix4();
const tri = [new Vector3(), new Vector3(), new Vector3()] as const;

/** Gom chân của mọi bản trong một lưới vẽ hàng loạt: cắt lưới theo tầm thân xe rồi lấy bề rộng thật ở đó. */
export function addInstances(posts: Posts, m: InstancedMesh): void {
  const pos = m.geometry.attributes.position;
  const index = m.geometry.index;
  if (!pos) return;
  const corners = index ? index.count : pos.count;
  const edges: number[] = [];
  const trunk = TRUNK.test(m.name);
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, one);
    one.premultiply(m.matrixWorld);
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(one);
      low = Math.min(low, v.y);
      high = Math.max(high, v.y);
    }
    // Vật thấp hơn tầm gờ (bó cây sát đất) thì bánh lướt qua.
    if (high - low < LOW) continue;
    edges.length = 0;
    for (let k = 0; k + 2 < corners; k += 3) {
      for (let j = 0; j < 3; j++)
        tri[j].fromBufferAttribute(pos, index ? index.getX(k + j) : k + j).applyMatrix4(one);
      slice(
        tri[0],
        tri[1],
        tri[2],
        low + (trunk ? TRUNK_LOW : LOW),
        low + (trunk ? TRUNK_TALL : TALL),
        edges,
      );
    }
    if (!edges.length) continue;
    // Trục ngang của bản đó theo thế giới, để hàng rào và ô tô xoay chéo vẫn ôm sát.
    v.setFromMatrixColumn(one, 0);
    const len = Math.hypot(v.x, v.z) || 1;
    const ux = v.x / len;
    const uz = v.z / len;
    let u0 = Number.POSITIVE_INFINITY;
    let u1 = Number.NEGATIVE_INFINITY;
    let w0 = u0;
    let w1 = u1;
    for (let k = 0; k < edges.length; k += 2) {
      const u = edges[k] * ux + edges[k + 1] * uz;
      const w = edges[k + 1] * ux - edges[k] * uz;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      w0 = Math.min(w0, w);
      w1 = Math.max(w1, w);
    }
    if (trunk) {
      // Bản nhẹ của cây còn vài mặt tam giác kéo từ gốc xòe lên cao: lấy trung vị làm tim, thân to vừa phải.
      const mid = (from: number) => {
        const a = edges.filter((_, k) => k % 2 === from).sort((p, q) => p - q);
        return a[a.length >> 1];
      };
      posts.add({
        name: m.name,
        x: mid(0),
        z: mid(1),
        ux,
        uz,
        hu: Math.min((u1 - u0) / 2, THICK),
        hv: Math.min((w1 - w0) / 2, THICK),
      });
      continue;
    }
    const u = (u0 + u1) / 2;
    const w = (w0 + w1) / 2;
    posts.add({
      name: m.name,
      x: u * ux - w * uz,
      z: u * uz + w * ux,
      ux,
      uz,
      hu: (u1 - u0) / 2,
      hv: (w1 - w0) / 2,
    });
  }
}
