// Tính toán phía màn Báo cáo thống kê: kỳ theo giờ Việt Nam, kỳ trước cùng độ dài, KPI gộp từ số
// theo Loại xe, dự báo khung 3 giờ chia ra từng giờ, khung cao điểm của lưới 7 ngày.
import type { components } from "@/api/schema";
import type { ReportPeriod } from "@/copy/reports";

type Operations = components["schemas"]["OperationsOut"];
type StationForecast = components["schemas"]["StationForecastOut"];
type Slot = components["schemas"]["ForecastSlotOut"];

export type DateRange = { start: string; end: string };

const vnDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const vnHour = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Ngày Việt Nam dạng YYYY-MM-DD của một thời điểm. */
export function vnDate(at: Date | string): string {
  return vnDay.format(typeof at === "string" ? new Date(at) : at);
}

/** Giờ Việt Nam (0–23) của một thời điểm. */
export function vnHourOf(at: Date | string): number {
  return Number(vnHour.format(typeof at === "string" ? new Date(at) : at));
}

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function periodDays(p: ReportPeriod): number {
  return p === "hom-nay" ? 1 : Number(p);
}

/** Kỳ kết thúc hôm nay (giờ Việt Nam), tính cả hôm nay. */
export function periodRange(p: ReportPeriod, now: Date): DateRange {
  const end = vnDate(now);
  return { start: addDays(end, 1 - periodDays(p)), end };
}

/** Kỳ ngay trước, cùng số ngày. */
export function previousRange(r: DateRange): DateRange {
  const days = (Date.parse(r.end) - Date.parse(r.start)) / 86_400_000 + 1;
  return { start: addDays(r.start, -days), end: addDays(r.start, -1) };
}

/** "2026-12-14" → "14/12". */
export function shortDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** K8 gộp: Chuyến ÷ Xe dùng được ÷ ngày. */
export function tripsPerVehicleDay(o: Operations): number | null {
  const usable = o.by_type.reduce((s, t) => s + t.usable_vehicles, 0);
  const days = (Date.parse(o.end) - Date.parse(o.start)) / 86_400_000 + 1;
  return usable > 0 ? o.trips / usable / days : null;
}

/** K9 gộp: phút có Chuyến ÷ phút Xe không bảo trì, không mất kết nối. */
export function utilization(o: Operations): number | null {
  const avail = o.by_type.reduce((s, t) => s + t.available_minutes, 0);
  const used = o.by_type.reduce((s, t) => s + t.trip_minutes, 0);
  return avail > 0 ? used / avail : null;
}

/** K1 lúc cao điểm (0–1); null khi kỳ chưa có giờ cao điểm. */
export function usableAtPeak(o: Operations): number | null {
  if (o.usable_at_peak == null || !o.vehicles_at_peak) return null;
  return o.usable_at_peak / o.vehicles_at_peak;
}

/** Bãi thuộc phạm vi lọc (Cơ sở). */
export function inCampus(s: { campus: string }, campus: string | null): boolean {
  return campus === null || s.campus === campus;
}

/**
 * Dự báo cả mạng theo giờ cho một ngày: mỗi khung 3 giờ chia đều cho các giờ của khung, cộng
 * mọi Bãi trong phạm vi. Giờ không có khung trả null (không vẽ).
 */
export function hourlyForecast(
  stations: readonly StationForecast[],
  day: string,
  campus: string | null,
): (number | null)[] {
  const out: (number | null)[] = Array(24).fill(null);
  for (const st of stations) {
    if (!inCampus(st, campus)) continue;
    for (const s of st.slots) {
      if (vnDate(s.slot_start) !== day) continue;
      const from = vnHourOf(s.slot_start);
      const hours = Math.max(
        1,
        Math.round((Date.parse(s.slot_end) - Date.parse(s.slot_start)) / 3_600_000),
      );
      for (let h = from; h < Math.min(24, from + hours); h++) {
        out[h] = (out[h] ?? 0) + s.predicted_rentals / hours;
      }
    }
  }
  return out;
}

/** Khung kế tiếp (đang chạy hoặc sắp tới) của một Bãi. */
export function nextSlot(slots: readonly Slot[], now: number): Slot | null {
  return slots.find((s) => Date.parse(s.slot_end) > now) ?? null;
}

/** Giờ bắt đầu của khung có tổng dự báo cao nhất trong ngày đầu: khung cao điểm của lưới 7 ngày. */
export function peakSlotHour(stations: readonly StationForecast[]): number | null {
  const first = stations
    .flatMap((s) => s.slots)
    .map((s) => s.slot_start)
    .sort()[0];
  if (!first) return null;
  const day = vnDate(first);
  const sums = new Map<number, number>();
  for (const st of stations)
    for (const s of st.slots)
      if (vnDate(s.slot_start) === day) {
        const h = vnHourOf(s.slot_start);
        sums.set(h, (sums.get(h) ?? 0) + s.predicted_rentals);
      }
  let best: number | null = null;
  for (const [h, v] of sums) if (best === null || v > (sums.get(best) ?? 0)) best = h;
  return best;
}

/** Khung bắt đầu lúc `hour` của từng ngày, theo thứ tự ngày. */
export function slotsAtHour(slots: readonly Slot[], hour: number): Slot[] {
  return slots
    .filter((s) => vnHourOf(s.slot_start) === hour)
    .sort((a, b) => a.slot_start.localeCompare(b.slot_start));
}

/** Tỉ lệ thay đổi so với kỳ trước; null khi kỳ trước bằng 0. */
export function change(now: number, prev: number): number | null {
  return prev === 0 ? null : (now - prev) / prev;
}
