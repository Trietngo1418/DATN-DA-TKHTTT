// Trạng thái của trang mở đầu (AD-28): store Zustand cho thứ ít đổi (nhịp đang hiện, khổ dọc, giảm chuyển
// động, đã sẵn sàng) để React vẽ lại thanh trên, bộ đếm; còn tiến độ máy và tham số hoạt cảnh tính mỗi khung
// trong useFrame, ghi vào biến `live` ngoài React (không gọi setState theo từng khung).
import type { PerspectiveCamera } from "three";
import { create } from "zustand";

export type LandingState = {
  beat: number;
  portrait: boolean;
  reduced: boolean;
  ready: boolean;
  /** Mọi GLB của trang đã tải xong (bắt đầu biên dịch shader, vẽ thử). */
  assetsReady: boolean;
  /** Không có WebGL hoặc tải mô hình hỏng: trang lùi về bản tĩnh. */
  failed: boolean;
};

export const useLanding = create<LandingState>(() => ({
  beat: 0,
  portrait: false,
  reduced: false,
  ready: false,
  assetsReady: false,
  failed: false,
}));

type Listener = (dt: number) => void;

/** Biến đổi mỗi khung, đọc ghi trực tiếp (không qua React). */
export const live = {
  /** Tiến độ của hình (đã làm mượt, có trần). */
  u: 0,
  /** Tiến độ cuộn chính xác (điều hướng, trợ năng). */
  uScroll: 0,
  /** Đang bay tới một tiến độ (nút "Xem bản đồ xe"): điểm đầu, điểm đích, thời điểm bắt đầu, thời lượng (s). */
  flight: null as null | { from: number; to: number; t: number; dur: number },
  /** Khoảng lùi và chiều cao khung tại điểm nhìn của khung hiện tại (cho sương, bóng đổ, cỡ chấm). */
  dist: 10,
  frameH: 10,
  /** Độ cao mắt máy (m). */
  alt: 1,
  /** Vị trí (x, z) hai xe trên tuyến giữa các Cơ sở (lớp chữ đặt thẻ thời gian cạnh xe). */
  riders: { ebike: null as [number, number] | null, bike: null as [number, number] | null },
  /** Thẻ pin nhịp 1 (vị trí đầu thẻ trong cảnh, % pin, xe pin yếu): lớp chữ chiếu lên màn. */
  battery: [] as { x: number; y: number; z: number; pct: number; low: boolean }[],
  /** Máy quay của cảnh (lớp chữ chiếu nhãn Cơ sở lên màn). */
  camera: null as PerspectiveCamera | null,
  /** Kích thước khung vẽ (px CSS). */
  w: 1440,
  h: 900,
  listeners: [] as Listener[],
};

/** Đăng ký hàm chạy mỗi khung sau khi máy đã đặt (lớp chữ HTML đè dùng để đổi độ mờ, vị trí). */
export function onFrame(fn: Listener): () => void {
  live.listeners.push(fn);
  return () => {
    const i = live.listeners.indexOf(fn);
    if (i >= 0) live.listeners.splice(i, 1);
  };
}
