// Dữ liệu của dải số và hàng việc nổi trên bản đồ đội xe (story 5.7; EXPERIENCE.md K1, K2, K3).
// Luật trình bày (14/12/2026): việc gấp nhất thành số lớn kèm một câu; việc khác là dòng có chấm, ghi
// thẳng phần chênh, nêu tên bãi hay xe tệ nhất và việc cần làm; số trong ngưỡng không ghi; không có
// gì thì một câu yên tâm. Hàm thuần, có test.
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

/** Thời lượng: dưới 1 giờ theo phút, dưới 2 ngày theo giờ ("2 giờ 10"), còn lại theo ngày. */
export function span(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return T.minutes(m);
  if (m < 48 * 60) return T.hours(Math.floor(m / 60), m % 60);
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

/** Dòng phụ: "Bãi quảng trường · chờ 2 giờ 10 · quá hạn 10 phút · Hùng". */
export function workDetail(
  i: Pick<WorkItem, "station_name" | "age_minutes" | "deadline_at" | "status" | "assignee_name">,
  now: number,
): { text: string; late: string | null } {
  const parts: string[] = [];
  if (i.station_name) parts.push(i.station_name);
  parts.push(T.wait(span(i.age_minutes)));
  const late = lateMinutes(i, now);
  let lateText: string | null = null;
  if (late !== null && late > 0) lateText = T.late(span(late));
  else if (late !== null)
    parts.push(i.status === "new" ? T.claimIn(span(-late)) : T.left(span(-late)));
  if (i.assignee_name) parts.push(i.assignee_name);
  return { text: parts.join(" · "), late: lateText };
}

export type Chip = { text: string; tone: "overdue" | "default" };

/** Chip cuối dòng: chỉ quá hạn và Xe chạy khi không có chuyến, ra khỏi vùng chưa ai nhận mới đỏ. */
export function workChip(i: Pick<WorkItem, "kind" | "status" | "overdue" | "urgent">): Chip {
  if (i.overdue) return { text: T.chip.overdue, tone: "overdue" };
  if (i.kind === "violation") return { text: T.chip.review, tone: "default" };
  if (i.status === "in_progress") return { text: T.chip.working, tone: "default" };
  return { text: T.chip.fresh, tone: i.urgent ? "overdue" : "default" };
}

/** Việc của Cơ sở đang xem (API không lọc), giữ thứ tự của API; số việc ở từng Cơ sở khác. */
export function splitByCampus(
  items: readonly WorkItem[],
  campusOf: ReadonlyMap<string, CampusKey>,
  campus: CampusKey,
): { here: WorkItem[]; others: [CampusKey, number][] } {
  const here: WorkItem[] = [];
  const others = new Map<CampusKey, number>();
  for (const i of items) {
    const c = campusOf.get(i.vehicle_id);
    if (!c) continue;
    if (c === campus) here.push(i);
    else others.set(c, (others.get(c) ?? 0) + 1);
  }
  return { here, others: [...others.entries()].sort(([a], [b]) => a.localeCompare(b)) };
}

/** Ba số của dải: K1 và việc quá hạn của Cơ sở đang xem (Cơ sở khác có việc quá hạn thì thêm một
 *  dòng chuyển sang), K2 bãi hết xe lâu nhất toàn hệ thống. `vehicles`: mọi Xe. */
export function stripView(
  strip: Strip,
  campus: CampusKey,
  vehicles: readonly Pick<StaffVehicle, "id" | "status" | "campus">[],
  items: readonly WorkItem[],
  now: number,
): StripView {
  const lines: StripLine[] = [];
  const here = vehicles.filter((v) => v.campus === campus);

  const k1 = strip.k1.find((k) => k.campus === campus);
  if (k1 && k1.total > 0) {
    const gap = k1.need - k1.usable;
    if (gap > 0) {
      const counts = UNUSABLE.map((s) => [s, here.filter((v) => v.status === s).length] as const);
      const [worst, n] = counts.reduce((a, b) => (b[1] > a[1] ? b : a));
      const text =
        n > 0
          ? `${T.short(gap, k1.usable, k1.total, k1.need)} · ${T.cause[worst](n)}`
          : T.short(gap, k1.usable, k1.total, k1.need);
      lines.push({
        key: "k1",
        tone: k1.red ? "alert" : "warn",
        text,
        figure: T.leadShort(gap),
        lead: T.leadShortLine(k1.usable, k1.total, k1.need, n > 0 ? T.cause[worst](n) : null),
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

  const { here: mine, others } = splitByCampus(
    items.filter((i) => i.overdue),
    new Map(vehicles.map((v) => [v.id, v.campus])),
    campus,
  );
  const overdue = mine
    .map((i) => ({ i, late: lateMinutes(i, now) ?? 0 }))
    .sort((a, b) => b.late - a.late);
  const top = overdue[0];
  if (top) {
    // Giữa câu thì viết thường chữ đầu của "Ảnh trả xe"; mã xe đứng đầu thì giữ nguyên.
    const what = workWhat(top.i);
    const inline = top.i.kind === "violation" ? what.charAt(0).toLowerCase() + what.slice(1) : what;
    lines.push({
      key: "overdue",
      tone: "alert",
      text:
        overdue.length === 1
          ? T.overdueOne(what, span(top.late))
          : T.overdueMany(overdue.length, inline, span(top.late)),
      figure: overdue.length === 1 ? T.leadLate(span(top.late)) : T.leadOverdue(overdue.length),
      lead:
        overdue.length === 1 ? T.leadOverdueOne(what) : T.leadOverdueMany(inline, span(top.late)),
      target: workTarget(top.i),
    });
  }
  for (const [c, n] of others) {
    lines.push({
      key: `overdue-${c}`,
      tone: "alert",
      text: T.overdueElsewhere(campusLabel(c), n),
      figure: T.leadOverdue(n),
      lead: T.leadElsewhere(campusLabel(c)),
      target: { kind: "campus", campus: c },
    });
  }

  // Đỏ trước vàng; cùng màu thì giữ thứ tự K1, K2, việc quá hạn.
  lines.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "alert" ? -1 : 1));
  return { lines };
}

export const campusLabel = (c: string) => TOOLBAR_TEXT.campusName(c);
