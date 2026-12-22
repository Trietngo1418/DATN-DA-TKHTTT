// Góc máy của bản đồ 3D toàn vùng và quãng bay giữa các góc.
import type { CampusKey } from "@/map/campuses";

export type CityView = {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
};

export const CAMPUS_VIEWS: Record<CampusKey, CityView> = {
  // Cơ sở N nhìn từ phía đông bắc: góc duy nhất thấy cả bốn bãi mà không nhà nào che.
  N: { center: [106.64035, 10.70505], zoom: 17, pitch: 50, bearing: 203 },
  B: { center: [106.66795, 10.7609], zoom: 17.3, pitch: 60, bearing: 24 },
  A: { center: [106.69489, 10.78295], zoom: 17.3, pitch: 60, bearing: -32 },
};

/** Cả ba Cơ sở, nhìn từ phía nam lên trung tâm thành phố. */
export const OVERVIEW: CityView = {
  center: [106.6672, 10.7395],
  zoom: 12.6,
  pitch: 50,
  bearing: 12,
};

/** Điểm xuất phát của cú bay mở màn: ở rất cao, nhìn gần thẳng xuống. */
export const ABOVE: CityView = { center: [106.6672, 10.7435], zoom: 11.6, pitch: 12, bearing: 0 };

/** Dưới mức phóng này thì ghim Cơ sở thay cho ghim bãi và chấm Xe. */
export const PIN_ZOOM = 14.6;

const deg = Math.PI / 180;

/** Khoảng cách hai điểm (m), đủ đúng ở phạm vi thành phố. */
function distanceM(a: readonly [number, number], b: readonly [number, number]): number {
  return Math.hypot(
    (a[0] - b[0]) * 111_320 * Math.cos(((a[1] + b[1]) / 2) * deg),
    (a[1] - b[1]) * 110_570,
  );
}

/** Thời gian bay (ms): gần thì ngắn, sang Cơ sở khác thì đủ lâu để thấy đường đi, không quá 5 giây. */
export function flightMs(
  from: { center: readonly [number, number]; zoom: number },
  to: { center: readonly [number, number]; zoom: number },
): number {
  const km = distanceM(from.center, to.center) / 1000;
  const ms = 900 + Math.sqrt(km) * 1050 + Math.abs(from.zoom - to.zoom) * 260;
  return Math.round(Math.min(5000, ms));
}
