// Ngắm mã QR trong cảnh: xe nào đang ở giữa khung, và ống kính thu lại bao nhiêu để đọc được mã. Hàm thuần, có test.

export type Target = { code: string; x: number; y: number; z: number };
export type Eye = {
  x: number;
  y: number;
  z: number;
  /** Hướng nhìn, đã chuẩn hóa. */
  dx: number;
  dy: number;
  dz: number;
};

/** Thẻ nằm trong góc này (rad) quanh giữa khung và gần hơn mức này (m) thì coi là đang ngắm nó. */
const CONE = 0.24;
const FAR = 3.4;
/** Thẻ chiếm chừng này chiều cao màn thì đọc chắc tay; ống kính hẹp nhất (độ). */
const FILL = 0.42;
const MIN_FOV = 17;

export function aimedAt(eye: Eye, all: readonly Target[]): { target: Target; far: number } | null {
  let best: { target: Target; far: number } | null = null;
  let least = CONE;
  for (const t of all) {
    const x = t.x - eye.x;
    const y = t.y - eye.y;
    const z = t.z - eye.z;
    const far = Math.hypot(x, y, z);
    if (far > FAR || far < 0.05) continue;
    const off = Math.acos(Math.min(1, Math.max(-1, (x * eye.dx + y * eye.dy + z * eye.dz) / far)));
    if (off < least) {
      least = off;
      best = { target: t, far };
    }
  }
  return best;
}

/** Góc nhìn dọc (độ) để thẻ cao `h` (m) ở cách `far` (m) chiếm vừa khung. */
export function zoomFor(far: number, h: number, base: number): number {
  const fov = (2 * Math.atan(h / FILL / 2 / far) * 180) / Math.PI;
  return Math.min(base, Math.max(MIN_FOV, fov));
}
