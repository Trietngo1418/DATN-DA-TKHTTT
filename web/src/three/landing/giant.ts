// Số đo của điện thoại khổng lồ (nhịp 0) và sàn studio, tách riêng để Phone.tsx và Studio.tsx cùng dùng mà
// không nhập vòng của nhau.
import { PX } from "../../../../tools/models/src/campus/plan";
import { PHONE, SCREEN_H, SCREEN_W } from "../../../../tools/models/src/phone/size";
import type { Anim } from "./anim";
import { GIANT_SCREEN } from "./screens";

/** Số đo của phone.glb, cùng nguồn với script sinh mô hình. */
export const PHONE_SIZE = { ...PHONE, screenW: SCREEN_W, screenH: SCREEN_H };
/** Hệ số phóng của điện thoại khổng lồ: màn rộng 69,1 mm phủ 320 điểm ảnh mặt bằng (khoảng 188 m). */
export const GIANT_SCALE = (GIANT_SCREEN.planWidth * PX) / PHONE_SIZE.screenW;
/** Độ dày thân máy khổng lồ (m). */
export const GIANT_THICK = PHONE_SIZE.d * GIANT_SCALE;
/** Mặt màn hình khổng lồ nằm cao hơn mặt đất campus một chút (che campus đang nằm phẳng bên dưới). */
export const GIANT_SCREEN_Y = 0.35;

/** Độ cao sàn studio lúc đầu (dưới đáy điện thoại khổng lồ) và lúc cuối (ngay dưới mặt đất campus). */
export const FLOOR_START = -(GIANT_THICK + 0.5);
export const FLOOR_END = -0.25;
export function floorY(a: Anim): number {
  return FLOOR_START + (FLOOR_END - FLOOR_START) * a.floorRise;
}
