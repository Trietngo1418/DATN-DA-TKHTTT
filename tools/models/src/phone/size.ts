// Số đo của điện thoại trang mở đầu (DESIGN `phone-device`), nguồn duy nhất cho script sinh `phone.glb` và cho
// web (`web/src/three/landing/Phone.tsx` tính hệ số phóng của điện thoại khổng lồ). Tệp không import gì.
export const PHONE = {
  w: 0.0745,
  h: 0.1555,
  d: 0.0082,
  bodyRadius: 0.0122,
  bezel: 0.0027,
  screenRadius: 0.0097,
} as const;
export const SCREEN_W = PHONE.w - 2 * PHONE.bezel;
export const SCREEN_H = PHONE.h - 2 * PHONE.bezel;
