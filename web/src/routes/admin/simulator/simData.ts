// Hàm thuần của màn điều khiển máy giả lập (QT-30, story 5.12): danh sách kịch bản, tuyến hợp với
// xe, kiểm tham số, thân `POST /staff/sim/scenarios`. Có test.
import type { components } from "@/api/schema";

export type Scenario = components["schemas"]["Scenario"];
export type SimRoute = components["schemas"]["SimRouteOut"];
export type SimStatus = components["schemas"]["SimStatusOut"];
export type SimVehicle = components["schemas"]["VehicleRowOut"];
export type ScenarioBody = components["schemas"]["ScenarioIn"];

/** Bảy kịch bản của AD-30 theo thứ tự trên màn, rồi "về bình thường". */
export const SCENARIOS: readonly Scenario[] = [
  "route",
  "battery_drop",
  "hard_brake",
  "hard_accel",
  "fall",
  "disconnect",
  "move_without_trip",
  "reset",
];

export const BATTERY_DEFAULT = 15;
export const DISCONNECT_DEFAULT = 120;
export const DISCONNECT_MIN = 5;
export const DISCONNECT_MAX = 3600;

/** Kịch bản không dùng được cho xe này (xe đạp không có pin). */
export function blocked(scenario: Scenario, v: Pick<SimVehicle, "vehicle_type"> | undefined) {
  return scenario === "battery_drop" && v?.vehicle_type === "bike";
}

/** "Chạy theo tuyến" có mở cảnh báo xe chạy khi không có chuyến không: máy chủ bỏ qua xe đang trong
 *  chuyến và xe đang bảo trì (fleet/alerts.check_on_ingest), mọi xe khác chạy là bị báo. */
export function routeOpensAlert(v: Pick<SimVehicle, "status">) {
  return v.status !== "in_trip" && v.status !== "maintenance";
}

/** Tuyến xuất phát ở Cơ sở của xe và cho phép Loại xe đó; tuyến trong Cơ sở trước, ngắn trước. */
export function routesFor(
  routes: readonly SimRoute[],
  v: Pick<SimVehicle, "campus" | "vehicle_type"> | undefined,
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

export type Draft = {
  vehicleId: string;
  scenario: Scenario;
  route: string;
  battery: string;
  seconds: string;
};

export type DraftIssues = { vehicle?: true; battery?: true; seconds?: true };

function wholeIn(text: string, min: number, max: number): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

export function checkDraft(d: Draft): DraftIssues {
  const out: DraftIssues = {};
  if (!d.vehicleId) out.vehicle = true;
  if (d.scenario === "battery_drop" && d.battery.trim() && wholeIn(d.battery, 0, 100) === null) {
    out.battery = true;
  }
  if (
    d.scenario === "disconnect" &&
    d.seconds.trim() &&
    wholeIn(d.seconds, DISCONNECT_MIN, DISCONNECT_MAX) === null
  ) {
    out.seconds = true;
  }
  return out;
}

/** Thân yêu cầu; ô tham số bỏ trống thì để máy chủ dùng mặc định. */
export function bodyOf(d: Draft, code: string): ScenarioBody {
  const body: ScenarioBody = { vehicle_code: code, scenario: d.scenario };
  if (d.scenario === "route" && d.route) body.route = d.route;
  if (d.scenario === "battery_drop" && d.battery.trim()) {
    body.battery_pct = wholeIn(d.battery, 0, 100) ?? BATTERY_DEFAULT;
  }
  if (d.scenario === "disconnect" && d.seconds.trim()) {
    body.seconds = wholeIn(d.seconds, DISCONNECT_MIN, DISCONNECT_MAX) ?? DISCONNECT_DEFAULT;
  }
  return body;
}

/** Kịch bản đang có hiệu lực, xe có nhiều kịch bản trước, theo mã xe. */
export function activeRows(active: SimStatus["active"] | undefined): [string, string[]][] {
  return Object.entries(active ?? {})
    .filter(([, list]) => list.length > 0)
    .sort(([a, la], [b, lb]) => lb.length - la.length || a.localeCompare(b));
}
