// Thiếu, dư xe của từng Bãi ở các khung sáng của ca tới (tab Vận hành, Nguy cơ hỏng). Số xe cần của một
// khung do máy chủ tính (`vehicles_needed`: lượt thuê dự báo trừ xe được trả về trong khung). Xe ở bãi
// là xe dùng được lúc này; người gọi đưa `usable` thì dùng số đó cho khớp Bản đồ đội xe.
import type { components } from "@/api/schema";
import { vnDate, vnHourOf } from "./reportData";

type StationForecast = components["schemas"]["StationForecastOut"];

/** Buổi sáng của ca: các khung nằm trọn trong 6h–12h. */
export const MORNING_FROM = 6;
export const MORNING_TO = 12;

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Ngày của ca tới theo giờ Việt Nam: trước 6h là hôm nay, từ 6h là ngày mai. */
export function shiftDay(now: Date): string {
  const today = vnDate(now);
  return vnHourOf(now) < MORNING_FROM ? today : addDays(today, 1);
}

export type SlotGap = {
  from: number;
  to: number;
  /** Xe sẵn sàng − xe cần theo dự báo; âm là thiếu. */
  gap: number;
};

export type StationDay = {
  id: string;
  name: string;
  campus: string;
  available: number;
  slots: SlotGap[];
};

/** Thiếu, dư của từng Bãi ở mỗi khung trong ngày `day`, khung theo giờ bắt đầu. */
export function stationDays(
  stations: readonly StationForecast[],
  day: string,
  usable?: ReadonlyMap<string, number>,
): StationDay[] {
  const have = (st: StationForecast) => (usable ? (usable.get(st.station_id) ?? 0) : st.available);
  return stations.map((st) => ({
    id: st.station_id,
    name: st.name,
    campus: st.campus,
    available: have(st),
    slots: st.slots
      .filter((s) => vnDate(s.slot_start) === day)
      .map((s) => {
        const from = vnHourOf(s.slot_start);
        const hours = Math.max(
          1,
          Math.round((Date.parse(s.slot_end) - Date.parse(s.slot_start)) / 3_600_000),
        );
        return { from, to: from + hours, gap: have(st) - s.vehicles_needed };
      })
      .sort((a, b) => a.from - b.from),
  }));
}

/** Khung buổi sáng thiếu nhiều nhất (hoặc dư ít nhất) của một Bãi; null khi không có khung sáng. */
export function morningSlot(st: StationDay): SlotGap | null {
  let worst: SlotGap | null = null;
  for (const s of st.slots)
    if (s.from >= MORNING_FROM && s.to <= MORNING_TO && (worst === null || s.gap < worst.gap))
      worst = s;
  return worst;
}

/** Giờ bắt đầu các khung của ngày (hợp của mọi bãi), để dựng cột lưới. */
export function slotHours(days: readonly StationDay[]): { from: number; to: number }[] {
  const by = new Map<number, number>();
  for (const st of days) for (const s of st.slots) by.set(s.from, s.to);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([from, to]) => ({ from, to }));
}
