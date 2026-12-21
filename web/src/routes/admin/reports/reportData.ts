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

/**
 * Kỳ theo giờ Việt Nam. "Hôm nay" là hôm nay; kỳ nhiều ngày kết thúc ở hôm qua, vì ngày đang chạy
 * chưa xong sẽ kéo tụt mọi phép so với kỳ trước và trung bình ngày thường, cuối tuần.
 */
export function periodRange(p: ReportPeriod, now: Date): DateRange {
  const today = vnDate(now);
  if (p === "hom-nay") return { start: today, end: today };
  const end = addDays(today, -1);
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

/**
 * Khoảng dự báo 80% theo giờ của cả cơ sở (story ML C4): mỗi khung của mỗi Bãi có cận dưới, cận trên quanh số dự
 * báo; nửa bề rộng của tổng nhiều Bãi lấy căn của tổng bình phương (coi các Bãi độc lập), không cộng thẳng hai cận
 * vì cộng thẳng cho khoảng rộng quá mức. Chia đều cho từng giờ của khung như `hourlyForecast`.
 */
export function hourlyForecastBand(
  stations: readonly StationForecast[],
  day: string,
  campus: string | null,
): { low: (number | null)[]; high: (number | null)[] } {
  const mean: (number | null)[] = Array(24).fill(null);
  const down = Array(24).fill(0);
  const up = Array(24).fill(0);
  for (const st of stations) {
    if (!inCampus(st, campus)) continue;
    for (const s of st.slots) {
      if (vnDate(s.slot_start) !== day) continue;
      const from = vnHourOf(s.slot_start);
      const hours = Math.max(
        1,
        Math.round((Date.parse(s.slot_end) - Date.parse(s.slot_start)) / 3_600_000),
      );
      const lo = Math.min(s.predicted_low, s.predicted_rentals);
      const hi = Math.max(s.predicted_high, s.predicted_rentals);
      for (let h = from; h < Math.min(24, from + hours); h++) {
        mean[h] = (mean[h] ?? 0) + s.predicted_rentals / hours;
        down[h] += ((s.predicted_rentals - lo) / hours) ** 2;
        up[h] += ((hi - s.predicted_rentals) / hours) ** 2;
      }
    }
  }
  return {
    low: mean.map((m, h) => (m === null ? null : Math.max(0, m - Math.sqrt(down[h])))),
    high: mean.map((m, h) => (m === null ? null : m + Math.sqrt(up[h]))),
  };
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

type StationLoad = Operations["stations"][number];

/** Số xe cần cho một khung: dự báo làm tròn lên (dự báo 0,3 lượt vẫn cần 1 xe sẵn sàng). */
export function vehiclesNeeded(predicted: number): number {
  return Math.ceil(Math.max(0, predicted - 1e-9));
}

export type StationGap = {
  station: StationLoad;
  slot: Slot | null;
  need: number | null;
  /** Xe sẵn sàng − số xe cần; âm là thiếu. */
  gap: number | null;
};

/** Bãi kèm thiếu, dư cho khung kế tiếp; bãi thiếu nhiều nhất lên đầu, bãi chưa có dự báo cuối. */
export function stationGaps(
  stations: readonly StationLoad[],
  forecasts: readonly StationForecast[],
  now: number,
): StationGap[] {
  const rows = stations.map((station) => {
    const fc = forecasts.find((f) => f.station_id === station.station_id);
    const slot = fc ? nextSlot(fc.slots, now) : null;
    const need = slot ? vehiclesNeeded(slot.predicted_rentals) : null;
    return { station, slot, need, gap: need === null ? null : station.available - need };
  });
  return rows.sort(
    (a, b) =>
      (a.gap ?? Number.POSITIVE_INFINITY) - (b.gap ?? Number.POSITIVE_INFINITY) ||
      a.station.name.localeCompare(b.station.name),
  );
}

/**
 * Độ lệch của thực tế so với dự báo hôm nay, tính trên các giờ đã qua có dự báo.
 * `ratio` dương là đông hơn dự báo; null khi chưa có giờ nào để so hoặc dự báo quá nhỏ.
 */
export function forecastDeviation(
  actual: readonly number[],
  forecast: readonly (number | null)[],
  nowHour: number,
): { ratio: number; worstHour: number } | null {
  let a = 0;
  let f = 0;
  let worst = -1;
  let worstGap = 0;
  for (let h = 0; h < nowHour; h++) {
    const fh = forecast[h];
    if (fh == null) continue;
    a += actual[h] ?? 0;
    f += fh;
    const g = Math.abs((actual[h] ?? 0) - fh);
    if (g > worstGap) {
      worstGap = g;
      worst = h;
    }
  }
  if (f < 3 || worst < 0) return null;
  return { ratio: (a - f) / f, worstHour: worst };
}

export type Upcoming = {
  day: string;
  stationId: string;
  station: string;
  need: number;
  gap: number;
};

/**
 * Bãi sẽ thiếu xe ở khung cao điểm các ngày tới (sau hôm nay), so với số xe sẵn sàng lúc này:
 * xếp theo ngày, rồi thiếu nhiều trước.
 */
export function upcomingShortages(
  stations: readonly StationForecast[],
  peakHour: number,
  availableOf: (id: string) => number,
  today: string,
): Upcoming[] {
  const out: Upcoming[] = [];
  for (const st of stations)
    for (const s of slotsAtHour(st.slots, peakHour)) {
      const day = vnDate(s.slot_start);
      if (day <= today) continue;
      const need = vehiclesNeeded(s.predicted_rentals);
      const gap = need - availableOf(st.station_id);
      if (gap > 0) out.push({ day, stationId: st.station_id, station: st.name, need, gap });
    }
  return out.sort((a, b) => a.day.localeCompare(b.day) || b.gap - a.gap);
}

/** Bãi dư xe nhất cùng lúc với chỗ thiếu: gợi ý lấy xe từ đó. */
export type Donor = { station: string; spare: number };

/** Bãi cùng cơ sở dư nhiều xe nhất ở khung cao điểm của một ngày, trừ bãi đang thiếu. */
export function donorAtPeak(
  stations: readonly StationForecast[],
  peakHour: number,
  availableOf: (id: string) => number,
  day: string,
  excludeId: string,
): Donor | null {
  let best: Donor | null = null;
  const campus = stations.find((st) => st.station_id === excludeId)?.campus;
  for (const st of stations) {
    if (st.station_id === excludeId || st.campus !== campus) continue;
    const slot = slotsAtHour(st.slots, peakHour).find((s) => vnDate(s.slot_start) === day);
    if (!slot) continue;
    const spare = availableOf(st.station_id) - vehiclesNeeded(slot.predicted_rentals);
    if (spare > 0 && (best === null || spare > best.spare)) best = { station: st.name, spare };
  }
  return best;
}

/** Bãi cùng cơ sở dư nhiều xe nhất cho khung kế tiếp, trừ bãi đang thiếu. */
export function donorNow(gaps: readonly StationGap[], excludeId: string): Donor | null {
  let best: Donor | null = null;
  const campus = gaps.find((g) => g.station.station_id === excludeId)?.station.campus;
  for (const g of gaps)
    if (
      g.station.station_id !== excludeId &&
      g.station.campus === campus &&
      g.gap !== null &&
      g.gap > 0
    )
      if (best === null || g.gap > best.spare) best = { station: g.station.name, spare: g.gap };
  return best;
}

export type TodoItem =
  | { kind: "shortage"; gap: StationGap }
  | { kind: "upcoming"; item: Upcoming; peakHour: number }
  | { kind: "unlock"; vehicle: Operations["unlock_failures"][number] }
  | { kind: "down"; count: number; total: number; longest: Operations["not_rentable"]["longest"] }
  | { kind: "idle"; vehicle: Operations["idle"][number] };

/** Mốc "xe không cho thuê được" đáng nêu: từ 10% số xe của phạm vi xem. */
export const DOWN_SHARE = 0.1;

/**
 * Dải "Cần làm": tối đa 3 việc, xếp theo ảnh hưởng: bãi thiếu xe cho khung kế tiếp (thiếu nhiều
 * trước), xe mở khóa hỏng, bãi sẽ thiếu ở cao điểm ngày gần nhất, nhiều xe không cho thuê được, xe
 * nằm yên lâu nhất.
 */
export function todoItems(
  o: Operations,
  gaps: readonly StationGap[],
  upcoming: readonly Upcoming[] = [],
  peakHour: number | null = null,
  limit = 3,
): TodoItem[] {
  const out: TodoItem[] = [];
  for (const g of gaps) if (g.gap !== null && g.gap < 0) out.push({ kind: "shortage", gap: g });
  for (const v of o.unlock_failures) out.push({ kind: "unlock", vehicle: v });
  const first = upcoming[0];
  if (first && peakHour !== null) {
    // Mọi bãi thiếu của ngày gần nhất có thiếu, thiếu nhiều trước.
    for (const u of upcoming.filter((x) => x.day === first.day))
      out.push({ kind: "upcoming", item: u, peakHour });
  }
  const nr = o.not_rentable;
  if (nr.total > 0 && nr.count >= Math.max(1, Math.ceil(nr.total * DOWN_SHARE)))
    out.push({ kind: "down", count: nr.count, total: nr.total, longest: nr.longest ?? null });
  const idle = o.idle[0];
  if (idle) out.push({ kind: "idle", vehicle: idle });
  return out.slice(0, limit);
}

/** Giờ ra chữ ngắn: dưới 48 giờ theo giờ, từ 48 giờ theo ngày tròn. */
export function hoursText(h: number): string {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} phút`;
  if (h < 48) return `${Math.round(h)} giờ`;
  return `${Math.floor(h / 24)} ngày`;
}

type Revenue = components["schemas"]["RevenueOut"];

export type RevenueDriver =
  | {
      kind: "trips" | "fare";
      vehicleType: Revenue["by_type"][number]["vehicle_type"];
      amount: number;
    }
  | { kind: "refunds"; amount: number };

/**
 * Khoản làm doanh thu đổi nhiều nhất so với kỳ trước (tách kiểu Stripe): theo từng Loại xe,
 * Δ số chuyến × tiền mỗi chuyến kỳ trước, và số chuyến kỳ này × Δ tiền mỗi chuyến; cộng Δ tiền hoàn
 * (dấu âm). `amount` có dấu, theo đồng. Null khi không có khoản nào khác 0.
 */
export function revenueDriver(r: Revenue): RevenueDriver | null {
  const parts: RevenueDriver[] = [];
  for (const t of r.by_type) {
    const prevAvg = t.prev_trips ? t.prev_fares / t.prev_trips : 0;
    const curAvg = t.trips ? t.fares / t.trips : 0;
    parts.push({
      kind: "trips",
      vehicleType: t.vehicle_type,
      amount: (t.trips - t.prev_trips) * prevAvg,
    });
    if (t.trips && t.prev_trips)
      parts.push({
        kind: "fare",
        vehicleType: t.vehicle_type,
        amount: t.trips * (curAvg - prevAvg),
      });
  }
  const prevRefunds = r.by_type.reduce((s, t) => s + t.prev_refunds, 0);
  parts.push({ kind: "refunds", amount: -(r.refunds - prevRefunds) });
  const top = parts.reduce<RevenueDriver | null>(
    (best, p) => (best === null || Math.abs(p.amount) > Math.abs(best.amount) ? p : best),
    null,
  );
  return top && Math.abs(top.amount) >= 1 ? top : null;
}

/** Doanh thu trung bình ngày cuối tuần ÷ ngày thường; null khi kỳ thiếu một trong hai loại ngày. */
export function weekendShare(days: readonly { day: string; total: number }[]): number | null {
  const isWeekend = (d: string) => {
    const w = new Date(`${d}T00:00:00Z`).getUTCDay();
    return w === 0 || w === 6;
  };
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const we = avg(days.filter((d) => isWeekend(d.day)).map((d) => d.total));
  const wd = avg(days.filter((d) => !isWeekend(d.day)).map((d) => d.total));
  // Luật số 0 (F-26): một bên bằng 0 thì không so, tránh câu "thu bằng 0% ngày thường".
  return we === null || wd === null || wd <= 0 || we <= 0 ? null : we / wd;
}
