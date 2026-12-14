// Phần thuần của điểm nhấn 3D trong app người thuê (story 13.7): GLB và ảnh tĩnh theo Loại xe, và
// khoảng cách máy quay để xe xoay trọn trong khung. Tách riêng để kiểm thử không cần WebGL.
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

/** Góc xoay ban đầu quanh trục đứng (rad): xe nghiêng ba phần tư về phía người xem. */
export const START_ANGLE = -0.6;
/** Tốc độ xoay chậm (rad/giây): khoảng 20 giây một vòng. */
export const SPIN_SPEED = 0.32;
/** Chốt khóa bánh nhấc 3 cm khi mở (cùng quy ước với trang mở đầu và trang thử mô hình). */
export const PIN_LIFT = 0.03;
/** Góc ngẩng của máy quay so với mặt sàn (độ). */
export const CAMERA_PITCH_DEG = 14;

/**
 * Khoảng cách máy quay tới tâm xe để xe cao `height` (đã chuẩn hóa) và bán kính quay `radius` (nửa
 * chiều dài lớn nhất khi xoay) nằm trọn trong khung, chừa lề trên dưới và hai bên.
 */
export function fitDistance(
  height: number,
  radius: number,
  vfovDeg: number,
  aspect: number,
  margin = { v: 1.15, h: 1.1 },
): number {
  const half = (vfovDeg * Math.PI) / 360;
  const tanV = Math.tan(half);
  const tanH = tanV * aspect;
  // Bánh gần máy quay trông to và thấp hơn: tính chiều cao ở độ sâu nửa bán kính phía trước tâm.
  const byHeight = (height * margin.v) / (2 * tanV) + radius / 2;
  const byWidth = (radius * margin.h) / tanH + radius;
  return Math.max(byHeight, byWidth);
}

/** Người dùng bật giảm chuyển động thì xe đứng yên, khóa đổi trạng thái tức thì. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
