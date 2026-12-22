// "Việc cần làm" (22/12): đổi một việc của API thành câu đọc được (xe bị gì, ai báo, trễ bao lâu), tên
// nút của bước kế tiếp, nơi mở khi bấm cả dòng, bộ lọc tab "Đã xong" trên URL. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { ALERT_KIND_TEXT } from "@/copy/alerts";
import { PART_TEXT, JOBS_TEXT as T } from "@/copy/jobs";
import { formatDate, formatWalkDistance } from "@/lib/format";
import type { TagTone } from "@/lib/stateTag";
import { ALERT_KINDS, ageMinutes, alertWhat, roughAge, roughSpan } from "../alerts/alertData";
import { ADMIN_PATHS } from "../nav";
import { tripPath } from "../trips/tripData";

export type Job = components["schemas"]["JobOut"];
export type DoneJob = components["schemas"]["DoneJobOut"];
type DamageCategory = components["schemas"]["DamageCategory"];
type AlertKind = components["schemas"]["AlertKind"];

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "phanh", "phanh và lốp"; loại "khác" không có tên nên bỏ qua. */
export function partList(categories: readonly DamageCategory[]): string {
  const names = [...new Set(categories)].map((c) => PART_TEXT[c]).filter(Boolean);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`
    : (names[0] ?? "");
}

/** Xe hỏng gì: "Hỏng phanh và lốp", "Gãy vỡ", "Có báo hỏng". */
export function faultText(categories: readonly DamageCategory[]): string {
  const parts = partList(categories.filter((c) => c !== "broken"));
  const cracked = categories.includes("broken") ? PART_TEXT.broken : "";
  const text = [parts ? T.broken(parts) : "", cracked].filter(Boolean).join(", ");
  return text ? capital(text) : T.reported;
}

function ago(at: string, now: number): string {
  const m = ageMinutes(at, now);
  return m < 1 ? T.justNow : T.ago(roughAge(m));
}

export type JobText = {
  what: string;
  /** Phần đáng lo của câu, nhãn đỏ đặc. */
  hot: string | null;
  /** Cụm trong `what` mang nhãn màu tình trạng. */
  tag: { text: string; tone: TagTone } | null;
  meta: string[];
  late: string | null;
};

/** Xe hết phiếu hỏng mà vẫn ngừng cho thuê, không ai đang kiểm: phải có người cho thuê lại. */
export const isWaiting = (j: Pick<Job, "kind" | "reports" | "checking" | "todo">): boolean =>
  j.kind === "repair" && !j.todo && !j.reports.length && !j.checking;

/** Việc cần người bấm: chưa ai làm, hoặc xe chờ cho thuê lại. Thanh bên, chuông và trang cùng đếm. */
export const needsHand = (j: Pick<Job, "kind" | "reports" | "checking" | "todo">): boolean =>
  j.todo || isWaiting(j);

/** Việc người đang đăng nhập đã nhận mà chưa xong. */
export const isMine = (
  j: Pick<Job, "kind" | "reports" | "checking" | "todo" | "assignee_id">,
  me: string | null,
): boolean => !!me && j.assignee_id === me && !needsHand(j);

const SEPARATE = new Set<string>(["moving_without_trip", "out_of_zone"]);

export function jobText(j: Job, me: string | null, now: number): JobText {
  const out: JobText = { what: "", hot: null, tag: null, meta: [], late: null };
  const who = j.assignee_id && j.assignee_id === me ? T.you : (j.assignee_name ?? T.staff);
  if (j.kind === "repair") {
    const categories = j.reports.map((r) => r.category);
    if (j.todo) {
      const minor = j.reports.every((r) => r.severity === "minor");
      const fault = faultText(categories);
      // Mức nhẹ vẫn cho thuê là đúng luật (FR-26) nên không tô đỏ.
      if (j.vehicle_status === "in_trip") out.hot = T.inTrip;
      else if (!minor && j.vehicle_status !== "maintenance") out.hot = T.stillRented;
      out.what = out.hot ? `${fault},` : minor ? `${fault}, ${T.minor}` : fault;
      const first = j.reports[0];
      if (first) out.meta.push(T.reportedBy(first.reporter_name ?? T.someone, ago(j.since, now)));
      if (j.station_name) out.meta.push(j.station_name);
      return out;
    }
    out.what = j.reports.length
      ? T.repairing(partList(categories))
      : j.checking
        ? T.checking
        : T.noReport;
    if (j.reports.length) out.tag = { text: T.repairing(""), tone: "fix" };
    else if (j.checking) out.tag = { text: T.checking, tone: "fix" };
    out.meta.push(
      (j.reports.length || j.checking) && j.assignee_id
        ? T.takenBy(who, ago(j.since, now))
        : T.stoppedSince(formatDate(j.since).slice(0, 5)),
    );
    if (j.due_at && Date.parse(j.due_at) < now)
      out.late = T.late(roughAge(ageMinutes(j.due_at, now)));
    return out;
  }

  const kind = j.alert_kind ?? "offline";
  const taken = T.takenBy(who, ago(j.since, now));
  if (kind === "low_battery") {
    const pct = Math.round(j.battery_pct);
    out.what = j.todo ? T.battery(pct) : T.charging(pct);
    out.tag = j.todo ? { text: `${pct}%`, tone: "low" } : { text: T.chargingTag, tone: "charge" };
    if (!j.todo) out.meta.push(taken, T.autoCharge);
    else if (j.station_name) out.meta.push(j.station_name);
    return out;
  }
  if (kind === "long_trip") {
    out.what = T.notReturned;
    out.hot = roughSpan(ageMinutes(j.trip?.started_at ?? j.since, now));
    if (j.todo) {
      if (j.trip)
        out.meta.push(
          j.trip.renter_name ?? T.someone,
          T.moved(formatWalkDistance(j.trip.actual_m)),
        );
      if (j.station_name) out.meta.push(j.station_name);
    } else out.meta.push(T.remindedBy(who, ago(j.since, now)), T.autoReturn);
    return out;
  }
  const name =
    kind === "offline" && j.alert_detail?.in_trip === true
      ? T.offlineInTrip
      : capital(ALERT_KIND_TEXT[kind]);
  if (SEPARATE.has(kind)) out.hot = name;
  else out.what = name;
  if (j.todo) {
    out.meta.push(T.since(ago(j.since, now)));
    if (j.trip?.renter_name) out.meta.push(j.trip.renter_name);
    if (j.station_name) out.meta.push(j.station_name);
    out.meta[0] = capital(out.meta[0]);
  } else out.meta.push(taken);
  return out;
}

/** Tên nút của bước kế tiếp. */
export function stepLabel(j: Pick<Job, "action" | "reports" | "alert_kind">): string {
  if (j.action === "finish_repair" && !j.reports.length) return T.step.release;
  if (j.action === "done" && j.alert_kind === "low_battery") return T.step.charged;
  return T.step[j.action];
}

/** Ai bấm được bước này: xe hỏng cần quyền xử lý báo hỏng và điều xe; Cảnh báo đang làm thì chỉ người
 *  đã nhận mới đóng (UC30). */
export function canStep(
  j: Pick<Job, "action" | "assignee_id">,
  perms: ReadonlySet<string>,
  me: string | null,
): boolean {
  if (j.action === "send_repair" || j.action === "finish_repair")
    return perms.has("damage.handle") && perms.has("fleet.command");
  if (!perms.has("alert.handle")) return false;
  return j.action !== "done" || (!!me && j.assignee_id === me);
}

/** Tên những người khác đang giữ phiếu hay đang kiểm xe này: bấm xong thay họ thì phải xác nhận. */
export function otherHolders(
  j: Pick<Job, "action" | "reports" | "checking" | "assignee_id" | "assignee_name">,
  me: string | null,
): string[] {
  if (j.action !== "finish_repair") return [];
  const held = j.checking ? [j] : j.reports;
  const names = held
    .filter((h) => h.assignee_id && h.assignee_id !== me)
    .map((h) => h.assignee_name ?? T.staff);
  return [...new Set(names)];
}

/** Máy chủ chỉ ngừng cho thuê xe giữa chuyến khi hỏng nặng; còn lại phải chờ trả xe. */
export function waitsForTrip(
  j: Pick<Job, "action" | "vehicle_status" | "reports">,
  severity?: string | null,
): boolean {
  return (
    j.action === "send_repair" &&
    j.vehicle_status === "in_trip" &&
    severity !== "major" &&
    !j.reports.some((r) => r.severity === "major")
  );
}

export const mapPath = (vehicleId: string) => `${ADMIN_PATHS.fleetMap}?xe=${vehicleId}`;
export const reportPath = (id: string) => `${ADMIN_PATHS.jobs}?phieu=${id}`;

/** Phiếu kiểm của một xe đang được đưa đi kiểm. */
export const checkPath = (vehicleId: string) => `${ADMIN_PATHS.jobs}?kiem=${vehicleId}`;

export const carPath = (vehicleId: string) => `${ADMIN_PATHS.vehicles}?xe=${vehicleId}`;

/** Bấm cả dòng: xe hỏng mở phiếu hỏng, xe đang kiểm mở phiếu kiểm, quên trả xe mở chuyến, việc của
 *  chính chiếc xe (sạc, chờ cho thuê) mở xe ở Danh sách xe; chỉ việc cần biết xe đang ở đâu mới mở bản đồ. */
export function jobPath(
  j: Pick<Job, "kind" | "reports" | "alert_kind" | "trip" | "vehicle_id" | "checking">,
): string {
  if (j.kind === "repair" && j.reports[0]) return reportPath(j.reports[0].id);
  if (j.checking) return checkPath(j.vehicle_id);
  if (j.alert_kind === "long_trip" && j.trip) return tripPath(j.trip.id);
  return j.kind === "repair" || j.alert_kind === "low_battery"
    ? carPath(j.vehicle_id)
    : mapPath(j.vehicle_id);
}

// --- Tab "Đã xong" -------------------------------------------------------------------------------

export type DoneKind = AlertKind | "damage" | "inspection";
export const DONE_KINDS: readonly DoneKind[] = ["damage", "inspection", ...ALERT_KINDS];

export function doneKindText(k: DoneKind): string {
  if (k === "damage") return T.damageKind;
  return k === "inspection" ? T.checkKind : capital(ALERT_KIND_TEXT[k]);
}

export function doneText(d: Pick<DoneJob, "kind" | "category" | "detail">): string {
  if (d.kind === "inspection")
    return typeof d.detail.note === "string" ? T.checkedNote(d.detail.note) : T.checked;
  return d.kind === "damage"
    ? faultText(d.category ? [d.category] : [])
    : capital(alertWhat({ kind: d.kind, detail: d.detail }));
}

export type JobFilter = { done: boolean; kind: DoneKind | ""; vehicle: string; page: number };

export function readFilter(params: URLSearchParams): JobFilter {
  const kind = params.get("loai") as DoneKind | null;
  const page = Number(params.get("trang"));
  return {
    done: params.get("xem") === "da-xong",
    kind: kind && DONE_KINDS.includes(kind) ? kind : "",
    vehicle: params.get("xe") ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeFilter(f: JobFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (!f.done) return p;
  p.set("xem", "da-xong");
  if (f.kind) p.set("loai", f.kind);
  if (f.vehicle) p.set("xe", f.vehicle);
  if (f.page > 1) p.set("trang", String(f.page));
  return p;
}
