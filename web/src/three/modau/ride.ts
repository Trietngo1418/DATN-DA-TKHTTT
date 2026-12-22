// Diễn biến của N-05 theo tiến độ cuộn u: ráp xe, mở khóa, chạy hết tuyến, khóa xe; và máy
// quay bám xe suốt đoạn chạy. Mọi thứ đều là hàm của u nên cuộn ngược thì phim chạy ngược. Hàm thuần, có test.
import { ktxToScene } from "../../../../tools/models/src/ktx/place";
import type { Frame, V3 } from "./rig";
import { groundY, headingAt, nearestS, pointAt, ROUTE_LEN } from "./route";
import { LOCK_AT, lerp, RIDE_FROM, ramp, STOPS, smooth, stopIndex, UNLOCKED_AT } from "./story";

/** Nội suy đơn điệu qua các mốc (ts tăng dần): không vọt quá mốc, vận tốc liên tục, đứng yên ở hai đầu. */
export function hermite(ts: readonly number[], vs: readonly number[], t: number): number {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  let i = 0;
  while (t > ts[i + 1]) i++;
  const d = (k: number) => (vs[k + 1] - vs[k]) / (ts[k + 1] - ts[k]);
  const slope = (k: number) => {
    if (k === 0 || k === n - 1) return 0;
    const a = d(k - 1);
    const b = d(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = ts[i + 1] - ts[i];
  const x = (t - ts[i]) / h;
  const x2 = x * x;
  const x3 = x2 * x;
  return (
    (2 * x3 - 3 * x2 + 1) * vs[i] +
    (x3 - 2 * x2 + x) * h * slope(i) +
    (-2 * x3 + 3 * x2) * vs[i + 1] +
    (x3 - x2) * h * slope(i + 1)
  );
}

const S3 = STOPS[stopIndex("3")];
const S4 = STOPS[stopIndex("4")];

/** Quãng của xe ở hai đầu cầu và ở ngã tư dưới quảng trường. */
export const S_BRIDGE_IN = nearestS(1.2, 178);
export const S_BRIDGE_OUT = nearestS(1.2, 136);
export const S_CROSS = nearestS(-34, 58);
export const RIDE_TOTAL = ROUTE_LEN;

/** Quãng N-05 đã đi (m) ở tiến độ u: lăn bánh ngay sau khi mở khóa, tới ô trả xe đúng đầu đoạn dừng 4. */
const RIDE_U = [
  RIDE_FROM,
  S3.a,
  lerp(S3.a, S3.b, 0.42),
  S3.b,
  lerp(S3.b, S4.a, 0.55),
  S4.a - 0.004,
];
const RIDE_S = [0, S_BRIDGE_IN - 34, S_BRIDGE_OUT - 6, S_CROSS + 6, ROUTE_LEN - 24, ROUTE_LEN];
export const n05RideS = (u: number): number => hermite(RIDE_U, RIDE_S, u);

/** Độ rời của các chi tiết xe: 1 lúc mở trang, 0 khi ráp xong (xe chạm đất). */
export const explodeAt = (u: number): number => 1 - smooth(ramp(u, 0.003, ASSEMBLED));
/** Xe ráp xong, bánh chạm đất. */
export const ASSEMBLED = 0.0265;
/** 1 khi N-05 còn đứng trước hàng (lúc tháo rời), 0 khi đã lùi vào ô đỗ của nó. */
export const settleAt = (u: number): number => 1 - smooth(ramp(u, 0.0203, 0.0437));

/** 0 đang khóa (đèn đỏ), 1 đã mở (đèn xanh). */
export const unlockAt = (u: number): number =>
  ramp(u, UNLOCKED_AT - 0.002, UNLOCKED_AT + 0.002) *
  (1 - ramp(u, LOCK_AT - 0.002, LOCK_AT + 0.002));
/** Chân chống gạt lên trước khi lăn bánh, hạ xuống khi đỗ. */
export const standUpAt = (u: number): number =>
  smooth(ramp(u, UNLOCKED_AT, RIDE_FROM)) * (1 - smooth(ramp(u, S4.a, S4.a + 0.01)));

/* ---------- máy quay bám xe ---------- */

/** Chỗ máy trong hệ của xe: sau, phải, cao (m); chỗ xe trên khung hình (−1…1, 0 là giữa, y dương là lên); góc nhìn.
 * Máy tự xoay để xe nằm đúng chỗ đó, nên xe không bao giờ chui dưới khối chữ bên trái hay điện thoại bên phải. */
type Mount = readonly [
  s: number,
  back: number,
  right: number,
  up: number,
  nx: number,
  ny: number,
  fov: number,
];
const MID = (S_BRIDGE_IN + S_BRIDGE_OUT) / 2;
const MOUNTS: readonly Mount[] = [
  // Lối chính từ bãi ra đường bao: máy theo ngay sau xe, thấp, hai hàng cây non hai bên (rời ô: `EXIT_VIEW`).
  [6, 4.4, -0.5, 1.35, 0.06, -0.34, 44],
  [26, 3.6, 0.7, 0.95, 0.08, -0.36, 48],
  // Lên đường nhựa: nâng cao dần để thấy lòng rạch lún xuống và cầu dâng lên phía trước.
  [S_BRIDGE_IN - 36, 4.0, -1.4, 2.1, 0.08, -0.46, 48],
  [S_BRIDGE_IN - 10, 3.8, -2.6, 1.5, 0.1, -0.42, 48],
  // Giữa cầu: máy ra ngoài lan can, ngang hông xe, trên mặt nước.
  [MID, 1.2, -7.4, 1.9, 0.06, -0.3, 34],
  [S_BRIDGE_OUT + 2, 4.0, -2.8, 1.5, 0.1, -0.42, 48],
  // Tòa N1 mọc lên trước mặt: máy hạ sát đường, ngẩng nhìn.
  [S_BRIDGE_OUT + 28, 3.7, -0.9, 0.62, 0.06, -0.66, 60],
  [S_CROSS - 8, 3.9, 1.7, 1.2, 0.04, -0.5, 54],
  // Qua ngã tư: vòng ra bên trái xe, sảnh N1 ở hậu cảnh.
  [S_CROSS + 22, 2.2, -3.6, 1.3, 0.06, -0.34, 42],
  [S_CROSS + 58, 4.0, -1.6, 2.0, 0.06, -0.45, 48],
  [ROUTE_LEN - 12, 5.4, 0.5, 2.6, 0.05, -0.2, 42],
  [ROUTE_LEN, 8.6, 0.8, 3.1, 0.02, 0, 38],
];
const MS = MOUNTS.map((m) => m[0]);
const COL = [1, 2, 3, 4, 5, 6].map((i) => MOUNTS.map((m) => m[i]));

/** Khung máy đặt ở `pos` sao cho vật ở `at` rơi vào chỗ (nx, ny) trên khung (−1…1, tâm là 0, y dương là lên). */
export function aim(
  pos: V3,
  at: V3,
  nx: number,
  ny: number,
  fov: number,
  portrait: boolean,
): Frame {
  const v = Math.tan((fov * Math.PI) / 360);
  const h = v * (portrait ? 0.46 : 16 / 9);
  const flat = Math.hypot(at[0] - pos[0], at[2] - pos[2]);
  const yaw = Math.atan2(at[2] - pos[2], at[0] - pos[0]) - Math.atan(nx * h);
  const pitch = Math.atan2(at[1] - pos[1], flat) - Math.atan(ny * v);
  const d = Math.max(3, flat * 1.2);
  return {
    pos,
    target: [
      pos[0] + Math.cos(yaw) * Math.cos(pitch) * d,
      pos[1] + Math.sin(pitch) * d,
      pos[2] + Math.sin(yaw) * Math.cos(pitch) * d,
    ],
    fov,
  };
}

/** Rời ô: máy đứng yên giữa mặt lát, ngang tầm tay lái, nhìn dọc lối chính; N-05 chạy ra từ bên phải rồi rẽ đi trước
 * máy. Bám sau xe ngay từ ô thì máy chui vào tường nhà và quét ngang hàng xe đỗ. */
const EXIT_VIEW: V3 = ktxToScene(51.5, 1.25, 29.6);
const EXIT_S: readonly [number, number] = [4, 12];

/** Khung máy bám xe ở quãng s (khung hiện tại): hết quãng rời ô thì đuổi theo sau xe. */
export function rideFrame(s: number, portrait: boolean): Frame {
  const chase = chaseFrame(s, portrait);
  const w = smooth(ramp(s, EXIT_S[0], EXIT_S[1]));
  if (w >= 1) return chase;
  const [x, z] = pointAt(s);
  const at: V3 = [x, groundY(x, z) + 0.6, z];
  const k = (a: number, b: number) => lerp(a, b, w);
  const pos: V3 = [
    k(EXIT_VIEW[0], chase.pos[0]),
    k(EXIT_VIEW[1], chase.pos[1]),
    k(EXIT_VIEW[2], chase.pos[2]),
  ];
  return aim(pos, at, portrait ? 0 : 0.06, portrait ? -0.12 : -0.32, chase.fov, portrait);
}

/** Máy bám sau xe. Hướng lấy theo dây cung dài để máy vòng êm ở chỗ rẽ. */
function chaseFrame(s: number, portrait: boolean): Frame {
  const [x, z] = pointAt(s);
  const [hx, hz] = headingAt(s - 1.5, 13);
  const [back, right, up, nx, ny, wide] = COL.map((c) => hermite(MS, c, s));
  const g = groundY(x, z);
  const b = portrait ? back * 1.3 : back;
  const px = x - hx * b - hz * right;
  const pz = z - hz * b + hx * right;
  const py = Math.max(g, groundY(px, pz)) + up;
  const fov = portrait ? Math.min(72, wide * 1.35) : wide;
  return aim(
    [px, py, pz],
    [x, g + 0.6, z],
    portrait ? 0 : nx,
    portrait ? ny * 0.35 : ny,
    fov,
    portrait,
  );
}
