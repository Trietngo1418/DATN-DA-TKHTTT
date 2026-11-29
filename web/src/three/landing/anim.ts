// Tham số hoạt cảnh theo tiến độ (thuần, tính mỗi khung). Đợt E chỉ có phần khung chung: cú chuyển 0 → 1
// (sàn studio dâng thành mặt đất, điện thoại lún khỏi khung, bản đồ trên màn mờ đi, khối nhà mọc lên), độ
// cao máy cho mặt nổi, nền ruộng. Hoạt cảnh riêng của từng nhịp (QR, khóa bánh, số cước, khung chụp) ở đợt F–G.
import { clamp, ramp, smooth } from "./beats";

/** Tiến độ của cú chuyển 0 → 1 (đoạn chuyển giữa hold 0 và hold 1). */
export const k01 = (u: number) => ramp(u, 0.06, 0.13);

export type Anim = {
  /** 0 → 1: sàn studio dâng từ dưới đáy điện thoại lên ngang mặt đất. */
  floorRise: number;
  /** 0 → 1: điện thoại lún xuống khỏi khung. */
  phoneSink: number;
  /** Độ hiện của bản đồ và giao diện trên màn điện thoại khổng lồ. */
  screenOp: number;
  chromeOp: number;
  /** 0 → 1: khối nhà Cơ sở N mọc lên (dạng phẳng → dạng khối). */
  rise: number;
  /** Mặt nổi thành phố hiện dần, nền ruộng tắt dần, theo độ cao máy (m). */
  reliefOn: number;
  /** Mức gần của mặt nổi (máy dưới khoảng 1,6 km). */
  reliefNear: boolean;
};

export function animAt(u: number, alt: number, out?: Anim): Anim {
  const k = k01(u);
  const o = out ?? ({} as Anim);
  o.floorRise = smooth(ramp(k, 0.22, 0.6));
  o.phoneSink = smooth(ramp(k, 0.24, 0.62));
  o.chromeOp = 1 - smooth(ramp(k, 0.1, 0.32));
  o.screenOp = 1 - smooth(ramp(k, 0.42, 0.66));
  o.rise = smooth(ramp(k, 0.44, 0.88));
  // Mặt nổi chỉ hiện ở phần sau của phim (sau nhịp 4) khi máy lên cao: tránh lộ ở nhịp 0 khi máy cũng cao.
  o.reliefOn = u > 0.74 ? smooth(clamp((alt - 120) / 280)) : 0;
  o.reliefNear = alt < 1600;
  return o;
}
