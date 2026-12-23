// Dữ liệu bản đồ đội xe sau audit 22/12: màn trả lời "bãi nào thiếu xe, chở từ đâu, xe nào phải khóa".
// Xe dùng được = sẵn sàng và không có phiếu hỏng đang mở; mọi con số trên màn (chip, ghim bãi, khung
// trái, panel bãi) đếm từ `carState` nên không lệch nhau. Số xe cần của một khung do máy chủ
// tính (`vehicles_needed`, trừ xe được trả về trong khung), như tab Vận hành. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { lowFirst, stationShort } from "@/copy/reportDecide";
import { VEHICLE_STATUS_TEXT } from "@/copy/vehicle";
import type { CampusKey } from "@/map/campuses";
import type { StationBoard, StationTag } from "@/map/types";
import { vnDate, vnHourOf } from "../reports/reportData";
import type { StaffVehicle } from "./fleetData";
import { isCleared, isJob, type WorkItem, workWhat } from "./monitorData";

type StationForecast = components["schemas"]["StationForecastOut"];

export const CAR_STATES = ["broken", "low", "usable", "riding", "offline"] as const;
export type CarState = (typeof CAR_STATES)[number];
export type StateFilter = CarState | "all";
type Car = Pick<StaffVehicle, "id" | "status">;

/** Phiếu hỏng đang mở của từng xe (phiếu đầu theo thứ tự hàng việc). */
export function damageByVehicle(items: readonly WorkItem[]): Map<string, WorkItem> {
  const out = new Map<string, WorkItem>();
  for (const i of items)
    if (i.kind === "damage" && !out.has(i.vehicle_id)) out.set(i.vehicle_id, i);
  return out;
}

/** Tình trạng của xe: mỗi xe đúng một nhóm, nên các chip cộng lại bằng "Tất cả". */
export function carState(v: Car, damage: ReadonlyMap<string, unknown>): CarState {
  if (v.status === "in_trip" || v.status === "reserved") return "riding";
  if (v.status === "maintenance" || damage.has(v.id)) return "broken";
  if (v.status === "offline") return "offline";
  if (v.status === "low_battery") return "low";
  return "usable";
}

export function stateCounts(
  vehicles: readonly Car[],
  damage: ReadonlyMap<string, unknown>,
): Record<StateFilter, number> {
  const out = { all: vehicles.length, broken: 0, low: 0, usable: 0, riding: 0, offline: 0 };
  for (const v of vehicles) out[carState(v, damage)]++;
  return out;
}

/** Số xe dùng được ở từng bãi. */
export function usableByStation(
  vehicles: readonly (Car & Pick<StaffVehicle, "station_id">)[],
  damage: ReadonlyMap<string, unknown>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const v of vehicles)
    if (v.station_id && carState(v, damage) === "usable")
      out.set(v.station_id, (out.get(v.station_id) ?? 0) + 1);
  return out;
}

export type Lot = {
  id: string;
  name: string;
  usable: number;
  need: number;
  gap: number;
  /** Khung kế tiếp trong ngày cần nhiều xe hơn khung này; null khi không. */
  later: { when: string; need: number } | null;
  /** Xe cần kiểm nằm trong phần dư: giữ lại, không chở. */
  held: number;
  /** Xe chở đi được: đã trừ xe phải giữ cho khung kế tiếp và xe cần kiểm. */
  spare: number;
};
export type LotMove = { from: Lot; to: Lot; n: number };
export type LotPlan = {
  /** "15h", "6h sáng mai". */
  when: string;
  hour: number;
  /** Ngày của khung (yyyy-mm-dd, giờ Việt Nam). */
  day: string;
  /** Mọi bãi của Cơ sở, thiếu nhiều nhất trước. */
  lots: Lot[];
  /** Bãi thiếu nhiều nhất; null khi mọi bãi đủ xe. */
  worst: Lot | null;
  /** Chở về các bãi thiếu (thiếu nhiều trước), từ bãi cùng Cơ sở còn dư. */
  moves: LotMove[];
  /** Bãi dư lúc này nhưng phải giữ xe cho khung kế tiếp, nên chở được ít hơn phần dư. */
  keeps: Lot[];
};

/** "15h" hôm nay; "6h sáng mai", "15h mai". */
export function hourWhen(hour: number, tomorrow: boolean): string {
  return !tomorrow ? T.hour(hour) : hour < 11 ? T.hourMorning(hour) : T.hourTomorrow(hour);
}

/**
 * Khung sắp tới đầu tiên có bãi thiếu xe, trong hôm nay và mai; không khung nào thiếu thì lấy khung kế
 * tiếp (mọi bãi đủ). Null khi chưa có dự báo. `held`: số xe cần kiểm ở bãi, coi như đã kéo
 * đi kiểm nên trừ khỏi phần dư. Bãi cho cũng phải đủ xe ở khung kế tiếp.
 */
export function lotPlan(
  forecasts: readonly StationForecast[],
  campus: CampusKey,
  usable: ReadonlyMap<string, number>,
  now: number,
  held: ReadonlyMap<string, number> = new Map(),
): LotPlan | null {
  const stations = forecasts.filter((s) => s.campus === campus);
  const today = vnDate(new Date(now));
  const last = vnDate(new Date(now + 86_400_000));
  const starts = [...new Set(stations.flatMap((s) => s.slots.map((x) => x.slot_start)))]
    .filter((t) => Date.parse(t) > now && vnDate(t) <= last)
    .sort((a, b) => Date.parse(a) - Date.parse(b));
  if (!starts.length) return null;
  const whenOf = (start: string) => hourWhen(vnHourOf(start), vnDate(start) !== today);
  const at = (start: string): Lot[] => {
    const next = starts.find(
      (t) => Date.parse(t) > Date.parse(start) && vnDate(t) === vnDate(start),
    );
    return stations
      .map((s) => {
        const slot = s.slots.find((x) => x.slot_start === start);
        const have = usable.get(s.station_id) ?? 0;
        const need = slot ? slot.vehicles_needed : 0;
        const then = next ? s.slots.find((x) => x.slot_start === next) : undefined;
        const more = then ? then.vehicles_needed : 0;
        const later = next && more > need ? { when: whenOf(next), need: more } : null;
        const extra = Math.max(0, have - Math.max(need, more));
        const kept = Math.min(extra, held.get(s.station_id) ?? 0);
        return {
          id: s.station_id,
          name: s.name,
          usable: have,
          need,
          gap: have - need,
          later,
          held: kept,
          spare: extra - kept,
        };
      })
      .sort((a, b) => a.gap - b.gap || a.name.localeCompare(b.name));
  };
  const start = starts.find((t) => at(t).some((l) => l.gap < 0)) ?? starts[0];
  const lots = at(start);
  const worst = lots[0].gap < 0 ? lots[0] : null;
  const moves: LotMove[] = [];
  const rest = new Map(lots.map((l) => [l.id, l.spare]));
  let left = 0;
  for (const to of lots.filter((l) => l.gap < 0)) {
    let miss = -to.gap;
    for (const from of [...lots].sort((a, b) => (rest.get(b.id) ?? 0) - (rest.get(a.id) ?? 0))) {
      const n = Math.min(miss, rest.get(from.id) ?? 0);
      if (n <= 0) continue;
      moves.push({ from, to, n });
      rest.set(from.id, (rest.get(from.id) ?? 0) - n);
      miss -= n;
    }
    left += miss;
  }
  const day = vnDate(start);
  const keeps = left > 0 ? lots.filter((l) => l.gap > 0 && l.later) : [];
  return { when: whenOf(start), hour: vnHourOf(start), day, lots, worst, moves, keeps };
}

/** "N-04 phanh"; loại "khác" thì "N-04 báo hỏng". */
export function damageTag(i: Pick<WorkItem, "vehicle_code" | "category">): string {
  const what = i.category && i.category !== "other" ? damageKind(i.category) : null;
  return what ? `${i.vehicle_code} ${what.toLowerCase()}` : T.damage(i.vehicle_code, "").trim();
}

export function damageKind(category: string | null | undefined): string | null {
  return DAMAGE_CATEGORY_TEXT[category as keyof typeof DAMAGE_CATEGORY_TEXT] ?? null;
}

/** Thẻ mã xe trên bản đồ: mặc định chỉ xe còn việc phải làm; đang lọc thì mọi xe đúng nhóm. */
export function carTag(
  v: Pick<StaffVehicle, "id" | "code" | "status" | "battery_pct">,
  jobs: readonly WorkItem[],
  damage: ReadonlyMap<string, WorkItem>,
  filter: StateFilter,
  now: number,
): StationTag | null {
  const state = carState(v, damage);
  if (filter !== "all" && (state !== filter || filter === "usable" || filter === "riding"))
    return null;
  const tag = (text: string, tone: StationTag["tone"]) => ({ vehicleId: v.id, text, tone });
  const report = damage.get(v.id);
  const mine = jobs.filter((i) => i.vehicle_id === v.id && i.status === "new" && isJob(i));
  const urgent = mine.find((i) => i.urgent && !isCleared(i, now));
  if (urgent) return tag(workWhat(urgent), "urgent");
  if (report && v.status === "available") return tag(damageTag(report), "urgent");
  if (state === "low" && (filter === "low" || mine.length))
    return tag(T.batteryTag(v.code, v.battery_pct), "low");
  if (state === "broken" && filter === "broken")
    return tag(
      report ? damageTag(report) : `${v.code} ${VEHICLE_STATUS_TEXT.maintenance.toLowerCase()}`,
      "fix",
    );
  const other = mine.find((i) => i.kind === "alert" && !isCleared(i, now));
  if (other) return tag(workWhat(other), other.subtype === "offline" ? "off" : "urgent");
  if (state === "offline")
    return tag(`${v.code} ${VEHICLE_STATUS_TEXT.offline.toLowerCase()}`, "off");
  return null;
}

/** Ghim bãi: số xe dùng được và số xe cần. Đang lọc thì số xe đúng bộ lọc và tên bộ lọc. */
export function stationBoard(
  station: { id: string; name: string },
  plan: LotPlan | null,
  usable: number,
  tags: readonly StationTag[],
  filtered: { count: number; label: string } | null,
): StationBoard {
  const lot = plan?.lots.find((l) => l.id === station.id);
  const short = !!lot && lot.gap < 0;
  const name = stationShort(station.name);
  if (filtered)
    return {
      name: name.charAt(0).toUpperCase() + name.slice(1),
      count: filtered.count,
      line: lowFirst(filtered.label),
      short: false,
      worst: false,
      tags,
    };
  return {
    name: name.charAt(0).toUpperCase() + name.slice(1),
    count: usable,
    line: plan && lot ? T.needAt(plan.when, lot.need) : null,
    // Bãi không cần xe nào (vừa thêm, chưa ai thuê) thì hết xe cũng không phải thiếu.
    short: short || (usable === 0 && lot?.need !== 0),
    worst: plan?.worst?.id === station.id,
    tags,
  };
}
