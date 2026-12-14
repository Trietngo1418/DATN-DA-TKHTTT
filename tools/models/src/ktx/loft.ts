// Khối vuốt theo đường cong (tiết diện siêu elip như nhựa đúc) và tiện ích đi kèm, dùng chung cho các mô hình
// của bản thử trang mở đầu lần năm (xe đạp điện, xe buýt nội bộ, người đi bộ).
import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Vector3 } from "three";

const v = (x: number, y: number, z = 0) => new Vector3(x, y, z);

export type Half = (t: number) => [number, number];
/** Nội suy tuyến tính theo các mốc [t, a, b]. */
export function ramp(stops: [number, number, number][]): Half {
  return (t) => {
    for (let i = 1; i < stops.length; i++) {
      const [t1, a1, b1] = stops[i];
      const [t0, a0, b0] = stops[i - 1];
      if (t <= t1) {
        const k = (t - t0) / (t1 - t0 || 1);
        const s = k * k * (3 - 2 * k);
        return [a0 + (a1 - a0) * s, b0 + (b1 - b0) * s];
      }
    }
    const last = stops[stops.length - 1];
    return [last[1], last[2]];
  };
}

/**
 * Khối vuốt theo đường cong trong mặt XY: tiết diện siêu elip (mũ `pow`, 2 là elip, lớn hơn là vuông dần như
 * nhựa đúc), nửa kích thước `half(t)` = [theo pháp tuyến trong mặt XY, theo Z]. Bịt hai đầu.
 */
export function loft(pts: Vector3[], half: Half, segs = 40, radial = 28, pow = 3): BufferGeometry {
  const curve = new CatmullRomCurve3(pts, false, "centripetal");
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const e = 2 / pow;
  const sgn = (x: number) => (x < 0 ? -1 : 1);
  const rings: Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const T = curve.getTangentAt(t);
    const N = v(T.y, -T.x, 0).normalize();
    const [a, b] = half(t);
    rings.push(p);
    for (let j = 0; j < radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const cx = sgn(c) * Math.abs(c) ** e;
      const cy = sgn(s) * Math.abs(s) ** e;
      pos.push(p.x + N.x * a * cx, p.y + N.y * a * cx, p.z + b * cy);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < segs; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      idx.push(a, c, b, b, c, d);
    }
  // Nắp hai đầu: tâm và quạt.
  for (const [ring, flip] of [
    [0, true],
    [segs, false],
  ] as const) {
    const ci = pos.length / 3;
    const p = rings[ring];
    pos.push(p.x, p.y, p.z);
    uv.push(0.5, ring / segs);
    for (let j = 0; j < radial; j++) {
      const a = ring * radial + j;
      const b = ring * radial + ((j + 1) % radial);
      if (flip) idx.push(ci, a, b);
      else idx.push(ci, b, a);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Điểm trên cung tròn quanh tâm c, góc độ (0 là phía trước +X, ngược chiều kim đồng hồ nhìn từ +Z). */
export const arc = (c: Vector3, r: (t: number) => number, a0: number, a1: number, n = 9) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    return v(c.x + Math.cos(a) * r(t), c.y + Math.sin(a) * r(t), 0);
  });
