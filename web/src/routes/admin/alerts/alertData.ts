// Dữ liệu màn Cảnh báo (QT-03), thông báo nổi (QT-04) và nhãn trong cảnh 3D: bộ lọc trên URL, câu
// "mã xe + việc", bước kế tiếp theo người đang đăng nhập. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { ALERT_KIND_TEXT, ALERT_TEXT as T } from "@/copy/alerts";

export type Alert = components["schemas"]["AlertOut"];
export type AlertKind = components["schemas"]["AlertKind"];
export type AlertStatus = components["schemas"]["AlertStatus"];
export type AlertEvent = components["schemas"]["AlertEvent"];

export const ALERT_KINDS: readonly AlertKind[] = [
  "moving_without_trip",
  "out_of_zone",
  "offline",
  "low_battery",
  "fall",
  "odd_route",
  "odd_battery_drain",
];

export const ALERT_PAGE_SIZE = 50;

export type Show = "open" | "resolved" | "all";
export type AlertFilter = { show: Show; kind: AlertKind | ""; vehicle: string; page: number };

const SHOWS: readonly Show[] = ["open", "resolved", "all"];

export function readFilter(params: URLSearchParams): AlertFilter {
  const show = params.get("show") as Show | null;
  const kind = params.get("kind") as AlertKind | null;
  const page = Number(params.get("page"));
  return {
    show: show && SHOWS.includes(show) ? show : "open",
    kind: kind && ALERT_KINDS.includes(kind) ? kind : "",
    vehicle: params.get("vehicle") ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilter(f: AlertFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.show !== "open") p.set("show", f.show);
  if (f.kind) p.set("kind", f.kind);
  if (f.vehicle) p.set("vehicle", f.vehicle);
  if (f.page > 1) p.set("page", String(f.page));
  return p;
}

/** Tham số `GET /staff/alerts` theo bộ lọc. "Chưa xử lý" là mới cộng đang xử lý. */
export function alertQuery(f: AlertFilter) {
  const status: AlertStatus[] | undefined =
    f.show === "open" ? ["new", "in_progress"] : f.show === "resolved" ? ["resolved"] : undefined;
  return {
    ...(status ? { status } : {}),
    ...(f.kind ? { kind: [f.kind] } : {}),
    ...(f.vehicle ? { vehicle_id: f.vehicle } : {}),
    page: f.page,
    page_size: ALERT_PAGE_SIZE,
  };
}

/** Việc của Cảnh báo: pin yếu thì kèm số pin lúc phát hiện ("pin 18%"). */
export function alertWhat(a: Pick<Alert, "kind" | "detail">): string {
  const pct = a.detail?.battery_pct;
  if (a.kind === "low_battery" && typeof pct === "number" && Number.isFinite(pct)) {
    return T.battery(Math.round(pct));
  }
  return ALERT_KIND_TEXT[a.kind];
}

/** "N-08 chạy khi không có chuyến". */
export function alertLine(a: Pick<Alert, "kind" | "detail" | "vehicle_code">): string {
  return `${a.vehicle_code} ${alertWhat(a)}`;
}

export type NextStep = "claim" | "resolve" | "other" | "done";

export type NextStepOrClose = NextStep | "close";

/** Nút của dòng: mới thì Nhận việc, trừ khi điều kiện đã hết (nhóm "Có thể đóng"): khi đó "Đã xử
 *  lý" nhận và đóng một lần; mình đang xử lý thì Đã xử lý; người khác nhận thì chỉ đọc. */
export function nextStep(
  a: Pick<Alert, "status" | "assignee_id"> & Partial<Pick<Alert, "cleared_at">>,
  me: string | null,
): NextStepOrClose {
  if (a.status === "resolved") return "done";
  if (a.status === "new") return a.cleared_at ? "close" : "claim";
  return me && a.assignee_id === me ? "resolve" : "other";
}

/** Tông chip trạng thái: đỏ chỉ khi việc trễ thật (`late`: cờ quá hạn của hàng việc, cùng hạn K3
 *  với bản đồ). Cảnh báo mới còn trong hạn, hay đã hết điều kiện, dùng màu trung tính. */
export function alertTone(
  a: Pick<Alert, "status" | "cleared_at">,
  late: boolean,
): "overdue" | "warning" | "default" {
  if (a.status === "new") return late && !a.cleared_at ? "overdue" : "default";
  return a.status === "in_progress" ? "warning" : "default";
}

/** Số phút từ lúc mở tới `now`, không âm. */
export function ageMinutes(openedAt: string, now: number): number {
  return Math.max(0, Math.floor((now - Date.parse(openedAt)) / 60_000));
}

export function isOpen(a: Pick<Alert, "status">): boolean {
  return a.status !== "resolved";
}

/** Số Cảnh báo mới (chưa ai nhận) mà điều kiện còn đó: số đỏ trên chuông và mục Cảnh báo. */
export function unclaimedCount(items: readonly Pick<Alert, "status" | "cleared_at">[]): number {
  return items.filter((a) => a.status === "new" && !a.cleared_at).length;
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
