// Hàm thuần của màn giả lập một chạm (QT-30, story 5.12, làm lại 21/12): chia danh sách xe ảo, bãi
// chạy tới được, thân `POST /staff/sim/scenarios` cho từng nút. Có test.
import type { components } from "@/api/schema";

export type Scenario = components["schemas"]["Scenario"];
export type SimRoute = components["schemas"]["SimRouteOut"];
export type SimStatus = components["schemas"]["SimStatusOut"];
export type SimRow = components["schemas"]["SimVehicleOut"];
export type ScenarioBody = components["schemas"]["ScenarioIn"];

/** Tham số cố định của các nút: đủ cho kịch bản demo, không còn ô nhập. */
export const BATTERY_LOW = 15;
export const DISCONNECT_S = 120;
export const PACE_FAST = 10;

/** Nút sự cố theo thứ tự trên màn. */
export const INCIDENTS = [
  "hard_brake",
  "hard_accel",
  "fall",
  "battery_drop",
  "disconnect",
  "move_without_trip",
] as const satisfies readonly Scenario[];

export type Incident = (typeof INCIDENTS)[number];

/** Một lần bấm: sự cố, chạy tới một bãi, bật hoặc tắt tua nhanh, về bình thường. */
export type Action =
  | { kind: "incident"; scenario: Incident }
  | { kind: "run"; station: string }
  | { kind: "pace"; on: boolean }
  | { kind: "reset" };

/** Nút không dùng được cho xe này: xe đạp không có pin; xe đang trong chuyến thì đã có người đi. */
export function blocked(scenario: Incident, v: Pick<SimRow, "vehicle_type" | "in_trip">) {
  if (scenario === "battery_drop") return v.vehicle_type === "bike";
  if (scenario === "move_without_trip") return v.in_trip;
  return false;
}

/** Chạy tới một bãi có mở cảnh báo xe chạy khi không có chuyến không: máy chủ bỏ qua xe đang trong
 *  chuyến và xe đang bảo trì (fleet/alerts.check_on_ingest), mọi xe khác chạy là bị báo. */
export function routeOpensAlert(v: Pick<SimRow, "in_trip" | "status">) {
  return !v.in_trip && v.status !== "maintenance";
}

/** Tuyến xuất phát ở Cơ sở của xe và cho phép Loại xe đó; tuyến trong Cơ sở trước, ngắn trước. */
export function routesFor(
  routes: readonly SimRoute[],
  v: Pick<SimRow, "campus" | "vehicle_type"> | undefined,
): SimRoute[] {
  if (!v) return [];
  return routes
    .filter((r) => r.from_campus === v.campus && r.types.includes(v.vehicle_type))
    .sort(
      (a, b) =>
        Number(a.campus === "*") - Number(b.campus === "*") ||
        a.length_m - b.length_m ||
        a.name.localeCompare(b.name),
    );
}

/** Bãi xe này chạy tới được, trừ bãi đang đứng: bãi đích của chuyến đầu tiên (đi theo đường app
 *  vẽ), rồi bãi trong Cơ sở, rồi bãi Cơ sở khác. Máy giả lập tự nối tuyến trong khuôn viên với tuyến
 *  liên cơ sở. Cơ sở và bãi đang đứng tính theo vị trí thật của xe. */
export function bayTargets(
  routes: readonly SimRoute[],
  v: Pick<SimRow, "campus" | "vehicle_type" | "station_name" | "destination"> | undefined,
): string[] {
  const out: string[] = [];
  if (v?.destination && v.destination !== v.station_name) out.push(v.destination);
  for (const r of routesFor(routes, v)) {
    if (r.to_station !== v?.station_name && !out.includes(r.to_station)) out.push(r.to_station);
  }
  return out;
}

/** Thân yêu cầu cho một lần bấm. */
export function bodyFor(code: string, a: Action): ScenarioBody {
  switch (a.kind) {
    case "run":
      return { vehicle_code: code, scenario: "route", to_station: a.station };
    case "pace":
      return { vehicle_code: code, scenario: "pace", pace: a.on ? PACE_FAST : 1 };
    case "reset":
      return { vehicle_code: code, scenario: "reset" };
    case "incident":
      if (a.scenario === "battery_drop") {
        return { vehicle_code: code, scenario: "battery_drop", battery_pct: BATTERY_LOW };
      }
      if (a.scenario === "disconnect") {
        return { vehicle_code: code, scenario: "disconnect", seconds: DISCONNECT_S };
      }
      return { vehicle_code: code, scenario: a.scenario };
  }
}

/** So mã không phân biệt hoa thường, bỏ gạch nối: "n08" tìm ra "N-08". */
function codeKey(s: string) {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Xe đang có chuyến (máy chủ đã xếp trước) và xe còn lại, lọc theo mã. */
export function splitRows(rows: readonly SimRow[], query: string) {
  const q = codeKey(query);
  const hit = q ? rows.filter((r) => codeKey(r.code).includes(q)) : rows;
  return { inTrip: hit.filter((r) => r.in_trip), others: hit.filter((r) => !r.in_trip) };
}

/** Xe chọn sẵn khi chưa chọn: xe đang có chuyến đầu tiên, không có thì xe đầu danh sách. */
export function pickDefault(rows: readonly SimRow[]): SimRow | undefined {
  return rows.find((r) => r.in_trip) ?? rows[0];
}

/** Kịch bản đang chạy của xe, kể cả tua nhanh, không lặp. */
export function activeTags(v: Pick<SimRow, "active" | "pace">): string[] {
  const tags = [...new Set(v.active)];
  if (v.pace > 1 && !tags.includes("pace")) tags.push("pace");
  return tags;
}
