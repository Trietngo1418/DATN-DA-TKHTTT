// Dữ liệu màn kịch bản người thuê ảo: hàm thuần, có test. Số do máy chủ đếm, ở đây chỉ xếp và viết câu.
import type { components } from "@/api/schema";
import { NPC_TEXT as T } from "@/copy/npc";
import { lowFirst, stationShort } from "@/copy/reportDecide";

export type NpcRun = components["schemas"]["NpcRunOut"];
export type NpcScenario = components["schemas"]["NpcScenarioOut"];
export type NpcStation = NpcRun["stations"][number];
export type NpcEvent = NpcRun["events"][number];

const short = (name: string | null | undefined) => (name ? lowFirst(stationShort(name)) : "");
const upFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "06:30" → "6h30", "17:00" → "17h". */
export function hourText(t: string): string {
  const [h, m] = t.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}

/** Kịch bản chạy mãi lên đầu, còn lại giữ thứ tự máy chủ. */
export const steadyFirst = (list: readonly NpcScenario[]): NpcScenario[] =>
  [...list].sort((a, b) => Number(b.endless) - Number(a.endless));

/** Bãi có người bỏ đi nhiều nhất lên đầu, rồi tới bãi đông; bãi chưa có ai thì không hiện. */
export function busyStations(stations: readonly NpcStation[]): NpcStation[] {
  return stations
    .filter((s) => s.arrived > 0)
    .sort((a, b) => b.lost - a.lost || b.arrived - a.arrived);
}

export const stationLabel = (name: string) => upFirst(short(name));

/** Mỗi người một ô: có xe, sang bãi khác, bỏ đi. Quá `max` ô thì mỗi ô vẫn một người nhưng co lại. */
export function people(s: Pick<NpcStation, "served" | "walked_away" | "lost">) {
  return [
    ...Array<"served">(s.served).fill("served"),
    ...Array<"moved">(s.walked_away).fill("moved"),
    ...Array<"lost">(s.lost).fill("lost"),
  ];
}

export type Line = { code: string | null; text: string; bad: boolean };

/** Câu của một sự kiện; người mới tới mà chưa làm gì thì không viết (hàng ô đã đếm). */
export function eventLine(e: NpcEvent): Line | null {
  const from = short(e.station_name);
  const to = short(e.to_station_name);
  switch (e.kind) {
    case "unlock":
      return {
        code: e.vehicle_code,
        text: to ? T.events.unlock(from, to) : T.events.unlockOnly(from),
        bad: false,
      };
    case "return":
      return { code: e.vehicle_code, text: T.events.return(to || from), bad: false };
    case "walk":
      return { code: null, text: upFirst(T.events.walk(from, to)), bad: false };
    case "lost":
      return { code: null, text: upFirst(T.events.lost(from)), bad: true };
    case "failed":
      return { code: null, text: T.events.failed(from), bad: false };
    default:
      return null;
  }
}

type Point = NpcRun["curve"][number];

/** Đường gấp khúc và dải của biểu đồ, tỉ lệ vào khung `w` × `h`. */
export function chartPaths(curve: readonly Point[], total: number, w: number, h: number) {
  const top = Math.max(1, ...curve.map((p) => Math.max(p.high, p.actual ?? 0)));
  const x = (m: number) => (total > 0 ? (m / total) * w : 0);
  const y = (v: number) => h - (v / top) * h;
  const at = (m: number, v: number) => `${x(m).toFixed(1)},${y(v).toFixed(1)}`;
  const seen = curve.filter((p) => p.actual != null);
  const upper = curve.map((p) => at(p.t, p.high));
  const lower = curve.map((p) => at(p.t, p.low)).reverse();
  return {
    top,
    band: curve.length > 1 ? `M${[...upper, ...lower].join("L")}Z` : "",
    expected: curve.length > 1 ? `M${curve.map((p) => at(p.t, p.expected)).join("L")}` : "",
    actual: seen.length > 1 ? `M${seen.map((p) => at(p.t, p.actual as number)).join("L")}` : "",
    last: seen.length
      ? { x: x(seen[seen.length - 1].t), y: y(seen[seen.length - 1].actual as number) }
      : null,
  };
}
