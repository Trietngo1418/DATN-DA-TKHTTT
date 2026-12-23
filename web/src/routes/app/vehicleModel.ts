// Phần thuần của điểm nhấn 3D trong app người thuê (story 13.7): GLB và ảnh tĩnh theo Loại xe, và
// khung máy quay theo bóng thật của từng xe để xe xoay trọn và lấp khung. Tách riêng để kiểm thử không cần WebGL.
import type { VehicleType } from "@/components/VehicleDot";

/** Một GLB mỗi Loại xe, dùng chung với trang mở đầu (AD-28): xe điện bản đầy đủ, hai loại kia bản vừa. */
export const VEHICLE_MODEL: Record<VehicleType, string> = {
  e_scooter: "/models/scooter-n05.glb",
  e_bike: "/models/ebike-mid.glb",
  bike: "/models/bike-mid.glb",
};

/** Ảnh tĩnh chụp từ chính khung 3D (góc ba phần tư, khóa đóng): máy không có WebGL và lúc chờ tải. */
export const VEHICLE_STILL: Record<VehicleType, string> = {
  e_scooter: "/images/xe/e_scooter.webp",
  e_bike: "/images/xe/e_bike.webp",
  bike: "/images/xe/bike.webp",
};

/** Ảnh cắt sát xe, nền trong: danh sách chọn xe. */
export const VEHICLE_PICTURE: Record<VehicleType, string> = {
  e_scooter: "/images/xe/e_scooter-gon.webp",
  e_bike: "/images/xe/e_bike-gon.webp",
  bike: "/images/xe/bike-gon.webp",
};

/** Góc xoay ban đầu quanh trục đứng (rad): xe nghiêng ba phần tư về phía người xem. */
export const START_ANGLE = -0.6;
/** Tốc độ xoay chậm (rad/giây): khoảng 20 giây một vòng. */
export const SPIN_SPEED = 0.32;
/** Chốt khóa bánh nhấc 3 cm khi mở (cùng quy ước với trang mở đầu và trang thử mô hình). */
export const PIN_LIFT = 0.03;
/** Góc ngẩng của máy quay so với mặt sàn (độ): thấp để bánh xe quay về phía người xem không tụt xuống đáy khung. */
export const CAMERA_PITCH_DEG = 10;

/** Phần khung bóng xe gộp qua mọi góc xoay được chiếm: cao 88% khung, rộng tối đa 90%. */
export const FRAME_FILL = { v: 0.88, h: 0.9 };
/** Lúc xoay, bóng xe không được ra quá phần này của nửa khung (chừa 1,5% mỗi mép). */
export const FRAME_EDGE = 0.97;

/** Số góc lấy mẫu trên một vòng xoay khi đặt khung (xe xoay trọn vòng nên khung phải đủ cho mọi góc). */
export const FRAME_ANGLES = 16;

export type Framing = {
  /** Khoảng cách từ máy quay tới điểm nhìn. */
  distance: number;
  /** Độ cao điểm nhìn trên trục đứng (xe đã chuẩn hóa cao 1, bánh chạm sàn ở 0). */
  targetY: number;
};

type Extents = { top: number; bottom: number; left: number; right: number; ok: boolean };

/**
 * Bóng của các điểm `points` (x, y, z liền nhau) trên màn máy quay, theo tọa độ chuẩn [-1, 1], gộp qua mọi
 * góc xoay `angles` quanh trục đứng. Máy quay ngẩng `pitch` (rad), cách điểm nhìn (0, targetY, 0) một
 * đoạn `distance`. `ok` là sai khi có điểm nằm sau máy quay (máy quay quá gần).
 */
export function silhouetteExtents(
  points: ArrayLike<number>,
  angles: readonly number[],
  view: { tanV: number; tanH: number; pitch: number; distance: number; targetY: number },
): Extents {
  const sp = Math.sin(view.pitch);
  const cp = Math.cos(view.pitch);
  const camY = view.targetY + view.distance * sp;
  const camZ = view.distance * cp;
  const e: Extents = { top: -1e9, bottom: 1e9, left: 1e9, right: -1e9, ok: true };
  for (const a of angles) {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (let i = 0; i + 2 < points.length; i += 3) {
      const x = points[i] * ca + points[i + 2] * sa;
      const vy = points[i + 1] - camY;
      const vz = -points[i] * sa + points[i + 2] * ca - camZ;
      // Trục nhìn (0, -sin, -cos), trục lên (0, cos, -sin), trục phải (1, 0, 0).
      const depth = -vy * sp - vz * cp;
      if (depth <= 0.05) {
        e.ok = false;
        return e;
      }
      const ny = (vy * cp - vz * sp) / (depth * view.tanV);
      const nx = x / (depth * view.tanH);
      if (ny > e.top) e.top = ny;
      if (ny < e.bottom) e.bottom = ny;
      if (nx < e.left) e.left = nx;
      if (nx > e.right) e.right = nx;
    }
  }
  return e;
}

/**
 * Khung máy quay theo bóng thật của từng xe thay cho hộp bao vuông vức: xe thanh mảnh như scooter
 * không bị đẩy ra xa vì phần trống của hộp bao. Tìm khoảng cách gần nhất để bóng gộp qua mọi góc xoay
 * cao `fill.v` và rộng không quá `fill.h` khung. Sau đó dời điểm nhìn cho bóng ở góc đầu tiên (`angles[0]`,
 * cũng là ảnh tĩnh) nằm giữa khung, miễn là lúc xoay bóng không ra quá `FRAME_EDGE`.
 */
export function frameSilhouette(
  points: ArrayLike<number>,
  opts: {
    vfovDeg: number;
    aspect: number;
    pitchDeg: number;
    angles: readonly number[];
    fill?: { v: number; h: number };
  },
): Framing {
  const fill = opts.fill ?? FRAME_FILL;
  const tanV = Math.tan((opts.vfovDeg * Math.PI) / 360);
  const tanH = tanV * opts.aspect;
  const pitch = (opts.pitchDeg * Math.PI) / 180;
  // Dời điểm nhìn lên một đoạn thì bóng tụt xuống gần như tỉ lệ: đổi độ lệch trên màn ra độ dời điểm nhìn.
  const lift = (ndc: number, distance: number) => (ndc * distance * tanV) / Math.cos(pitch);
  const extents = (angles: readonly number[], distance: number, targetY: number) =>
    silhouetteExtents(points, angles, { tanV, tanH, pitch, distance, targetY });
  const centered = (angles: readonly number[], distance: number) => {
    let targetY = 0.5;
    let e = extents(angles, distance, targetY);
    for (let k = 0; k < 3 && e.ok; k++) {
      targetY += lift((e.top + e.bottom) / 2, distance);
      e = extents(angles, distance, targetY);
    }
    return { targetY, e };
  };
  // Bóng nhỏ dần khi lùi máy quay: chia đôi đoạn [gần, xa] tới khi bóng vừa đúng phần khung.
  let near = 0.2;
  let far = 50;
  for (let k = 0; k < 32; k++) {
    const mid = (near + far) / 2;
    const { e } = centered(opts.angles, mid);
    const over = e.ok
      ? Math.max((e.top - e.bottom) / 2 / fill.v, (e.right - e.left) / 2 / fill.h)
      : Number.POSITIVE_INFINITY;
    if (over > 1) near = mid;
    else far = mid;
  }
  const { targetY, e: all } = centered(opts.angles, far);
  // Bánh quay về phía người xem trông thấp hơn, nên bóng gộp xệ xuống dưới so với bóng ở góc đầu.
  const first = extents(opts.angles.slice(0, 1), far, targetY);
  const want = (first.top + first.bottom) / 2;
  const shift = Math.min(Math.max(want, all.top - FRAME_EDGE), all.bottom + FRAME_EDGE);
  return { distance: far, targetY: targetY + lift(shift, far) };
}

/** Các góc xoay lấy mẫu trên một vòng, bắt đầu từ góc ban đầu. */
export function spinAngles(count = FRAME_ANGLES): number[] {
  return Array.from({ length: count }, (_, i) => START_ANGLE + (i * 2 * Math.PI) / count);
}

/** Người dùng bật giảm chuyển động thì xe đứng yên, khóa đổi trạng thái tức thì. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
