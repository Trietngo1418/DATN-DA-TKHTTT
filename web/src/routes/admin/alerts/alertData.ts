// Dữ liệu màn Cảnh báo (QT-03), thông báo nổi (QT-04) và nhãn trong cảnh 3D: bộ lọc trên URL, câu
// "mã xe + việc", bước kế tiếp theo người đang đăng nhập. Hàm thuần, có test.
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

export const ALERT_PAGE_SIZE = 50;

export type Show = "open" | "resolved";
export type AlertFilter = { show: Show; kind: AlertKind | ""; vehicle: string; page: number };

export function readFilter(params: URLSearchParams): AlertFilter {
  const kind = params.get("kind") as AlertKind | null;
  const page = Number(params.get("page"));
  return {
    show: params.get("show") === "resolved" ? "resolved" : "open",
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

/** Tham số `GET /staff/alerts` theo bộ lọc. "Cần xử lý" là mới cộng đang xử lý. */
export function alertQuery(f: AlertFilter) {
  const status: AlertStatus[] = f.show === "open" ? ["new", "in_progress"] : ["resolved"];
  return {
    status,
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

// --- Tab "Cần xử lý": xếp theo việc phải làm (audit 22/12) ---------------------------------------

export type AlertBoard = {
  /** Việc gấp nhất, đứng đầu trang kèm số liệu. Chỉ còn xe pin yếu thì không có. */
  lead: Alert | null;
  /** Việc khác chưa ai nhận hoặc mình đang làm, gấp trước. */
  rest: Alert[];
  /** Xe pin yếu gom theo bãi, pin thấp trước. */
  charge: { place: string | null; items: Alert[] }[];
  /** Điều kiện đã hết, chỉ chờ đóng. */
  closeable: Alert[];
  /** Đang có người làm. */
  doing: Alert[];
};

const SEVERITY_RANK: Record<Alert["severity"], number> = { high: 0, medium: 1, low: 2 };

/** Pin lúc phát hiện gần nhất, không có thì null. */
export function batteryOf(a: Pick<Alert, "detail">): number | null {
  const pct = a.detail?.battery_pct;
  return typeof pct === "number" && Number.isFinite(pct) ? Math.round(pct) : null;
}

/** Mất kết nối mà chuyến chưa kết thúc: cước vẫn chạy. */
export function offlineInTrip(a: Pick<Alert, "kind" | "detail">): boolean {
  return a.kind === "offline" && a.detail?.in_trip === true;
}

/** Cước đang chạy mà có chuyện: chuyến mở quá lâu, hoặc mất kết nối giữa chuyến. */
export function tripTrouble(a: Pick<Alert, "kind" | "detail">): boolean {
  return a.kind === "long_trip" || offlineInTrip(a);
}

/** Tên việc ghi trên tab Cảnh báo: "A-02 chưa trả sau 15 giờ", "N-08 chạy khi không có chuyến". */
export function alertHeadline(
  a: Pick<Alert, "kind" | "detail" | "vehicle_code">,
  now: number,
): string {
  if (offlineInTrip(a)) return T.offlineInTrip(a.vehicle_code);
  const started = a.detail?.started_at;
  if (a.kind === "long_trip" && typeof started === "string" && !Number.isNaN(Date.parse(started))) {
    return T.longTrip(a.vehicle_code, roughSpan(ageMinutes(started, now)));
  }
  return alertLine(a);
}

/** Chia Cảnh báo đang mở thành các nhóm việc. `placeOf` trả tên bãi của Xe. */
export function alertBoard(
  items: readonly Alert[],
  me: string | null,
  placeOf: (vehicleId: string) => string | null,
): AlertBoard {
  const out: AlertBoard = { lead: null, rest: [], charge: [], closeable: [], doing: [] };
  const urgent: Alert[] = [];
  for (const a of items) {
    if (!isOpen(a)) continue;
    const mine = a.status === "in_progress" && !!me && a.assignee_id === me;
    if (a.cleared_at && (a.status === "new" || mine)) out.closeable.push(a);
    else if (a.status === "in_progress" && (!mine || a.kind === "low_battery")) out.doing.push(a);
    else if (a.kind === "low_battery") {
      const place = placeOf(a.vehicle_id);
      const g = out.charge.find((c) => c.place === place);
      if (g) g.items.push(a);
      else out.charge.push({ place, items: [a] });
    } else urgent.push(a);
  }
  // Cước đang chạy trước, rồi mức của luật, việc chưa ai nhận trước việc mình đang làm, cũ trước.
  urgent.sort(
    (a, b) =>
      Number(tripTrouble(b)) - Number(tripTrouble(a)) ||
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      Number(a.status !== "new") - Number(b.status !== "new") ||
      Date.parse(a.opened_at) - Date.parse(b.opened_at),
  );
  out.lead = urgent[0] ?? null;
  out.rest = urgent.slice(1);
  for (const c of out.charge) c.items.sort((a, b) => (batteryOf(a) ?? 101) - (batteryOf(b) ?? 101));
  out.charge.sort((a, b) => b.items.length - a.items.length);
  return out;
}

/** Chuyến từ 1 giờ mà trung bình chưa tới 1 km mỗi giờ: nhiều khả năng quên trả xe. */
export function looksForgotten(minutes: number, meters: number): boolean {
  return minutes >= 60 && meters / (minutes / 60) < 1000;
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
