// Vật cản vẽ hàng loạt (thân cây, trụ đèn, cọc, hàng rào cây, ô tô): mỗi bản một hình chữ nhật dưới chân,
// xếp vào ô lưới để hỏi nhanh. Phần hình học là hàm thuần, có test.
import { type InstancedMesh, Matrix4, Vector3 } from "three";

/** Hình chữ nhật xoay trên mặt đất: tâm, hướng trục dài (đơn vị), nửa hai cạnh (m). */
export type Post = { x: number; z: number; ux: number; uz: number; hu: number; hv: number };

const CELL = 6;
const key = (i: number, k: number) => `${i},${k}`;
/** Chỉ tính phần thân nằm trong tầm xe và người (m trên chân vật). */
const TALL = 1.2;

/** Khoảng cách từ một điểm tới mép vật (0 là ở trong). */
export function away(p: Post, x: number, z: number): number {
  const dx = x - p.x;
  const dz = z - p.z;
  const u = Math.max(0, Math.abs(dx * p.ux + dz * p.uz) - p.hu);
  const v = Math.max(0, Math.abs(dz * p.ux - dx * p.uz) - p.hv);
  return Math.hypot(u, v);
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

const v = new Vector3();
const one = new Matrix4();

/** Gom chân của mọi bản trong một lưới vẽ hàng loạt. */
export function addInstances(posts: Posts, m: InstancedMesh): void {
  const pos = m.geometry.attributes.position;
  if (!pos) return;
  for (let i = 0; i < m.count; i++) {
    m.getMatrixAt(i, one);
    one.premultiply(m.matrixWorld);
    const pts: { x: number; y: number; z: number }[] = [];
    let low = Number.POSITIVE_INFINITY;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(one);
      low = Math.min(low, v.y);
      pts.push({ x: v.x, y: v.y, z: v.z });
    }
    // Trục ngang của bản đó theo thế giới, để hàng rào và ô tô xoay chéo vẫn ôm sát.
    v.setFromMatrixColumn(one, 0);
    const len = Math.hypot(v.x, v.z) || 1;
    const ux = v.x / len;
    const uz = v.z / len;
    let u0 = Number.POSITIVE_INFINITY;
    let u1 = Number.NEGATIVE_INFINITY;
    let w0 = u0;
    let w1 = u1;
    for (const p of pts) {
      if (p.y > low + TALL) continue;
      const u = p.x * ux + p.z * uz;
      const w = p.z * ux - p.x * uz;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      w0 = Math.min(w0, w);
      w1 = Math.max(w1, w);
    }
    if (u0 > u1) continue;
    const u = (u0 + u1) / 2;
    const w = (w0 + w1) / 2;
    posts.add({
      x: u * ux - w * uz,
      z: u * uz + w * ux,
      ux,
      uz,
      hu: (u1 - u0) / 2,
      hv: (w1 - w0) / 2,
    });
  }
}
