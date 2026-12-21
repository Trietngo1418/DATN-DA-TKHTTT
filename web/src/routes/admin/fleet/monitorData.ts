// Dữ liệu của hàng việc và dải số nổi trên bản đồ đội xe (story 5.7; EXPERIENCE.md K1, K2, K3).
// Audit 21/12 (quyết định 5B): "việc" là Cảnh báo và Báo hỏng; mọi con số việc trên web quản trị
// (chuông, thanh bên, khối việc, tab cơ sở) đếm bằng `jobCounts` trên cùng `/staff/work-queue`, cùng
// luật với `count_jobs` của backend. Số lớn duy nhất của khối việc là số việc quá hạn; K1, K2, cao
// điểm là dòng có chấm. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { MONITOR_TEXT as T, TOOLBAR_TEXT } from "@/copy/admin";
import { ALERT_KIND_TEXT } from "@/copy/alerts";
import { DAMAGE_SEVERITY_TEXT } from "@/copy/damage";
import type { CampusKey } from "@/map/campuses";
import type { StaffVehicle } from "./fleetData";

export type Strip = components["schemas"]["StripOut"];
export type WorkItem = components["schemas"]["WorkItemOut"];

/** Mốc K2 khớp `reports/monitor.py`: trong cao điểm vàng từ 30, đỏ từ 60 phút; ngoài cao điểm 120. */
export const K2_PEAK = { warn: 30, alert: 60 } as const;
export const K2_OFF_PEAK = 120;

/** Trạng thái làm Xe không dùng được (K1), theo thứ tự nêu nguyên nhân. */
const UNUSABLE = ["low_battery", "maintenance", "offline"] as const;
type Unusable = (typeof UNUSABLE)[number];

/** Thời lượng: dưới 1 giờ theo phút, dưới 1 ngày theo giờ ("2 giờ 10"), từ 1 ngày chỉ ghi ngày
 *  ("6 ngày", không "147 giờ 16"). */
export function span(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return T.minutes(m);
  if (m < 24 * 60) return T.hours(Math.floor(m / 60), m % 60);
  return T.days(Math.floor(m / (24 * 60)));
}

export type Tone = "alert" | "warn";
export type Target =
  | { kind: "vehicles"; status: Unusable }
  | { kind: "station"; id: string; campus: CampusKey }
  | { kind: "vehicle"; id: string }
  | { kind: "trip"; id: string }
  | { kind: "campus"; campus: CampusKey };

export type StripLine = {
  key: string;
  tone: Tone;
  /** Câu đủ ý khi là dòng có chấm. */
  text: string;
  /** Khi là việc đầu: số lớn ("Thiếu 1 xe") và câu đi kèm. */
  figure: string;
  lead: string;
  target: Target;
};
export type StripView = {
  /** Dòng cần làm, đỏ trước vàng; dòng đầu lên số lớn; rỗng thì hiện câu yên tâm. */
  lines: StripLine[];
};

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

/** Chỗ xử lý của một việc: Cờ ở trang Chuyến (nút xét nằm đó), còn lại mở panel Xe. */
export function workTarget(i: Pick<WorkItem, "kind" | "id" | "vehicle_id">): Target {
  return i.kind === "violation"
    ? { kind: "trip", id: i.id }
    : { kind: "vehicle", id: i.vehicle_id };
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

/** Chip cuối dòng: chỉ việc đang có người xử lý. Quá hạn đã đỏ ở dòng phụ, "Mới" là mặc định nên
 *  không gắn chip (F-08, luật danh sách). */
export function workChip(i: Pick<WorkItem, "status">): string | null {
  return i.status === "in_progress" ? T.chip.working : null;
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

/** Cơ sở khác có việc quá hạn, theo thứ tự tab: lối "Sang Cơ sở A để xử lý" (F-10). */
export function overdueElsewhere(
  items: readonly WorkItem[],
  campus: CampusKey,
  order: readonly CampusKey[],
  campusOf?: ReadonlyMap<string, CampusKey>,
): [CampusKey, number][] {
  return order
    .filter((c) => c !== campus)
    .map((c) => [c, jobCounts(items, c, campusOf).overdue] as [CampusKey, number])
    .filter(([, n]) => n > 0);
}

/** Đầu khối việc: số lớn chỉ đếm việc quá hạn của Cơ sở đang xem (một việc thì ghi trễ bao lâu).
 *  Cơ sở này không có việc quá hạn thì không có số lớn, chỉ còn lối sang Cơ sở khác có việc quá hạn
 *  (F-10). `here`: việc của Cơ sở đang xem theo `jobsByLateness`. */
export function queueLead(
  here: readonly WorkItem[],
  elsewhere: readonly [CampusKey, number][],
  now: number,
): { figure: string | null; elsewhere: CampusKey[] } {
  const overdue = here.filter((i) => i.overdue);
  const top = overdue[0];
  if (!top) return { figure: null, elsewhere: elsewhere.map(([c]) => c) };
  const figure =
    overdue.length === 1
      ? T.leadLate(span(lateMinutes(top, now) ?? 0))
      : T.leadOverdue(overdue.length);
  return { figure, elsewhere: [] };
}

/** Dòng có chấm dưới hàng việc: K1 của Cơ sở đang xem, K2 bãi hết xe lâu nhất toàn hệ thống. Việc
 *  quá hạn không nằm ở đây: đó là số lớn của khối việc. `vehicles`: mọi Xe. */
export function stripView(
  strip: Strip,
  campus: CampusKey,
  vehicles: readonly Pick<StaffVehicle, "id" | "status" | "campus">[],
): StripView {
  const lines: StripLine[] = [];
  const here = vehicles.filter((v) => v.campus === campus);

  const k1 = strip.k1.find((k) => k.campus === campus);
  if (k1 && k1.total > 0) {
    const gap = k1.need - k1.usable;
    if (gap > 0) {
      const counts = UNUSABLE.map((s) => [s, here.filter((v) => v.status === s).length] as const);
      const [worst, n] = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
      const cause = n > 0 ? T.cause[worst] : null;
      const text = T.short(gap, cause);
      lines.push({
        key: "k1",
        tone: k1.red ? "alert" : "warn",
        text,
        figure: T.leadShort(gap),
        lead: T.leadShortLine(k1.usable, k1.need, cause),
        target: { kind: "vehicles", status: worst },
      });
    }
  }

  const k2 = strip.k2;
  if (k2) {
    const more = strip.empty_stations > 1 ? ` · ${T.emptyMore(strip.empty_stations - 1)}` : "";
    const target: Target = { kind: "station", id: k2.station_id, campus: k2.campus };
    const name =
      k2.campus === campus ? k2.station_name : T.elsewhere(k2.station_name, campusLabel(k2.campus));
    const alertAt = strip.in_peak ? K2_PEAK.alert : K2_OFF_PEAK;
    if (k2.level === "alert" && k2.minutes !== null) {
      lines.push({
        key: "k2",
        tone: "alert",
        text: T.emptyLate(name, span(k2.minutes)) + more,
        figure: T.leadEmpty(span(k2.minutes)),
        lead: T.leadEmptyLate(name, strip.empty_stations - 1),
        target,
      });
    } else if (k2.level === "warn" && k2.minutes !== null) {
      lines.push({
        key: "k2",
        tone: "warn",
        text: T.emptySoon(name, span(k2.minutes), span(alertAt - k2.minutes)) + more,
        figure: T.leadEmpty(span(k2.minutes)),
        lead: T.leadEmptySoon(name, span(alertAt - k2.minutes), strip.empty_stations - 1),
        target,
      });
    }
  }

  // Đỏ trước vàng; cùng màu thì giữ thứ tự K1, K2.
  lines.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "alert" ? -1 : 1));
  return { lines };
}

export const campusLabel = (c: string) => TOOLBAR_TEXT.campusName(c);
