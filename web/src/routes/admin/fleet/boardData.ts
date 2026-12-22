// Dữ liệu bản đồ đội xe sau audit 22/12: màn trả lời "bãi nào thiếu xe, chở từ đâu, xe nào phải khóa".
// Xe dùng được = sẵn sàng và không có phiếu hỏng đang mở; mọi con số trên màn (chip, ghim bãi, khung
// trái, panel bãi) đếm từ `carState` nên không lệch nhau. Số xe cần của một khung = lượt thuê dự báo
// làm tròn lên (như tab Vận hành). Hàm thuần, có test.
import type { components } from "@/api/schema";
import { MONITOR_TEXT as T } from "@/copy/admin";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { lowFirst, stationShort } from "@/copy/reportDecide";
import { VEHICLE_STATUS_TEXT } from "@/copy/vehicle";
import type { CampusKey } from "@/map/campuses";
import type { StationBoard, StationTag } from "@/map/types";
import { vehiclesNeeded, vnDate, vnHourOf } from "../reports/reportData";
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

export type Lot = { id: string; name: string; usable: number; need: number; gap: number };
export type LotMove = { from: Lot; n: number };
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
  /** Chở về bãi thiếu nhiều nhất, từ bãi cùng Cơ sở còn dư. */
  moves: LotMove[];
};

/** "15h" hôm nay; "6h sáng mai", "15h mai". */
export function hourWhen(hour: number, tomorrow: boolean): string {
  return !tomorrow ? T.hour(hour) : hour < 11 ? T.hourMorning(hour) : T.hourTomorrow(hour);
}

/**
 * Khung sắp tới đầu tiên có bãi thiếu xe, trong hôm nay và mai; không khung nào thiếu thì lấy khung kế
 * tiếp (mọi bãi đủ). Null khi chưa có dự báo. `held`: số xe ở bãi không nên chở (xe cần kiểm).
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
  const at = (start: string): Lot[] =>
    stations
      .map((s) => {
        const slot = s.slots.find((x) => x.slot_start === start);
        const have = usable.get(s.station_id) ?? 0;
        const need = slot ? vehiclesNeeded(slot.predicted_rentals) : 0;
        return { id: s.station_id, name: s.name, usable: have, need, gap: have - need };
      })
      .sort((a, b) => a.gap - b.gap || a.name.localeCompare(b.name));
  const start = starts.find((t) => at(t).some((l) => l.gap < 0)) ?? starts[0];
  const lots = at(start);
  const worst = lots[0].gap < 0 ? lots[0] : null;
  const moves: LotMove[] = [];
  let left = worst ? -worst.gap : 0;
  for (const from of [...lots].reverse()) {
    const n = Math.min(left, from.gap, from.usable - (held.get(from.id) ?? 0));
    if (n <= 0) continue;
    moves.push({ from, n });
    left -= n;
  }
  const day = vnDate(start);
  const hour = vnHourOf(start);
  return { when: hourWhen(hour, day !== today), hour, day, lots, worst, moves };
}

export type JobGroups = {
  /** Di chuyển khi không có Chuyến, ra khỏi vùng: làm trước mọi việc khác. */
  urgent: WorkItem[];
  /** Có phiếu hỏng đang mở mà người thuê vẫn thuê được. Mỗi xe một dòng. */
  rented: WorkItem[];
  /** Pin yếu chưa ai nhận, gom theo bãi. */
  charge: { station: string | null; items: WorkItem[] }[];
  /** Việc khác chưa ai nhận. */
  other: WorkItem[];
  /** Đang có người làm. */
  doing: WorkItem[];
};

/** Chia việc của một Cơ sở theo điều phải làm; mỗi việc nằm đúng một nhóm (trừ phiếu thứ hai của xe đã
 *  có dòng "vẫn đang cho thuê"). `jobs`: đã sắp theo độ trễ. */
export function groupJobs(
  jobs: readonly WorkItem[],
  status: (vehicleId: string) => StaffVehicle["status"] | undefined,
  now: number,
): JobGroups {
  const out: JobGroups = { urgent: [], rented: [], charge: [], other: [], doing: [] };
  const seen = new Set<string>();
  for (const i of jobs) {
    if (!isJob(i)) continue;
    if (i.kind === "damage" && status(i.vehicle_id) === "available") {
      if (!seen.has(i.vehicle_id)) out.rented.push(i);
      seen.add(i.vehicle_id);
    } else if (i.status !== "new") out.doing.push(i);
    else if (i.urgent && !isCleared(i, now)) out.urgent.push(i);
    else if (i.kind === "alert" && i.subtype === "low_battery" && !isCleared(i, now)) {
      const g = out.charge.find((c) => c.station === i.station_name);
      if (g) g.items.push(i);
      else out.charge.push({ station: i.station_name, items: [i] });
    } else out.other.push(i);
  }
  return out;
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
  if (urgent) return tag(workWhat(urgent), "bad");
  if (report && v.status === "available") return tag(damageTag(report), "bad");
  if (state === "low" && (filter === "low" || mine.length))
    return tag(T.batteryTag(v.code, v.battery_pct), "warn");
  if (state === "broken" && filter === "broken")
    return tag(
      report ? damageTag(report) : `${v.code} ${VEHICLE_STATUS_TEXT.maintenance.toLowerCase()}`,
      "plain",
    );
  const other = mine.find((i) => i.kind === "alert" && !isCleared(i, now));
  if (other) return tag(workWhat(other), "bad");
  if (state === "offline")
    return tag(`${v.code} ${VEHICLE_STATUS_TEXT.offline.toLowerCase()}`, "bad");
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
    short: short || usable === 0,
    worst: plan?.worst?.id === station.id,
    tags,
  };
}
