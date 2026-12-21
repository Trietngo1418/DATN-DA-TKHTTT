// Kế hoạch đầu ca cho tab Vận hành (làm lại 21/12/2026 theo hướng D1 "tiêu đề là kết luận"): từ dự
// báo lượt thuê theo Bãi và khung 3 giờ, tính bãi nào thiếu xe buổi sáng của ca tới, bãi cùng cơ sở
// nào dư để chở sang, và lưới thiếu xe cả ngày. Số xe cần của một khung = dự báo làm tròn lên (như
// `vehiclesNeeded`); thiếu, dư so với xe đang sẵn sàng ở bãi lúc này (dự báo không trừ xe trả về).
import type { components } from "@/api/schema";
import { lowFirst, SHIFT_TEXT as S, stationShort } from "@/copy/reportDecide";
import { vehiclesNeeded, vnDate, vnHourOf } from "./reportData";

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
  /** Khoảng của `gap` theo khoảng dự báo của mô hình: `low` ứng với cận trên của dự báo (thiếu nhiều nhất). */
  low: number;
  high: number;
};

export type StationDay = {
  id: string;
  name: string;
  campus: string;
  available: number;
  slots: SlotGap[];
};

/** Thiếu, dư của từng Bãi ở mỗi khung trong ngày `day`, khung theo giờ bắt đầu. */
export function stationDays(stations: readonly StationForecast[], day: string): StationDay[] {
  return stations.map((st) => ({
    id: st.station_id,
    name: st.name,
    campus: st.campus,
    available: st.available,
    slots: st.slots
      .filter((s) => vnDate(s.slot_start) === day)
      .map((s) => {
        const from = vnHourOf(s.slot_start);
        const hours = Math.max(
          1,
          Math.round((Date.parse(s.slot_end) - Date.parse(s.slot_start)) / 3_600_000),
        );
        const mid = vehiclesNeeded(s.predicted_rentals);
        const hi = vehiclesNeeded(Math.max(s.predicted_high, s.predicted_rentals));
        const lo = vehiclesNeeded(Math.min(s.predicted_low, s.predicted_rentals));
        return {
          from,
          to: from + hours,
          gap: st.available - mid,
          low: st.available - hi,
          high: st.available - lo,
        };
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

export type MorningGap = { st: StationDay; slot: SlotGap };
export type Move = { from: MorningGap; n: number };

export type ShiftPlan = {
  campus: string;
  receiver: MorningGap;
  /** Giờ phải chở xong: đầu khung sáng đầu tiên bãi nhận bị thiếu. */
  by: number;
  /** Bãi cho, nhiều xe trước. Rỗng khi cả cơ sở không bãi nào dư. */
  moves: Move[];
  /** Xe còn thiếu sau khi chở hết phần dư. */
  uncovered: number;
  /** Hàng của biểu đồ: bãi nhận rồi các bãi cho; không có bãi cho thì mọi bãi cùng cơ sở. */
  rows: MorningGap[];
};

/**
 * Kế hoạch buổi sáng của mỗi cơ sở (trong phạm vi đang xem): bãi thiếu nhiều nhất của cơ sở nhận xe
 * từ bãi cùng cơ sở dư nhiều nhất trước, không lấy quá phần dư của khung sáng tệ nhất của bãi cho.
 * Bãi cho chỉ xét buổi sáng: xe đi trong buổi sáng được trả về bãi trong ngày, còn chỗ cả cơ sở thiếu
 * buổi chiều là việc của bảng giá (`campusShortfalls`). Cơ sở thiếu nặng nhất trước.
 */
export function shiftPlans(days: readonly StationDay[]): ShiftPlan[] {
  const gaps: MorningGap[] = [];
  for (const st of days) {
    const slot = morningSlot(st);
    if (slot) gaps.push({ st, slot });
  }
  const campuses = [...new Set(gaps.map((g) => g.st.campus))];
  const plans: ShiftPlan[] = [];
  for (const campus of campuses) {
    const same = gaps.filter((g) => g.st.campus === campus);
    const receiver = same
      .filter((g) => g.slot.gap < 0)
      .sort((a, b) => a.slot.gap - b.slot.gap || a.st.name.localeCompare(b.st.name))[0];
    if (!receiver) continue;
    const donors = same.filter((g) => g.slot.gap > 0).sort((a, b) => b.slot.gap - a.slot.gap);
    let left = -receiver.slot.gap;
    const moves: Move[] = [];
    for (const d of donors) {
      if (left <= 0) break;
      const n = Math.min(d.slot.gap, left);
      moves.push({ from: d, n });
      left -= n;
    }
    const by =
      receiver.st.slots.find((s) => s.from >= MORNING_FROM && s.to <= MORNING_TO && s.gap < 0)
        ?.from ?? receiver.slot.from;
    const rows = moves.length
      ? [receiver, ...moves.map((m) => m.from)]
      : [...same].sort(
          (a, b) =>
            (a === receiver ? -1 : 0) - (b === receiver ? -1 : 0) ||
            a.slot.gap - b.slot.gap ||
            a.st.name.localeCompare(b.st.name),
        );
    plans.push({ campus, receiver, by, moves, uncovered: left, rows });
  }
  return plans.sort(
    (a, b) => a.receiver.slot.gap - b.receiver.slot.gap || a.campus.localeCompare(b.campus),
  );
}

/** Kế hoạch của cơ sở thiếu nặng nhất; null khi không bãi nào thiếu buổi sáng. */
export function shiftPlan(days: readonly StationDay[]): ShiftPlan | null {
  return shiftPlans(days)[0] ?? null;
}

export type CampusSlot = { campus: string; from: number; to: number; gap: number };

/** Tổng thiếu, dư của cả cơ sở ở từng khung (cộng các bãi), theo giờ bắt đầu. */
export function campusSlots(days: readonly StationDay[], campus: string): CampusSlot[] {
  const by = new Map<number, CampusSlot>();
  for (const st of days)
    if (st.campus === campus)
      for (const s of st.slots) {
        const c = by.get(s.from) ?? { campus, from: s.from, to: s.to, gap: 0 };
        c.gap += s.gap;
        by.set(s.from, c);
      }
  return [...by.values()].sort((a, b) => a.from - b.from);
}

/**
 * Khung cả một cơ sở thiếu xe (tổng các bãi âm): chở trong nội bộ không bù được, phải dời cầu bằng
 * giá hoặc đưa xe từ nơi khác. Thiếu nhiều nhất trước; mỗi cơ sở một dòng (khung tệ nhất).
 */
export function campusShortfalls(days: readonly StationDay[]): CampusSlot[] {
  const campuses = [...new Set(days.map((d) => d.campus))];
  const out: CampusSlot[] = [];
  for (const c of campuses) {
    const worst = campusSlots(days, c).reduce<CampusSlot | null>(
      (w, s) => (s.gap < 0 && (w === null || s.gap < w.gap) ? s : w),
      null,
    );
    if (worst) out.push(worst);
  }
  return out.sort((a, b) => a.gap - b.gap);
}

/** Giờ bắt đầu các khung của ngày (hợp của mọi bãi), để dựng cột lưới. */
export function slotHours(days: readonly StationDay[]): { from: number; to: number }[] {
  const by = new Map<number, number>();
  for (const st of days) for (const s of st.slots) by.set(s.from, s.to);
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([from, to]) => ({ from, to }));
}

/** Bãi có ít nhất một khung thiếu trong ngày, thiếu nặng nhất trước; `first` (bãi nhận) đứng đầu. */
export function shortStations(days: readonly StationDay[], first?: string): StationDay[] {
  const worst = (st: StationDay) => Math.min(0, ...st.slots.map((s) => s.gap));
  return days
    .filter((st) => worst(st) < 0)
    .sort(
      (a, b) =>
        (a.id === first ? -1 : 0) - (b.id === first ? -1 : 0) ||
        worst(a) - worst(b) ||
        a.name.localeCompare(b.name),
    );
}

/** Bãi cho xe sáng mai mà đang đỗ xe cần kiểm (tab Nguy cơ hỏng): kéo đi kiểm thì còn dư bao nhiêu. */
export type DonorClash = {
  lot: string;
  receiver: string;
  /** Số xe lệnh chở lấy từ bãi này. */
  moved: number;
  /** Phần dư buổi sáng còn lại sau khi kéo xe cần kiểm đi. */
  left: number;
  codes: string[];
};

export function donorClashes(
  plans: readonly ShiftPlan[],
  cars: readonly { code: string; station_name: string | null }[],
): DonorClash[] {
  const out: DonorClash[] = [];
  for (const p of plans)
    for (const m of p.moves) {
      const codes = cars.filter((c) => c.station_name === m.from.st.name).map((c) => c.code);
      if (codes.length)
        out.push({
          lot: m.from.st.name,
          receiver: p.receiver.st.name,
          moved: m.n,
          left: m.from.slot.gap - codes.length,
          codes,
        });
    }
  return out;
}

/** Câu cảnh báo của một bãi cho: "không đủ chở" khi kéo xe cần kiểm đi làm hụt phần dư. */
export function clashText(c: DonorClash): string {
  const lot = lowFirst(stationShort(c.lot));
  const to = lowFirst(stationShort(c.receiver));
  return c.left >= c.moved
    ? S.clashOk(c.codes.length, lot, c.codes.join(", "), c.moved, to)
    : S.clashShort(c.codes.length, lot, c.left, c.moved, to);
}
