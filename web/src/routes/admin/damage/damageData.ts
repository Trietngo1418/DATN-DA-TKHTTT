// Logic thuần của màn Báo hỏng (QT-09, QT-10): bộ lọc trên URL, mã phiếu ngắn, quá hạn, việc tiếp theo
// của người đang xem, thân PATCH từ bản nháp, đọc lịch sử sửa. Không gọi mạng, có test.
import type { components } from "@/api/schema";
import { DAMAGE_CATEGORY_TEXT, DAMAGE_SEVERITY_TEXT, DAMAGE_TEXT as T } from "@/copy/damage";

export type DamageReport = components["schemas"]["DamageReportOut"];
export type DamageDetail = components["schemas"]["DamageReportDetailOut"];
export type DamageCategory = components["schemas"]["DamageCategory"];
export type DamageSeverity = components["schemas"]["DamageSeverity"];
export type DamageStatus = components["schemas"]["DamageStatus"];
export type DamagePatch = components["schemas"]["DamageReportPatchIn"];

export type View = "open" | "overdue" | "done";

const CATEGORIES: readonly DamageCategory[] = [
  "tire",
  "brake",
  "handlebar",
  "chain_pedal",
  "broken",
  "other",
];
const SEVERITIES: readonly DamageSeverity[] = ["minor", "major"];
export const STATUSES: readonly DamageStatus[] = ["new", "in_progress", "resolved"];

/** `?xem=` trên URL; lạ hoặc thiếu thì "chưa xong". */
export function readView(params: URLSearchParams): View {
  const v = params.get("xem");
  return v === "overdue" || v === "done" ? v : "open";
}

/** `?trang=` cho danh sách đã xong. */
export function readPage(params: URLSearchParams): number {
  const n = Number(params.get("trang"));
  return Number.isInteger(n) && n > 1 ? n : 1;
}

/** Mã phiếu đọc được bằng mắt: 4 ký tự cuối của id (ngẫu nhiên), ví dụ "BH-3F2A". */
export function reportCode(id: string): string {
  return `BH-${id.replace(/-/g, "").slice(-4).toUpperCase()}`;
}

/** Bảng hạn K3 của Báo hỏng, khớp `DAMAGE_DEADLINES` ở `reports/monitor.py` (giờ, tính từ lúc gửi):
 *  chưa ai nhận thì xét hạn nhận, đã nhận thì xét hạn xong; chưa đặt mức thì theo mức nhẹ. Hàng việc
 *  trên bản đồ và trang Phiếu hỏng cùng dùng luật này nên một phiếu chỉ có một hạn (audit 21/12, C4).
 *  Trường `due_at` của API là hạn xong cũ, không dùng để xét quá hạn. */
const K3_DAMAGE_HOURS: Record<DamageSeverity, { claim: number; done: number }> = {
  major: { claim: 4, done: 48 },
  minor: { claim: 24, done: 7 * 24 },
};

type Dated = Pick<DamageReport, "status" | "severity" | "created_at" | "claimed_at">;

/** Hạn của phiếu theo K3 (mốc thời gian, ms). */
export function dueAt(r: Omit<Dated, "status">): number {
  const k = K3_DAMAGE_HOURS[r.severity ?? "minor"];
  return Date.parse(r.created_at) + (r.claimed_at ? k.done : k.claim) * 3_600_000;
}

export function isOverdue(r: Dated, now: number): boolean {
  return r.status !== "resolved" && dueAt(r) < now;
}

/** Phiếu quá hạn lên đầu (hạn sớm nhất trước), còn lại giữ thứ tự của máy chủ (mới nhất trước). */
export function overdueFirst<T extends Dated>(items: readonly T[], now: number): T[] {
  const late = items.filter((r) => isOverdue(r, now)).sort((a, b) => dueAt(a) - dueAt(b));
  return [...late, ...items.filter((r) => !isOverdue(r, now))];
}

export function minutesSince(at: string, now: number): number {
  return Math.max(0, (now - Date.parse(at)) / 60_000);
}

export type Age = { n: number; unit: "minute" | "hour" | "day" };

/** Tuổi phiếu và độ trễ gọn cho bảng: dưới 1 giờ tính phút, dưới 1 ngày tính giờ, còn lại tính ngày. */
export function ageOf(minutes: number): Age {
  const m = Math.max(0, Math.floor(minutes));
  if (m < 60) return { n: m, unit: "minute" };
  if (m < 24 * 60) return { n: Math.floor(m / 60), unit: "hour" };
  return { n: Math.floor(m / (24 * 60)), unit: "day" };
}

/** Mô tả ngắn thì làm tiêu đề cùng mã xe; dài hơn thì tiêu đề là loại, mức và mô tả nằm dưới ảnh. */
const TITLE_MAX = 60;

/** Mô tả làm tiêu đề: bỏ khoảng trắng và dấu câu cuối ("Phanh kêu rít khi bóp." thành "Phanh kêu
 *  rít khi bóp"), vì tiêu đề không có dấu chấm (mẫu F-19). */
function titleText(description: string | null | undefined): string {
  return (description ?? "").trim().replace(/[\s.!。…]+$/u, "");
}

export function descriptionInTitle(description: string | null | undefined): boolean {
  const text = titleText(description);
  return !!text && text.length <= TITLE_MAX;
}

/** Tiêu đề phiếu (F-19): "N-28 · Lốp sau xẹp, đi bị lắc"; không có mô tả thì "N-28 · Lốp, nặng". */
export function reportTitle(
  r: Pick<DamageReport, "vehicle_code" | "category" | "severity"> & { description?: string | null },
): string {
  if (descriptionInTitle(r.description)) return `${r.vehicle_code} · ${titleText(r.description)}`;
  const sev = r.severity ? DAMAGE_SEVERITY_TEXT[r.severity].toLowerCase() : T.unrated;
  return `${r.vehicle_code} · ${DAMAGE_CATEGORY_TEXT[r.category]}, ${sev}`;
}

/** Việc tiếp theo của người đang xem: nhận việc, sửa (đã nhận), người khác đang giữ, đã đóng. */
export type Step = "claim" | "edit" | "other" | "closed";

export function stepFor(r: Pick<DamageReport, "status" | "assignee_id">, me: string | null): Step {
  if (r.status === "resolved") return "closed";
  if (!r.assignee_id) return "claim";
  return r.assignee_id === me ? "edit" : "other";
}

export type Draft = {
  category: DamageCategory;
  severity: DamageSeverity | null;
  status: DamageStatus;
  note: string;
};

/** Bản nháp từ phiếu. Chưa có mức thì chọn sẵn mức AI gợi ý, để "Xác nhận" đúng là xác nhận gợi ý. */
export function draftOf(
  r: Pick<DamageReport, "category" | "severity" | "status" | "internal_note"> &
    Partial<Pick<DamageReport, "ai_severity">>,
): Draft {
  return {
    category: r.category,
    severity: r.severity ?? r.ai_severity ?? null,
    status: r.status,
    note: r.internal_note ?? "",
  };
}

/** Đóng phiếu cần đã có mức (backend `DAMAGE_SEVERITY_REQUIRED`). */
export function draftProblem(d: Draft): "severity_required" | null {
  return d.status === "resolved" && !d.severity ? "severity_required" : null;
}

/** Luật của nút "Đóng phiếu": nút gửi trạng thái "đã xong" dù bản nháp còn ở trạng thái cũ. */
export function closeProblem(d: Draft): "severity_required" | null {
  return draftProblem({ ...d, status: "resolved" });
}

/**
 * Thân PATCH chỉ gồm trường đổi. Nhận việc thì kèm `claim` và chuyển "mới" sang "đang xử lý".
 * Không có gì để gửi thì null.
 */
export function patchOf(
  r: Pick<DamageReport, "category" | "severity" | "status" | "internal_note">,
  d: Draft,
  step: Step,
): DamagePatch | null {
  if (step === "other" || step === "closed") return null;
  const claim = step === "claim";
  const body: DamagePatch = { claim };
  if (d.category !== r.category) body.category = d.category;
  if (d.severity && d.severity !== r.severity) body.severity = d.severity;
  const status = claim && d.status === "new" ? "in_progress" : d.status;
  if (status !== r.status) body.status = status;
  const note = d.note.trim();
  if (note !== (r.internal_note ?? "")) body.internal_note = note;
  return claim || Object.keys(body).length > 1 ? body : null;
}

/** Trạng thái chỉ đi tới: mục trước trạng thái đã lưu thì không chọn được. */
export function statusAllowed(saved: DamageStatus, s: DamageStatus): boolean {
  return STATUSES.indexOf(s) >= STATUSES.indexOf(saved);
}

export type ChangeBit =
  | { kind: "claim" }
  | { kind: "category"; to: DamageCategory }
  | { kind: "severity"; to: DamageSeverity }
  | { kind: "status"; to: DamageStatus }
  | { kind: "note" };

function toOf(changes: Record<string, unknown>, field: string): unknown {
  const c = changes[field];
  return typeof c === "object" && c !== null ? (c as { to?: unknown }).to : undefined;
}

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

/** Một dòng lịch sử (`{field: {from, to}}`) thành các mẩu theo thứ tự đọc; bỏ các mốc thời gian. */
export function changeBits(changes: Record<string, unknown>): ChangeBit[] {
  const bits: ChangeBit[] = [];
  if (toOf(changes, "assignee_id")) bits.push({ kind: "claim" });
  const category = toOf(changes, "category");
  if (isOneOf(CATEGORIES, category)) bits.push({ kind: "category", to: category });
  const severity = toOf(changes, "severity");
  if (isOneOf(SEVERITIES, severity)) bits.push({ kind: "severity", to: severity });
  const status = toOf(changes, "status");
  if (isOneOf(STATUSES, status)) bits.push({ kind: "status", to: status });
  if ("internal_note" in changes) bits.push({ kind: "note" });
  return bits;
}

const AI_FIELDS = ["category", "severity"] as const;

/**
 * Khối gợi ý AI của phiếu (story 9.3): AI đoán gì, và so với loại, mức đang ghi trên phiếu. Chưa
 * nhân viên nào sửa hai trường đó thì phiếu đang dùng đúng gợi ý (AI chép sang); nhân viên sửa rồi
 * thì ghi nhân viên chốt gì. AI chưa đoán được thì một dòng, chỉ khi phiếu có ảnh.
 */
export function damageAiView(
  r: Pick<
    DamageDetail,
    "ai_category" | "ai_severity" | "category" | "severity" | "status" | "changes"
  > &
    Partial<Pick<DamageDetail, "photos">>,
): { title: string; lines: string[] } | null {
  const open = r.status !== "resolved";
  // AI chỉ đoán từ ảnh: phiếu không ảnh thì không có khối gợi ý (F-22).
  if (!r.ai_category) return r.photos?.length ? { title: T.aiNone, lines: [] } : null;
  const sev = (s: DamageSeverity | null) => (s ? DAMAGE_SEVERITY_TEXT[s] : null);
  const title = T.aiGuess(DAMAGE_CATEGORY_TEXT[r.ai_category], sev(r.ai_severity));
  const staffEdited = r.changes.some(
    (c) => c.actor_id !== null && AI_FIELDS.some((f) => f in c.changes),
  );
  const same =
    r.category === r.ai_category && (r.ai_severity === null || r.severity === r.ai_severity);
  if (!same) return { title, lines: [T.aiDiff(DAMAGE_CATEGORY_TEXT[r.category], sev(r.severity))] };
  if (staffEdited) return { title, lines: [T.aiAgreed] };
  // Một dòng: mức nặng còn mở thì nói hệ quả (xe đã vào bảo trì), còn lại nói phiếu đang tạm dùng.
  return { title, lines: [open && r.ai_severity === "major" ? T.aiMajor : T.aiPrefilled] };
}
