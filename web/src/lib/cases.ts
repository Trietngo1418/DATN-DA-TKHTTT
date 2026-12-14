// Luật nhỏ của "Khiếu nại và báo hỏng" phía app (story 8.4, 8.6): kiểm ô khiếu nại trước khi gửi
// (khớp `ComplaintIn` ở server, server vẫn kiểm lại), mã trạng thái thành nhóm chữ, đoạn đường dẫn.
import { parseAmount } from "./topup";

export const COMPLAINT_MIN = 10;
export const COMPLAINT_MAX = 2000;

export type ComplaintProblems = {
  content?: "short" | "long";
  amount?: "empty" | "format" | "max";
};

/** Lỗi của form khiếu nại; rỗng khi gửi được. Số tiền mong hoàn từ 0 tới Cước của Chuyến. */
export function complaintProblems(
  content: string,
  amountText: string,
  fare: number,
): ComplaintProblems {
  const out: ComplaintProblems = {};
  const n = content.trim().length;
  if (n < COMPLAINT_MIN) out.content = "short";
  else if (n > COMPLAINT_MAX) out.content = "long";
  if (amountText.trim() === "") out.amount = "empty";
  else {
    const amount = parseAmount(amountText);
    if (amount === null) out.amount = "format";
    else if (amount > fare) out.amount = "max";
  }
  return out;
}

export type CaseState =
  | "pending"
  | "accepted"
  | "rejected"
  | "new"
  | "in_progress"
  | "resolved"
  | "other";

/** Mã trạng thái theo loại thành nhóm để hiện chữ; mã lạ (loại mới ở server) thành "other". */
export function caseState(kind: string, status: string): CaseState {
  const known: Record<string, readonly CaseState[]> = {
    complaint: ["pending", "accepted", "rejected"],
    damage: ["new", "in_progress", "resolved"],
  };
  return (known[kind] ?? []).includes(status as CaseState) ? (status as CaseState) : "other";
}

/** Mục đã xong việc (kết quả cuối) hay còn chờ. */
export function caseOpen(state: CaseState): boolean {
  return state === "pending" || state === "new" || state === "in_progress" || state === "other";
}

const SLUG = { complaint: "khieu-nai", damage: "bao-hong" } as const;

export function caseSlug(kind: keyof typeof SLUG): string {
  return SLUG[kind];
}

export function caseKindOf(slug: string | undefined): keyof typeof SLUG | null {
  for (const [kind, s] of Object.entries(SLUG)) if (s === slug) return kind as keyof typeof SLUG;
  return null;
}

/** Số tiền trong `result` của mục (server gửi dạng số), không có thì null. */
export function resultAmount(result: Record<string, unknown>, key: string): number | null {
  const v = result[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
