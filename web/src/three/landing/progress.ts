// Tiến độ cuộn → tiến độ của hình (story 14.4). Trang dùng thanh cuộn thật của trình duyệt (không chặn wheel,
// touch); tiến độ chính xác là vị trí cuộn trên rãnh 1500vh. Hình bám theo với hệ số 1 − e^(−5,5·dt), trần
// 0,75 tiến độ mỗi giây; đoạn chuyến đi của nhịp 3 có trần riêng để chuyến kéo ít nhất khoảng 8 giây dù cuộn
// mạnh. Bật giảm chuyển động thì hình nhảy thẳng tới giữa đoạn đứng yên gần nhất. Hàm thuần, có test.
import { clamp, holdCentre, nearestHold, smoother, TRIP_A, TRIP_B } from "./beats";

export const SMOOTH_RATE = 5.5;
export const MAX_RATE = 0.75;
/** Trần trong đoạn chuyến đi: cả đoạn TRIP_A..TRIP_B mất ít nhất 8 giây. */
export const TRIP_RATE = (TRIP_B - TRIP_A) / 8;
/** Vùng áp trần chuyến đi (rộng hơn đoạn chuyến một chút để xe không giật ở hai đầu). */
export const TRIP_ZONE: [number, number] = [TRIP_A - 0.005, TRIP_B + 0.005];

/** Tiến độ cuộn chính xác từ vị trí cuộn. */
export function scrollProgress(scrollY: number, scrollHeight: number, viewportH: number): number {
  const max = scrollHeight - viewportH;
  return max > 0 ? clamp(scrollY / max) : 0;
}

/**
 * Một bước làm mượt: từ u hiện tại tới đích `goal` sau dt giây. Trần chuyến đi chỉ áp khi hình đang ở trong
 * vùng chuyến; ngoài vùng thì đi trần thường nhưng dừng ở mép vùng, để quãng ngoài nhịp 3 không bị kéo chậm.
 */
export function stepProgress(u: number, goal: number, dt: number, reduced: boolean): number {
  if (reduced) return holdCentre(nearestHold(goal));
  const d = goal - u;
  if (Math.abs(d) < 2e-5) return goal;
  const inTrip = u >= TRIP_ZONE[0] && u <= TRIP_ZONE[1];
  const lim = (inTrip ? TRIP_RATE : MAX_RATE) * dt;
  const next = u + clamp(d * (1 - Math.exp(-SMOOTH_RATE * dt)), -lim, lim);
  if (!inTrip && u < TRIP_ZONE[0] && next > TRIP_ZONE[0]) return TRIP_ZONE[0];
  if (!inTrip && u > TRIP_ZONE[1] && next < TRIP_ZONE[1]) return TRIP_ZONE[1];
  return next;
}

/** Thời lượng (s) của cú bay liền tới nhịp 6 từ tiến độ `from`: 2,5–3,5 s theo quãng còn lại. */
export function flightDuration(from: number, to: number): number {
  return 2.5 + Math.abs(to - from);
}

/** Tiến độ của cú bay sau `elapsed` giây (êm hai đầu, không áp trần chuyến đi: bay liền, không cắt). */
export function flightAt(from: number, to: number, elapsed: number, dur: number): number {
  const k = smoother(clamp(elapsed / dur));
  return from + (to - from) * k;
}
