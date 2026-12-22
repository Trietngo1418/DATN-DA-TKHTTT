// Phần tính của máy quay và ánh sáng cho bản đồ 3D toàn vùng. Hàm thuần, có test.
import { type Matrix4, Vector2, Vector3, Vector4 } from "three";

/** Hướng tới mặt trời (đơn vị): nắng sáng từ đông nam, cao chừng 50°, gần với bóng trong ảnh vệ tinh. */
export const SUN: readonly [number, number, number] = (() => {
  const az = (125 * Math.PI) / 180;
  const el = (50 * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)] as const;
})();

/** Bóng trượt bao nhiêu mét trên mặt đất cho mỗi mét chiều cao. */
export function shadowSlide(): Vector2 {
  return new Vector2(-SUN[0] / SUN[1], -SUN[2] / SUN[1]);
}

/**
 * Vị trí mắt và một điểm nằm giữa hướng nhìn, tách từ ma trận chiếu × nhìn. Mắt là điểm duy nhất bị
 * chiếu về w = 0, tức ảnh ngược của (0, 0, 1, 0).
 */
export function eyeOf(pv: Matrix4): { eye: Vector3; target: Vector3 } {
  const inv = pv.clone().invert();
  const e = new Vector4(0, 0, 1, 0).applyMatrix4(inv);
  const t = new Vector4(0, 0, 0.5, 1).applyMatrix4(inv);
  return {
    eye: new Vector3(e.x / e.w, e.y / e.w, e.z / e.w),
    target: new Vector3(t.x / t.w, t.y / t.w, t.z / t.w),
  };
}

const LEVELS: readonly [number, number][] = [
  [18, 900],
  [17, 2200],
  [16, 5000],
];

/** Mức ảnh vệ tinh cho mái nhà ở cách mắt `d` mét; chỉ hạ mức khi đã đi xa hẳn, để không tải đi tải lại. */
export function photoLevel(d: number, current: number): number {
  const at = (k: number) => LEVELS.find(([, far]) => d < far * k)?.[0] ?? 15;
  const want = at(1);
  return current > want ? Math.min(current, at(1.6)) : want;
}
