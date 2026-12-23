// Điều khiển dùng chung giữa màn lái (DOM) và cảnh 3D: ref đọc mỗi khung hình, không qua state của React.
import type { Quaternion } from "three";
import type { Spot } from "./path";
import { type DriveState, IDLE, type Input } from "./physics";
import type { Slot } from "./slot";

export type Stage = "drive" | "photo";

/** Điều khiển chung giữa màn và cảnh: phím đang giữ, yêu cầu dựng xe, chặng, đi bộ, chụp. */
export type Controls = {
  input: Input;
  stand: boolean;
  running: boolean;
  stage: Stage;
  /** Cần đi bộ: tới (−1…1) và sang phải (−1…1). */
  walk: { forward: number; side: number };
  /** Kéo để nhìn quanh, cộng dồn từ khung trước (rad). */
  drag: { yaw: number; pitch: number };
  /** Hướng máy ảnh theo cảm biến xoay; null là máy không có hay chưa cho phép. */
  device: Quaternion | null;
  /** Bước chân đếm được, chưa đi hết; `stepAt` là lúc có bước gần nhất (performance.now). */
  steps: number;
  stepAt: number;
  /** Vị trí thật của máy (m) do `track.ts` đo; có thì `device` cũng do nó ghi, thôi đếm bước. */
  place: { x: number; y: number; z: number } | null;
  /** Phiên WebXR vừa mở, chờ cảnh nhận. */
  session: XRSession | null;
  /** Số lần đã vẫy tay từ đầu chuyến. */
  waves: number;
  /** Yêu cầu chụp: cảnh vẽ xong khung kế thì gọi với ảnh. */
  shoot: ((file: File | null) => void) | null;
};

export const newControls = (): Controls => ({
  input: { ...IDLE },
  stand: false,
  running: false,
  stage: "drive",
  walk: { forward: 0, side: 0 },
  drag: { yaw: 0, pitch: 0 },
  device: null,
  steps: 0,
  stepAt: Number.NEGATIVE_INFINITY,
  place: null,
  session: null,
  waves: 0,
  shoot: null,
});

/** Trạng thái đọc ra cho HUD và đường gửi (ghi mỗi khung hình). */
export type Live = {
  /** Đã xuống xe: người đứng ở đâu, nhìn hướng nào (`yaw` của cảnh). */
  walker?: { x: number; z: number; yaw: number } | null;
  /** Cao độ mặt đường dưới xe (m). */
  y?: number;
  state: DriveState;
  fps: number;
  /** Những ô đang có xe khác: không chỉ vào, không tính là đỗ đúng. */
  busy: ReadonlySet<Slot>;
  /** Đường xe đi được tới bãi đang chỉ, cảnh 3D tự tìm; null là chưa có. */
  path: readonly Spot[] | null;
};
