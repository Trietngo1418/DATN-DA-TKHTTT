// Đi bộ chụp ảnh trả xe trong cảnh 3D: hàm thuần, có test. Màn hình điện thoại là ô cửa nhìn vào cảnh.
// - Hướng nhìn: cảm biến xoay của máy (`deviceQuaternion`), hoặc kéo ngón tay, chuột.
// - Bước đi: Android có ARCore thì WebXR cho vị trí thật của máy (`xr.ts`); iPhone và máy còn lại tính vị trí
//   từ hình camera (`track.ts`, `carry`). Không cho dùng camera thì đoán từ cảm biến: đếm bước
//   (`StepDetector`), vừa bước vừa xoay máy theo xe là đang đi vòng quanh xe (`orbit`).
import { Euler, Quaternion, Vector3 } from "three";

const RAD = Math.PI / 180;
/** Tầm mắt người đứng chụp (m). */
export const EYE = 1.55;
const Z = new Vector3(0, 0, 1);
const euler = new Euler();
const tilt = new Quaternion();
/** Máy ảnh nhìn ra mặt sau điện thoại, không phải cạnh trên. */
const BACK = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2);

/** Hướng máy ảnh từ góc xoay của điện thoại (độ) và góc xoay màn hình. */
export function deviceQuaternion(
  out: Quaternion,
  alpha: number,
  beta: number,
  gamma: number,
  screenDeg: number,
): Quaternion {
  euler.set(beta * RAD, alpha * RAD, -gamma * RAD, "YXZ");
  return out
    .setFromEuler(euler)
    .multiply(BACK)
    .multiply(tilt.setFromAxisAngle(Z, -screenDeg * RAD));
}

const ahead = new Vector3();
/** Hướng nhìn trên mặt phẳng (rad, quanh trục đứng, 0 là nhìn về −Z). */
export function yawOf(q: Quaternion): number {
  ahead.set(0, 0, -1).applyQuaternion(q);
  // Nhìn gần thẳng xuống hay lên: lấy hướng theo cạnh trên của máy.
  if (Math.hypot(ahead.x, ahead.z) < 0.2) {
    const down = ahead.y < 0;
    ahead.set(0, down ? 1 : -1, 0).applyQuaternion(q);
  }
  return Math.atan2(-ahead.x, -ahead.z);
}

/** Góc nhìn (yaw) từ (x, z) về (tx, tz), cùng quy ước với `yawOf`. */
export function lookYaw(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

/** Đi một quãng theo hướng nhìn: `forward` tới, `side` sang phải (m). */
export function walkBy(
  p: { x: number; z: number },
  yaw: number,
  forward: number,
  side: number,
): { x: number; z: number } {
  return {
    x: p.x - Math.sin(yaw) * forward + Math.cos(yaw) * side,
    z: p.z - Math.cos(yaw) * forward - Math.sin(yaw) * side,
  };
}

/** Quãng máy vừa dời (m, theo hệ của bộ theo dõi) đổi sang cảnh, hai hệ lệch nhau góc `turn`. */
export function carry(dx: number, dz: number, turn: number): { x: number; z: number } {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { x: dx * c + dz * s, z: dz * c - dx * s };
}

/** Quay điểm `p` quanh `o` một góc (rad, cùng chiều với yaw): giữ xe giữa khung mà máy xoay bao nhiêu thì
 * người đã đi vòng quanh xe bấy nhiêu. */
export function orbit(
  p: { x: number; z: number },
  o: { x: number; z: number },
  angle: number,
): { x: number; z: number } {
  const d = carry(p.x - o.x, p.z - o.z, angle);
  return { x: o.x + d.x, z: o.z + d.z };
}

/** Góc về khoảng −π…π. */
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Bước chân: gia tốc vượt mức trung bình bao nhiêu (m/s²), hai bước cách nhau ít nhất bao lâu (ms). */
export const STEP_PEAK = 0.8;
export const STEP_GAP_MS = 330;
export const STEP_M = 0.55;

/** Đếm bước từ độ lớn gia tốc (kèm trọng lực): vượt ngưỡng rồi phải lắng xuống mới tính bước sau. */
export class StepDetector {
  private mean: number | null = null;
  private armed = true;
  private last = Number.NEGATIVE_INFINITY;

  push(magnitude: number, now: number): boolean {
    if (this.mean === null) this.mean = magnitude;
    this.mean += (magnitude - this.mean) * 0.05;
    const over = magnitude - this.mean;
    if (over < STEP_PEAK * 0.3) this.armed = true;
    if (!this.armed || over < STEP_PEAK || now - this.last < STEP_GAP_MS) return false;
    this.armed = false;
    this.last = now;
    return true;
  }
}
