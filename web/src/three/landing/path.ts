// Đường đi trên mặt bằng Cơ sở N cho trang mở đầu: tuyến N-05 (nhịp 2b–4) và các mốc của xe, tính trên ảnh
// mặt bằng (`tools/models/src/campus/plan.ts`, cùng nguồn với mô hình campus-n) rồi đổi sang tọa độ cảnh thật
// bằng `planToScene`. Góc cua bo cung tròn như bản thử v4 đã duyệt (đơn vị điểm ảnh, đổi tỉ lệ cùng mặt bằng).

import { geoToScene } from "@/three/geo";
import catalog from "../../../../tools/models/data/catalog-n.json";
import routes from "../../../../tools/models/data/routes-abn.json";
import {
  BAYS,
  N05_POLY,
  PLAN_YAW,
  PX,
  planToScene,
  type V2,
} from "../../../../tools/models/src/campus/plan";

export type XZ = [number, number];

/** Trục x và trục y của ảnh mặt bằng trong hệ cảnh (véc-tơ đơn vị, x đông, z nam). */
const TH = -PLAN_YAW;
export const PLAN_U: XZ = [Math.cos(TH), Math.sin(TH)];
export const PLAN_V: XZ = [-Math.sin(TH), Math.cos(TH)];
/** Hướng (độ, từ bắc theo chiều kim đồng hồ) của trục "lên" của ảnh mặt bằng trong cảnh: 141,5°. */
export const PLAN_BEARING = (TH * 180) / Math.PI;

/** Điểm ảnh mặt bằng → cảnh (m). */
export const sceneOf = (p: V2): XZ => planToScene(p) as XZ;

/**
 * Điểm ảnh mặt bằng cộng một độ lệch tính bằng MÉT theo hướng của ảnh (dx theo trục x ảnh, dy theo trục y ảnh).
 * Dùng cho khóa máy tầm người (hộp pin cách tâm xe 0,5 m), vì độ lệch tầm người không co theo tỉ lệ mặt bằng.
 */
export function planOffset(p: V2, dx: number, dy: number): XZ {
  const [x, z] = sceneOf(p);
  return [x + dx * PLAN_U[0] + dy * PLAN_V[0], z + dx * PLAN_U[1] + dy * PLAN_V[1]];
}

/** Hướng trong hệ ảnh (0 = lên ảnh) → hướng trong cảnh (0 = bắc). */
export const sceneBearing = (planBearing: number) => planBearing + PLAN_BEARING;

/** Hướng (độ) → véc-tơ đơn vị trong cảnh (x đông, z nam). */
export function fwd(b: number): XZ {
  const r = (b * Math.PI) / 180;
  return [Math.sin(r), -Math.cos(r)];
}
export const bearingOf = (dx: number, dz: number) => (Math.atan2(dx, -dz) * 180) / Math.PI;

export interface Path {
  len: number;
  at(s: number): XZ;
  /** Hướng (độ) của tiếp tuyến tại quãng s. */
  bearing(s: number, look?: number): number;
  /** Các điểm lấy mẫu đều (để vẽ dải tuyến). */
  points: XZ[];
}

export function makePath(dense: XZ[], step = 0.5): Path {
  const cum: number[] = [0];
  for (let i = 1; i < dense.length; i++)
    cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const len = cum[cum.length - 1];
  const n = Math.max(2, Math.ceil(len / step) + 1);
  const xs = new Float64Array(n);
  const zs = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.min(len, (i * len) / (n - 1));
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1;
    const k = (s - cum[j]) / seg;
    xs[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * k;
    zs[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * k;
  }
  const st = len / (n - 1);
  const at = (s: number): XZ => {
    const f = Math.max(0, Math.min(n - 1, s / st));
    const i = Math.min(n - 2, Math.floor(f));
    const k = f - i;
    return [xs[i] + (xs[i + 1] - xs[i]) * k, zs[i] + (zs[i + 1] - zs[i]) * k];
  };
  const bearing = (s: number, look = 0.4) => {
    const a = at(Math.max(0, Math.min(len - look * 2, s - look)));
    const b = at(Math.max(look * 2, Math.min(len, s + look)));
    return bearingOf(b[0] - a[0], b[1] - a[1]);
  };
  const points: XZ[] = [];
  for (let i = 0; i < n; i++) points.push([xs[i], zs[i]]);
  return { len, at, bearing, points };
}

/** Bo tròn các góc của đường gấp khúc bằng cung tròn (bán kính theo cùng đơn vị với điểm) rồi lấy mẫu đều. */
export function filletPoints(pts: XZ[], radii: number[] | number): XZ[] {
  const out: XZ[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const l0 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const l1 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const d0: XZ = [(p1[0] - p0[0]) / l0, (p1[1] - p0[1]) / l0];
    const d1: XZ = [(p2[0] - p1[0]) / l1, (p2[1] - p1[1]) / l1];
    const cr = d0[0] * d1[1] - d0[1] * d1[0];
    const th = Math.acos(Math.max(-1, Math.min(1, d0[0] * d1[0] + d0[1] * d1[1])));
    let r = typeof radii === "number" ? radii : (radii[i - 1] ?? 0);
    if (th < 0.02 || r <= 0) {
      out.push(p1);
      continue;
    }
    let t = r * Math.tan(th / 2);
    const tmax = 0.48 * Math.min(l0, l1);
    if (t > tmax) {
      t = tmax;
      r = t / Math.tan(th / 2);
    }
    const A: XZ = [p1[0] - d0[0] * t, p1[1] - d0[1] * t];
    const sgn = cr > 0 ? 1 : -1;
    const C: XZ = [A[0] - d0[1] * sgn * r, A[1] + d0[0] * sgn * r];
    const a0 = Math.atan2(A[1] - C[1], A[0] - C[0]);
    const segs = Math.max(4, Math.ceil((th * r) / 0.25));
    out.push(A);
    for (let k = 1; k <= segs; k++) {
      const a = a0 + sgn * th * (k / segs);
      out.push([C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/* ---------- ô trả xe ở Bãi tòa N1 ---------- */
/**
 * Ô đỗ của Bãi tòa N1 tính đúng như mô hình campus-n vẽ vạch (`stations()` trong tools/models): tâm bãi và trục
 * bãi lấy từ dữ liệu nạp sẵn, chiều dài bãi theo mặt bằng, `capacity` ô chia đều; vạch chia ô vuông góc với trục
 * bãi. Xe trả phải nằm giữa hai vạch, thân song song với vạch (ảnh trả xe cần thấy xe dựng ngay ngắn trong bãi).
 */
const N1_STATION = catalog.stations.find((st) => st.name === "Bãi tòa N1");
if (!N1_STATION?.row_axis) throw new Error("Thiếu Bãi tòa N1 trong catalog-n.json");
const N1_BAY = BAYS["Bãi tòa N1"];
const N1_C = geoToScene(N1_STATION.center[0], N1_STATION.center[1]);
const N1_ALONG: XZ = [N1_STATION.row_axis[0], N1_STATION.row_axis[1]];
/** Vuông góc trục bãi, hướng ra xa đường (phía có vạch đáy ô). */
const N1_ACROSS: XZ = [-N1_ALONG[1], N1_ALONG[0]];
const N1_LEN = (N1_BAY[1][0] - N1_BAY[0][0]) * PX;
/** Ô thứ 9 trong 16 ô (đếm từ 0), ngay phía đông tâm bãi: xe tới từ phía đông nên rẽ vào gọn. */
export const N1_SLOT = 8;
export const N1_SLOT_W = N1_LEN / N1_STATION.capacity;
const slotX = -N1_LEN / 2 + (N1_SLOT + 0.5) * N1_SLOT_W;
const at = (along: number, across: number): XZ => [
  N1_C.x + N1_ALONG[0] * along + N1_ACROSS[0] * across,
  N1_C.z + N1_ALONG[1] * along + N1_ACROSS[1] * across,
];
/** Tâm ô trả xe (lùi 0,15 m về vạch đáy cho cả thân xe nằm trong ô) và điểm rẽ vào ô trên mép đường. */
export const N1_SLOT_CENTER: XZ = at(slotX, 0.15);
const N1_SLOT_ENTRY: XZ = at(slotX, -3.2);

/* ---------- tuyến N-05 ---------- */
/** Bán kính bo từng góc của tuyến (m, đã theo tỉ lệ thật: góc đường nội bộ khoảng 4 m). */
const N05_RADII = [1.2, 2.4, 4.2, 4.2, 4.2, 3.4, 2.4];
/**
 * Tuyến N-05: Bãi giảng đường → đường bắc → vòng quảng trường → mép đường trước Bãi tòa N1 → rẽ 90° vào ô và
 * dừng giữa hai vạch (khoảng 0,3 km). Đoạn mặt bằng lấy tới góc đông bắc; đoạn vào ô tính theo ô thật.
 */
const N05_DENSE = filletPoints(
  [...N05_POLY.slice(0, -2).map(sceneOf), N1_SLOT_ENTRY, N1_SLOT_CENTER],
  N05_RADII,
);
export const N05_ROUTE = makePath(N05_DENSE, 0.25);
/** Điểm đỗ đầu (Bãi giảng đường) và điểm trả xe (Bãi tòa N1) của N-05, theo đầu và cuối tuyến. */
export const N05_HOME_PLAN: V2 = N05_POLY[0];
export const N05_HOME: XZ = sceneOf(N05_HOME_PLAN);
export const N05_PARK: XZ = N1_SLOT_CENTER;
/** Hướng thân xe lúc đỗ đầu (đỗ chéo trong bãi) và lúc trả xe (vuông góc trục bãi, song song vạch chia ô). */
export const N05_HOME_BEARING = sceneBearing(225);
export const N05_PARK_BEARING = bearingOf(N1_ACROSS[0], N1_ACROSS[1]);

/* ---------- tuyến giữa các Cơ sở (nhịp 5) ---------- */
/** Xe đạp điện: Bãi quảng trường → cổng → đường lớn → Cơ sở B (đường thật trên PMTiles). */
/**
 * Tuyến giữa các Cơ sở làm mượt để vẽ ở tầm thành phố (người làm đồ án chê dải gãy, 30/11): tuyến tìm trên lưới
 * đường có đoạn gập ngược và lắt léo vài mét (đường hai chiều, chỗ nối ô bản đồ). Rút gọn Douglas–Peucker theo
 * `tol` mét, bỏ đỉnh gập quá 120°, rồi cắt góc Chaikin hai lượt. Xe trên tuyến và dải tuyến dùng chung kết quả
 * này, nên đầu dải luôn ở đúng chỗ xe.
 */
export function smoothRoute(raw: XZ[], tol = 6): XZ[] {
  const rdp = (pts: XZ[]): XZ[] => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) || 1;
    let worst = 0;
    let at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - a[0]) * dz - (pts[i][1] - a[1]) * dx) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst <= tol) return [a, b];
    return [...rdp(pts.slice(0, at + 1)).slice(0, -1), ...rdp(pts.slice(at))];
  };
  let pts = rdp(raw);
  // Bỏ đỉnh gập ngược (góc quay > 120°) cho tới khi hết.
  for (let changed = true; changed && pts.length > 2; ) {
    changed = false;
    for (let i = 1; i < pts.length - 1; i++) {
      const [p, q, r] = [pts[i - 1], pts[i], pts[i + 1]];
      const ux = q[0] - p[0];
      const uz = q[1] - p[1];
      const vx = r[0] - q[0];
      const vz = r[1] - q[1];
      const cos = (ux * vx + uz * vz) / ((Math.hypot(ux, uz) || 1) * (Math.hypot(vx, vz) || 1));
      if (cos < -0.5) {
        pts = [...pts.slice(0, i), ...pts.slice(i + 1)];
        changed = true;
        break;
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    const next: XZ[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      next.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25]);
      next.push([p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }
  return pts;
}
export const EBIKE_ROUTE = smoothRoute(routes.ebike.scene as XZ[]);
export const BIKE_ROUTE = smoothRoute(routes.bike.scene as XZ[]);
export const EBIKE_PATH = makePath(EBIKE_ROUTE, 2);
/** Xe đạp: Cơ sở B → Cơ sở A. */
export const BIKE_PATH = makePath(BIKE_ROUTE, 2);
