// Dữ liệu việc cần làm trên bản đồ đội xe (story 5.7; K3). Audit 21/12 (quyết định 5B): "việc" là Cảnh
// báo và Báo hỏng; mọi con số việc trên web quản trị (chuông, thanh bên, tab cơ sở) đếm bằng `jobCounts`
// trên cùng `/staff/work-queue`, cùng luật với `count_jobs` của backend. Bãi thiếu xe và cách chia nhóm
// việc nằm ở `boardData`. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { MONITOR_TEXT as T, TOOLBAR_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT } from "@/copy/alerts";
import { DAMAGE_SEVERITY_TEXT } from "@/copy/damage";
import type { CampusKey } from "@/map/campuses";

export type WorkItem = components["schemas"]["WorkItemOut"];

/** Thời lượng: dưới 1 giờ theo phút, dưới 1 ngày theo giờ ("2 giờ 10"), từ 1 ngày chỉ ghi ngày
 *  ("6 ngày", không "147 giờ 16"). */
export function span(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return T.minutes(m);
  if (m < 24 * 60) return T.hours(Math.floor(m / 60), m % 60);
  return T.days(Math.floor(m / (24 * 60)));
}

/** Việc của một dòng hàng việc: "N-21 mất kết nối", "E-03 báo hỏng nặng", "Ảnh trả xe N-05 chờ xét". */
export function workWhat(i: Pick<WorkItem, "kind" | "subtype" | "vehicle_code">): string {
  if (i.kind === "alert") {
    const what = ALERT_KIND_TEXT[i.subtype as keyof typeof ALERT_KIND_TEXT];
    return what ? `${i.vehicle_code} ${what}` : i.vehicle_code;
  }
  if (i.kind === "damage") {
    const sev = DAMAGE_SEVERITY_TEXT[i.subtype as keyof typeof DAMAGE_SEVERITY_TEXT];
    return T.damage(i.vehicle_code, (sev ?? "").toLowerCase());
  }
  return T.photo(i.vehicle_code);
}

/** Số phút đã quá hạn (dương) hoặc còn lại tới hạn (âm); null khi việc không có hạn. */
export function lateMinutes(i: Pick<WorkItem, "deadline_at">, now: number): number | null {
  if (!i.deadline_at) return null;
  return Math.floor((now - new Date(i.deadline_at).getTime()) / 60_000);
}

/** Cảnh báo mà điều kiện đã hết (xe đã dựng lại, đã về vùng): backend không tính quá hạn dù hạn
 *  nhận đã qua (`monitor._item`, `cleared`). Việc này chỉ còn chờ người đóng: không tô đỏ, xếp
 *  cuối, không giao nút "Nhận việc". */
export function isCleared(
  i: Pick<WorkItem, "kind" | "overdue" | "deadline_at">,
  now: number,
): boolean {
  const late = lateMinutes(i, now);
  return i.kind === "alert" && !i.overdue && late !== null && late > 0;
}

/** Dòng phụ: "Bãi quảng trường · chờ 2 giờ 10 · nhận trong 3 phút · Hùng". Việc quá hạn (theo cờ
 *  `overdue` của API) thì phần trễ đứng riêng ở đầu dòng và bỏ tuổi việc (một con số thời gian mỗi
 *  dòng). Cảnh báo đã hết điều kiện chỉ ghi tuổi việc. */
export function workDetail(
  i: Pick<
    WorkItem,
    "station_name" | "age_minutes" | "deadline_at" | "status" | "assignee_name" | "overdue"
  >,
  now: number,
): { text: string; late: string | null } {
  const parts: string[] = [];
  if (i.station_name) parts.push(i.station_name);
  const late = lateMinutes(i, now);
  let lateText: string | null = null;
  if (i.overdue && late !== null && late > 0) lateText = T.late(span(late));
  else {
    parts.push(T.wait(span(i.age_minutes)));
    if (late !== null && late <= 0)
      parts.push(i.status === "new" ? T.claimIn(span(-late)) : T.left(span(-late)));
  }
  if (i.assignee_name) parts.push(i.assignee_name);
  return { text: parts.join(" · "), late: lateText };
}

/** Việc đếm và hiện trên bản đồ: Cảnh báo và Báo hỏng. Cờ chờ xét nằm ở trang Chuyến. */
export function isJob(i: Pick<WorkItem, "kind">): boolean {
  return i.kind === "alert" || i.kind === "damage";
}

/** Cơ sở của việc: trường `campus` của API; API cũ chưa có thì tra theo Xe của đội xe. */
export function itemCampus(
  i: Pick<WorkItem, "vehicle_id"> & { campus?: string | null },
  campusOf?: ReadonlyMap<string, CampusKey>,
): CampusKey | null {
  return (i.campus as CampusKey | null | undefined) ?? campusOf?.get(i.vehicle_id) ?? null;
}

export type JobCounts = { alerts: number; damage: number; overdue: number; total: number };

/** Hàm đếm việc duy nhất của web quản trị: toàn hệ thống (`campus` bỏ trống) hay một Cơ sở. */
export function jobCounts(
  items: readonly WorkItem[],
  campus?: CampusKey | null,
  campusOf?: ReadonlyMap<string, CampusKey>,
): JobCounts {
  const out: JobCounts = { alerts: 0, damage: 0, overdue: 0, total: 0 };
  for (const i of items) {
    if (!isJob(i)) continue;
    if (campus && itemCampus(i, campusOf) !== campus) continue;
    out.total += 1;
    if (i.kind === "alert") out.alerts += 1;
    else out.damage += 1;
    if (i.overdue) out.overdue += 1;
  }
  return out;
}

/** Việc của một Cơ sở theo độ trễ: quá hạn lâu nhất trước, rồi việc gấp, rồi theo thứ tự của API;
 *  cảnh báo đã hết điều kiện xếp cuối. */
export function jobsByLateness(
  items: readonly WorkItem[],
  campus: CampusKey,
  now: number,
  campusOf?: ReadonlyMap<string, CampusKey>,
): WorkItem[] {
  const here = items.filter((i) => isJob(i) && itemCampus(i, campusOf) === campus);
  const rank = (i: WorkItem) => (i.overdue ? 0 : i.urgent ? 1 : isCleared(i, now) ? 3 : 2);
  return here
    .map((i, k) => ({ i, k, late: i.overdue ? (lateMinutes(i, now) ?? 0) : 0 }))
    .sort((a, b) => rank(a.i) - rank(b.i) || b.late - a.late || a.k - b.k)
    .map((x) => x.i);
}

export const campusLabel = (c: string) => TOOLBAR_TEXT.campusName(c);
