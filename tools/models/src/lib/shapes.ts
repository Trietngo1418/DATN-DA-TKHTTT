// Hình khối dùng chung cho mô hình: mọi cạnh lộ ra cận cảnh đều bo hoặc vát.
// Quy ước: mét, Y lên; xe hướng +X; trục bánh xe song song Z.
import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Matrix4,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  type Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Hình chữ nhật bo góc trong mặt phẳng XY, tâm ở gốc. */
export function roundedRect(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  const rr = Math.min(r, w / 2, h / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

/**
 * Khối hộp bo góc và vát mép: rộng `x`, cao `y`, sâu `z` (ngoài cùng, đã tính vát), tâm ở gốc.
 * Góc đứng bo bán kính `r`, mép trên và dưới vát `bevel`.
 */
export function roundedBox(
  x: number,
  y: number,
  z: number,
  r: number,
  bevel: number,
  segs = 4,
): BufferGeometry {
  const b = Math.min(bevel, z / 2 - 1e-4, x / 2 - 1e-4, y / 2 - 1e-4);
  const g = new ExtrudeGeometry(roundedRect(x - 2 * b, y - 2 * b, Math.max(r - b, 0.0005)), {
    depth: z - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: segs,
    curveSegments: segs * 2,
  });
  g.translate(0, 0, -(z - 2 * b) / 2);
  g.computeVertexNormals();
  return g;
}

/** Ống tròn theo đường cong qua các điểm, bịt hai đầu bằng nửa cầu. */
export function tube(
  points: Vector3[],
  radius: number,
  radial = 16,
  segments = 48,
  caps = true,
): BufferGeometry {
  const curve = new CatmullRomCurve3(points, false, "centripetal");
  const parts: BufferGeometry[] = [new TubeGeometry(curve, segments, radius, radial, false)];
  if (caps) {
    for (const p of [points[0], points[points.length - 1]]) {
      parts.push(
        new SphereGeometry(radius, radial, Math.max(6, radial / 2)).translate(p.x, p.y, p.z),
      );
    }
  }
  return merge(parts);
}

/** Ống thẳng giữa hai điểm (ít đoạn hơn `tube`). */
export function rod(
  a: Vector3,
  b: Vector3,
  radius: number,
  radial = 14,
  caps = true,
): BufferGeometry {
  return tube([a, a.clone().lerp(b, 0.5), b], radius, radial, 2, caps);
}

/** Gộp nhiều hình (đổi về không chỉ mục, cùng thuộc tính position/normal/uv). */
export function merge(parts: BufferGeometry[]): BufferGeometry {
  const norm = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p.clone();
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    if (!g.getAttribute("uv")) {
      const n = g.getAttribute("position").count;
      g.setAttribute("uv", new BufferAttribute(new Float32Array(n * 2), 2));
    }
    for (const name of Object.keys(g.attributes)) {
      if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    }
    return g;
  });
  const merged = mergeGeometries(norm, false);
  if (!merged) throw new Error("Không gộp được hình (thuộc tính lệch nhau)");
  return merged;
}

/** Áp ma trận lên bản sao của hình. */
export function place(g: BufferGeometry, m: Matrix4): BufferGeometry {
  return g.clone().applyMatrix4(m);
}

/** Lốp tiện: tiết diện bo tròn hai vai, mặt lốp gần phẳng; trục bánh song song Z. UV u chạy quanh chu vi. */
export function tire(radius: number, width: number, segments = 96): BufferGeometry {
  const r0 = radius - width * 0.72; // mép trong (chân lốp)
  const pts: Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -Math.PI / 2 + t * Math.PI;
    // Siêu elip: vai bo, mặt lốp phẳng nhẹ.
    const cx = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.6;
    const cy = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.9;
    pts.push(new Vector2(r0 + (radius - r0) * (0.5 + 0.5 * cx), (width / 2) * cy));
  }
  const g = new LatheGeometry(pts, segments);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Vành và đùm bánh xe: đĩa tiện theo biên dạng, trục song song Z. */
export function rim(
  outer: number,
  width: number,
  hub: number,
  depth: number,
  segments = 64,
): BufferGeometry {
  const profile = [
    new Vector2(hub * 0.45, -depth / 2),
    new Vector2(hub, -depth / 2),
    new Vector2(hub * 1.1, -width * 0.18),
    new Vector2(outer * 0.92, -width * 0.42),
    new Vector2(outer, -width / 2),
    new Vector2(outer, width / 2),
    new Vector2(outer * 0.92, width * 0.42),
    new Vector2(hub * 1.1, width * 0.18),
    new Vector2(hub, depth / 2),
    new Vector2(hub * 0.45, depth / 2),
  ];
  const g = new LatheGeometry(profile, segments);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Vành rỗng của bánh nan hoa: tiết diện chữ U ở mép ngoài, trục song song Z. */
export function hoop(outer: number, width: number, depth: number, segments = 96): BufferGeometry {
  const inner = outer - depth;
  const profile = [
    new Vector2(inner, -width * 0.32),
    new Vector2(inner + depth * 0.35, -width / 2),
    new Vector2(outer, -width / 2),
    new Vector2(outer, width / 2),
    new Vector2(inner + depth * 0.35, width / 2),
    new Vector2(inner, width * 0.32),
    new Vector2(inner, -width * 0.32),
  ];
  const g = new LatheGeometry(profile, segments);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Trụ trục song song Z (đùm, trục). */
export function cylinderZ(radius: number, length: number, radial = 24): BufferGeometry {
  return new CylinderGeometry(radius, radius, length, radial).rotateX(Math.PI / 2);
}

/** Tấm phẳng có UV đầy đủ, pháp tuyến hướng +Z (dùng cho decal và nhãn). */
export function decal(w: number, h: number): BufferGeometry {
  // glTF đọc texture với hàng đầu tiên ở trên (v = 0), còn PlaneGeometry đặt v = 1 ở trên: lật v.
  const g = new PlaneGeometry(w, h);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
  return g;
}

/** Ma trận: xoay theo thứ tự Y, Z, X rồi tịnh tiến tới (x, y, z). */
export function tr(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 {
  return new Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new Matrix4().makeRotationY(ry))
    .multiply(new Matrix4().makeRotationZ(rz))
    .multiply(new Matrix4().makeRotationX(rx));
}

/**
 * Giữ phần hình học có z ≤ zMax (hệ của chính hình, chưa nhân ma trận). Tam giác vắt qua mặt z = zMax bị cắt đúng
 * tại mặt đó, mọi thuộc tính (UV, màu đỉnh, pháp tuyến) nội suy tuyến tính, pháp tuyến chuẩn hóa lại. Không đỉnh nào
 * vượt thì trả lại chính hình đó, để phần không bị cắt giữ nguyên từng byte. Kết quả không có chỉ mục (toGlb hàn lại).
 */
export function clipZ(g: BufferGeometry, zMax: number): BufferGeometry {
  const pos = g.getAttribute("position");
  let over = false;
  for (let i = 0; i < pos.count && !over; i++) over = pos.getZ(i) > zMax;
  if (!over) return g;
  if (g.groups.length) throw new Error("clipZ: chưa hỗ trợ hình có nhóm vật liệu");
  const src = g.index ? g.toNonIndexed() : g;
  const names = Object.keys(src.attributes);
  const attrs = names.map((n) => src.getAttribute(n));
  const zi = names.indexOf("position");
  type Vert = number[][];
  const vert = (i: number): Vert =>
    attrs.map((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  const lerp = (a: Vert, b: Vert, t: number): Vert =>
    a.map((arr, j) => arr.map((x, k) => x + (b[j][k] - x) * t));
  const out: number[][] = names.map(() => []);
  const n = src.getAttribute("position").count;
  for (let t = 0; t < n; t += 3) {
    const tri = [vert(t), vert(t + 1), vert(t + 2)];
    const poly: Vert[] = [];
    for (let i = 0; i < 3; i++) {
      const a = tri[i];
      const b = tri[(i + 1) % 3];
      const za = a[zi][2];
      const zb = b[zi][2];
      if (za <= zMax) poly.push(a);
      // Chỉ thêm giao điểm khi cạnh cắt hẳn qua mặt phẳng (đỉnh nằm đúng mặt phẳng đã có ở trên).
      if ((za < zMax && zb > zMax) || (za > zMax && zb < zMax))
        poly.push(lerp(a, b, (zMax - za) / (zb - za)));
    }
    for (let i = 1; i + 1 < poly.length; i++)
      for (const v of [poly[0], poly[i], poly[i + 1]])
        for (let j = 0; j < v.length; j++) out[j].push(...v[j]);
  }
  const ni = names.indexOf("normal");
  if (ni >= 0)
    for (let i = 0; i < out[ni].length; i += 3) {
      const l = Math.hypot(out[ni][i], out[ni][i + 1], out[ni][i + 2]) || 1;
      out[ni][i] /= l;
      out[ni][i + 1] /= l;
      out[ni][i + 2] /= l;
    }
  const res = new BufferGeometry();
  names.forEach((name, j) => {
    res.setAttribute(name, new BufferAttribute(new Float32Array(out[j]), attrs[j].itemSize));
  });
  return res;
}
