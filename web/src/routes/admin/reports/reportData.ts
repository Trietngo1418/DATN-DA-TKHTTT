// Tính toán phía màn Báo cáo thống kê: kỳ theo giờ Việt Nam, kỳ trước cùng độ dài, KPI gộp từ số
// theo Loại xe, dự báo khung 3 giờ chia ra từng giờ, bãi hết xe hoặc hết chỗ, doanh thu tách thừa số.
import type { components } from "@/api/schema";
import type { ReportPeriod } from "@/copy/reports";

type Operations = components["schemas"]["OperationsOut"];
type StationForecast = components["schemas"]["StationForecastOut"];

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

/** Tỉ lệ thay đổi so với kỳ trước; null khi kỳ trước bằng 0. */
export function change(now: number, prev: number): number | null {
  return prev === 0 ? null : (now - prev) / prev;
}

/** Tỉ lệ thời gian một loại xe cho thuê được trong kỳ: không bảo trì, không mất kết nối. */
export function readyShare(t: Operations["by_type"][number], days: number): number | null {
  const all = t.vehicles * days * 1440;
  return all > 0 ? Math.min(1, t.available_minutes / all) : null;
}

/** Bãi hết chỗ (hoặc hết xe) từ ngần này thời gian thì là vấn đề của kỳ. */
const FULL_BAD = 0.1;
const EMPTY_BAD = 0.02;

export type LotTrouble = { kind: "empty" | "full"; lots: string[]; share: number };

/**
 * Chuyện tệ nhất ở các bãi trong kỳ: hết xe (người thuê không có xe đi) nặng hơn hết chỗ (không có chỗ
 * trả). `share` là phần thời gian trung bình của các bãi bị. Null khi mọi bãi đều ổn.
 */
export function lotTrouble(stations: Operations["stations"]): LotTrouble | null {
  for (const [kind, bad] of [
    ["empty", EMPTY_BAD],
    ["full", FULL_BAD],
  ] as const) {
    const hit = stations
      .map((s) => ({ name: s.name, share: s.hours?.[`${kind}_share`] ?? 0 }))
      .filter((x) => x.share >= bad)
      .sort((a, b) => b.share - a.share);
    if (hit.length)
      return {
        kind,
        lots: hit.map((x) => x.name),
        share: hit.reduce((n, x) => n + x.share, 0) / hit.length,
      };
  }
  return null;
}

/** Hai giờ liền nhau vắng nhất trong giờ làm (8h–18h): lúc sạc, kiểm xe ít ảnh hưởng người thuê nhất. */
export function quietHours(byHour: readonly number[]): { from: number; to: number } {
  let from = 8;
  const at = (h: number) => (byHour[h] ?? 0) + (byHour[h + 1] ?? 0);
  for (let h = 9; h <= 16; h++) if (at(h) < at(from)) from = h;
  return { from, to: from + 2 };
}

type Revenue = components["schemas"]["RevenueOut"];

export type RevenueParts = {
  renters: number;
  tripsEach: number;
  perTrip: number;
};
export type RevenueDriver = keyof RevenueParts;

/** Doanh thu = số người đi × chuyến mỗi người × tiền mỗi chuyến (sau hoàn). Null khi kỳ không có chuyến. */
export function revenueParts(renters: number, trips: number, total: number): RevenueParts | null {
  if (renters <= 0 || trips <= 0) return null;
  return { renters, tripsEach: trips / renters, perTrip: total / trips };
}

/** Kỳ này và kỳ trước, tách theo ba thừa số. */
export function revenueTree(r: Revenue): { now: RevenueParts | null; prev: RevenueParts | null } {
  const sum = (k: "trips" | "prev_trips") => r.by_type.reduce((n, t) => n + t[k], 0);
  return {
    now: revenueParts(r.renters, sum("trips"), r.total),
    prev: revenueParts(r.prev_renters, sum("prev_trips"), r.previous_total),
  };
}

/** Thừa số kéo doanh thu đi nhiều nhất theo đúng chiều doanh thu đổi (so logarit nên ba thừa số cộng lại đủ). */
export function mainDriver(now: RevenueParts, prev: RevenueParts): RevenueDriver | null {
  const keys = ["renters", "tripsEach", "perTrip"] as const;
  if (keys.some((k) => now[k] <= 0 || prev[k] <= 0)) return null;
  const move = keys.map((k) => ({ k, d: Math.log(now[k] / prev[k]) }));
  const total = move.reduce((n, m) => n + m.d, 0);
  const top = move.reduce((a, b) => (b.d * Math.sign(total) > a.d * Math.sign(total) ? b : a));
  return total === 0 ? null : top.k;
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
