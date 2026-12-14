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

export function isOverdue(r: Pick<DamageReport, "status" | "due_at">, now: number): boolean {
  return r.status !== "resolved" && Date.parse(r.due_at) < now;
}

/** Phiếu quá hạn lên đầu (hạn sớm nhất trước), còn lại giữ thứ tự của máy chủ (mới nhất trước). */
export function overdueFirst<T extends Pick<DamageReport, "status" | "due_at">>(
  items: readonly T[],
  now: number,
): T[] {
  const late = items
    .filter((r) => isOverdue(r, now))
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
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
 * thì ghi nhân viên chốt gì.
 */
export function damageAiView(
  r: Pick<
    DamageDetail,
    "ai_category" | "ai_severity" | "category" | "severity" | "status" | "changes"
  >,
): { title: string; lines: string[] } {
  const open = r.status !== "resolved";
  if (!r.ai_category) return { title: T.aiNone, lines: open ? [T.aiNoneDo] : [] };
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
