// Cây non và hoa giấy cho sân KTX (bản thử cổng b): tán thưa thấy trời qua kẽ lá như ảnh Tuổi Trẻ,
// không dùng khối cầu lõi như cây campus. Lá là thẻ chéo nhau dùng texture lá có alpha.
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector3 } from "three";
import { rng } from "../campus/props.ts";
import { merge, rod } from "../lib/shapes.ts";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** Một thẻ vuông cạnh `s`, tâm `c`, pháp tuyến ngẫu nhiên lệch lên trên. Có màu đỉnh `k` (độ sáng). */
function card(
  out: { p: number[]; n: number[]; uv: number[]; c: number[] },
  c: Vector3,
  s: number,
  r: () => number,
  k: number,
) {
  const n = V(r() - 0.5, 0.35 + r() * 0.8, r() - 0.5).normalize();
  const q = new Quaternion().setFromUnitVectors(V(0, 0, 1), n);
  const spin = new Quaternion().setFromAxisAngle(n, r() * Math.PI * 2);
  q.premultiply(spin);
  const h = s / 2;
  const corners = [V(-h, -h, 0), V(h, -h, 0), V(h, h, 0), V(-h, h, 0)].map((p) =>
    p.applyQuaternion(q).add(c),
  );
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  for (const i of [0, 1, 2, 0, 2, 3]) {
    const p = corners[i];
    out.p.push(p.x, p.y, p.z);
    out.n.push(n.x, n.y, n.z);
    out.uv.push(uvs[i * 2], uvs[i * 2 + 1]);
    out.c.push(k, k, k * 0.95);
  }
}

function cardsGeometry(o: { p: number[]; n: number[]; uv: number[]; c: number[] }): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(o.p), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(o.n), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(o.uv), 2));
  g.setAttribute("color", new BufferAttribute(new Float32Array(o.c), 3));
  return g;
}

/**
 * Cây non cao chừng 4,5 m: thân mảnh 2 m, năm sáu cành chĩa lên, mỗi cành một chùm thẻ lá thưa.
 * Trả về thân (gồm cành) và lá (có màu đỉnh: lá dưới, lá trong tối hơn).
 */
export function youngTree(seed: number): { trunk: BufferGeometry; leaves: BufferGeometry } {
  const r = rng(seed);
  const trunk: BufferGeometry[] = [];
  const fork = V((r() - 0.5) * 0.15, 1.9 + r() * 0.4, (r() - 0.5) * 0.15);
  trunk.push(rod(V(0, 0, 0), fork, 0.075, 7, false));
  const out = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[] };
  const branches = 5 + Math.floor(r() * 2);
  for (let b = 0; b < branches; b++) {
    const a = (b / branches) * Math.PI * 2 + r() * 0.6;
    const spread = 0.7 + r() * 0.7;
    const tip = fork.clone().add(V(Math.cos(a) * spread, 1.4 + r() * 1.1, Math.sin(a) * spread));
    trunk.push(rod(fork, tip, 0.035, 5, false));
    // Chùm lá: 9–14 thẻ quanh ngọn cành và dọc nửa trên cành.
    const n = 9 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const t = 0.45 + r() * 0.75;
      const base = fork.clone().lerp(tip, Math.min(1, t));
      const c = base.add(V((r() - 0.5) * 0.9, (r() - 0.3) * 0.6, (r() - 0.5) * 0.9));
      const k = 0.55 + 0.45 * Math.min(1, (c.y - 2) / 2.5);
      card(out, c, 0.55 + r() * 0.35, r, k);
    }
  }
  return { trunk: merge(trunk), leaves: cardsGeometry(out) };
}

/**
 * Chậu hoa giấy ở lan can lô gia: chậu nhỏ, cành rủ, nhiều thẻ hoa hồng sen và ít thẻ lá.
 * Gốc ở đáy chậu; cao chừng 1,1 m, xòe chừng 0,9 m.
 */
export function bougainvilleaPot(seed: number): {
  pot: BufferGeometry;
  leaves: BufferGeometry;
  blooms: BufferGeometry;
} {
  const r = rng(seed);
  const lv = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[] };
  const fl = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[] };
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.45;
    const c = V(Math.cos(a) * d, 0.35 + r() * 0.75 - d * 0.4, Math.sin(a) * d * 0.7);
    card(lv, c, 0.3 + r() * 0.15, r, 0.6 + r() * 0.4);
  }
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.15 + r() * 0.42;
    const c = V(Math.cos(a) * d, 0.45 + r() * 0.75 - d * 0.5, Math.sin(a) * d * 0.7);
    card(fl, c, 0.26 + r() * 0.16, r, 0.8 + r() * 0.2);
  }
  const pot = rod(V(0, 0, 0), V(0, 0.3, 0), 0.16, 10, true);
  return { pot, leaves: cardsGeometry(lv), blooms: cardsGeometry(fl) };
}

/**
 * Cụm dương xỉ trồng đất (quanh bệ bảng tên, ảnh hh-01): 9–12 lá lược dài, cong xòe từ gốc, đầu lá rủ xuống. Mỗi lá
 * là sống lá mảnh và hai hàng lá chét hẹp ngắn dần về ngọn; dựng bằng hình, không dùng thẻ lá (thẻ lá rộng trông
 * như rau hay lá rụng). Gốc ở mặt đất; lá dài 0,9–1,2 (`tall`: 1,3–1,6, dựng đứng hơn), đơn vị của hệ đặt vào.
 */
export function fernClump(seed: number, opts: { tall?: boolean } = {}): BufferGeometry {
  const r = rng(seed);
  const pos: number[] = [];
  const idx: number[] = [];
  const vert = (p: Vector3) => {
    pos.push(p.x, p.y, p.z);
    return pos.length / 3 - 1;
  };
  const P = (i: number) => V(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (a: number, b: number, c: number) => {
    // Mặt trước hướng lên: vật liệu hai mặt lấy pháp tuyến theo chiều vòng.
    const up =
      P(b)
        .sub(P(a))
        .cross(P(c).sub(P(a))).y >= 0;
    idx.push(...(up ? [a, b, c] : [a, c, b]));
  };
  const fronds = opts.tall ? 14 : 9 + Math.floor(r() * 4);
  const N = 9;
  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + r() * 0.5;
    const dir = V(Math.cos(az), 0, Math.sin(az));
    const side = V(-dir.z, 0, dir.x);
    const L = opts.tall ? 1.3 + r() * 0.3 : 0.9 + r() * 0.3;
    // Góc ngẩng ở gốc và độ rủ ở ngọn (rad).
    const e0 = opts.tall ? 1.25 + r() * 0.2 : 0.95 + r() * 0.35;
    const droop = opts.tall ? 0.9 : 1.5 + r() * 0.3;
    const spine: Vector3[] = [V(dir.x * 0.03, 0.02, dir.z * 0.03)];
    for (let k = 1; k <= N; k++) {
      const th = e0 - droop * ((k - 0.5) / N);
      const step = dir
        .clone()
        .multiplyScalar(Math.cos(th))
        .add(V(0, Math.sin(th), 0))
        .multiplyScalar(L / N);
      spine.push(spine[k - 1].clone().add(step));
    }
    const sp = spine.map(vert);
    // Lá chét: răng cưa hai bên sống lá, mỗi đốt một lá chét hẹp chĩa về phía ngọn, rủ nhẹ, ngắn dần về ngọn.
    // Lá chét dùng chung đỉnh với sống lá (ít đỉnh: dải cây quanh bệ nằm trong lượt tải đầu).
    for (let k = 1; k < N; k++) {
      const t = k / N;
      const lp = L * 0.2 * (1 - t * 0.8);
      const tan = spine[k + 1].clone().sub(spine[k]).normalize();
      for (const s of [1, -1]) {
        const tip = vert(
          spine[k]
            .clone()
            .add(side.clone().multiplyScalar(s * lp))
            .add(tan.clone().multiplyScalar(lp * 0.55))
            .add(V(0, -lp * 0.18, 0)),
        );
        tri(sp[k], sp[k + 1], tip);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Bụi hoa giấy trồng đất (bồn thềm, quanh gò): tán xòe thấp, lá dày ở dưới, chùm hoa hồng sen ở ngọn và mép.
 * Gốc ở mặt đất; cao chừng 0,9 m, xòe chừng 1,4 m. Không còn khối tròn trơn: toàn thẻ lá, thẻ hoa.
 */
export function bougainvilleaShrub(seed: number): {
  leaves: BufferGeometry;
  blooms: BufferGeometry;
} {
  const r = rng(seed);
  const lv = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[] };
  const fl = { p: [] as number[], n: [] as number[], uv: [] as number[], c: [] as number[] };
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 0.68;
    const c = V(Math.cos(a) * d, 0.18 + r() * 0.55 * (1 - d * 0.6), Math.sin(a) * d * 0.8);
    card(lv, c, 0.3 + r() * 0.16, r, 0.55 + r() * 0.35);
  }
  for (let i = 0; i < 30; i++) {
    const a = r() * Math.PI * 2;
    const d = 0.2 + r() * 0.52;
    const c = V(Math.cos(a) * d, 0.42 + r() * 0.45 - d * 0.25, Math.sin(a) * d * 0.8);
    card(fl, c, 0.22 + r() * 0.14, r, 0.8 + r() * 0.2);
  }
  return { leaves: cardsGeometry(lv), blooms: cardsGeometry(fl) };
}

export const at = (x: number, y: number, z: number, s = 1, ry = 0) =>
  new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new Matrix4().makeRotationY(ry))
    .multiply(new Matrix4().makeScale(s, s, s));
