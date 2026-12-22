// Dữ liệu Cảnh báo dùng chung: thông báo nổi (QT-04), nhãn trong cảnh 3D, cách ghi tuổi việc. Danh sách
// việc nằm ở `jobs/`. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { MONITOR_TEXT as M } from "@/copy/admin";
import { ALERT_KIND_TEXT, ALERT_TEXT as T } from "@/copy/alerts";

export type Alert = components["schemas"]["AlertOut"];
export type AlertKind = components["schemas"]["AlertKind"];
export type AlertStatus = components["schemas"]["AlertStatus"];
export type AlertEvent = components["schemas"]["AlertEvent"];

export const ALERT_KINDS: readonly AlertKind[] = [
  "moving_without_trip",
  "out_of_zone",
  "long_trip",
  "offline",
  "low_battery",
  "fall",
  "odd_route",
  "odd_battery_drain",
];

/** Việc của Cảnh báo: pin yếu thì kèm số pin lúc phát hiện ("pin 18%"). */
export function alertWhat(a: Pick<Alert, "kind" | "detail">): string {
  const pct = a.detail?.battery_pct;
  if (a.kind === "low_battery" && typeof pct === "number" && Number.isFinite(pct)) {
    return T.battery(Math.round(pct));
  }
  return ALERT_KIND_TEXT[a.kind];
}

/** Số phút từ lúc mở tới `now`, không âm. */
export function ageMinutes(openedAt: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(openedAt)) / 60_000));
}

function isOpen(a: Pick<Alert, "status">): boolean {
  return a.status !== "resolved";
}

/** Cảnh báo đang mở mới nhất của từng Xe (nhãn trong cảnh 3D chỉ ghi một việc mỗi Xe). */
export function latestByVehicle<A extends Pick<Alert, "vehicle_id" | "opened_at" | "status">>(
  items: readonly A[],
): Map<string, A> {
  const out = new Map<string, A>();
  for (const a of items) {
    if (!isOpen(a)) continue;
    const prev = out.get(a.vehicle_id);
    if (!prev || Date.parse(a.opened_at) > Date.parse(prev.opened_at)) out.set(a.vehicle_id, a);
  }
  return out;
}

/** Khoảng thời gian đọc lướt: từ 3 giờ bỏ số phút, từ 2 ngày ghi ngày ("15 giờ", "7 ngày"). */
export function roughSpan(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  if (m < 60) return M.minutes(m);
  if (m < 180) return M.hours(Math.floor(m / 60), m % 60);
  if (m < 48 * 60) return M.hours(Math.floor(m / 60), 0);
  return M.days(Math.floor(m / (24 * 60)));
}

/** Tuổi của Cảnh báo, chỉ một đơn vị để đứng trước chữ "trước": "3 giờ", "7 ngày". */
export function roughAge(minutes: number): string {
  const m = Math.max(1, Math.floor(minutes));
  if (m < 60) return M.minutes(m);
  if (m < 24 * 60) return M.hours(Math.floor(m / 60), 0);
  return M.days(Math.floor(m / (24 * 60)));
}
