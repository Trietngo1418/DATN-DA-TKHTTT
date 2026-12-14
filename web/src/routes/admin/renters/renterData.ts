// Hàm thuần của màn Người thuê (QT-13), Hồ sơ người thuê (QT-14) và điều chỉnh số dư (QT-15, QT-16):
// trạng thái hiển thị, thời lượng Chuyến, số tiền có dấu của Giao dịch, kiểm form điều chỉnh. Có test.
import type { components } from "@/api/schema";
import type { RENTER_TEXT as T } from "@/copy/admin";
import { formatMoney } from "@/lib/format";
import { parseWhole } from "../forms";

export type RenterRow = components["schemas"]["RenterRowOut"];
export type RenterDetail = components["schemas"]["RenterDetailOut"];
export type WalletTxn = components["schemas"]["WalletTxnOut"];
export type StaffTrip = components["schemas"]["StaffTripRow"] & { fare?: number | null };

export const RENTER_PAGE_SIZE = 20;
export const TRIP_PAGE_SIZE = 20;
export const TXN_PAGE_SIZE = 20;
/** Trần mỗi lần điều chỉnh, khớp `WalletAdjustmentIn.amount` của backend. */
export const ADJUST_MAX = 50_000_000;

export type RenterState = keyof typeof T.state;

/** Khóa bởi Quản trị viên đè lên trạng thái tài khoản (vẫn "hoạt động" ở tầng đăng nhập). */
export function renterState(r: Pick<RenterRow, "status" | "account_locked">): RenterState {
  if (r.account_locked) return "locked";
  return r.status;
}

/** Tên để gọi: họ tên, chưa có thì phần trước @ của email. */
export function displayName(r: Pick<RenterRow, "full_name" | "email">): string {
  return r.full_name?.trim() || r.email.split("@")[0] || r.email;
}

export function readSearch(params: URLSearchParams): { q: string; page: number } {
  const page = Number(params.get("page"));
  return {
    q: params.get("q") ?? "",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

export function writeSearch(q: string, page: number): URLSearchParams {
  const p = new URLSearchParams();
  if (q.trim()) p.set("q", q.trim());
  if (page > 1) p.set("page", String(page));
  return p;
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

/** Số phút của Chuyến đã kết thúc (làm tròn lên như cách tính Cước); đang chạy thì null. */
export function tripMinutes(t: Pick<StaffTrip, "started_at" | "ended_at">): number | null {
  if (!t.ended_at) return null;
  const ms = new Date(t.ended_at).getTime() - new Date(t.started_at).getTime();
  return Math.max(0, Math.ceil(ms / 60_000));
}

/** Tác động lên Ví của một Giao dịch: trừ cước là số âm, mọi loại khác là số dương. */
export function signedAmount(t: Pick<WalletTxn, "kind" | "amount">): string {
  return t.kind === "trip_charge" ? formatMoney(-t.amount) : `+${formatMoney(t.amount)}`;
}

export type AdjustKind = "manual_topup" | "manual_refund";
export type AdjustDraft = { kind: AdjustKind; amount: string; reason: string };
export type AdjustIssues = { amount?: "empty" | "zero" | "over"; reason?: "empty" };

export function checkAdjust(d: AdjustDraft): AdjustIssues {
  const issues: AdjustIssues = {};
  const n = parseWhole(d.amount);
  if (n === null) issues.amount = "empty";
  else if (n <= 0) issues.amount = "zero";
  else if (n > ADJUST_MAX) issues.amount = "over";
  if (!d.reason.trim()) issues.reason = "empty";
  return issues;
}

/** Lỗi 422 của backend (`loc` cuối là `amount` hay `reason`) → lỗi tại ô của form. */
export function adjustIssuesOf(fields: Record<string, string>): AdjustIssues {
  const issues: AdjustIssues = {};
  if (fields.amount) issues.amount = fields.amount === "less_than_equal" ? "over" : "zero";
  if (fields.reason) issues.reason = "empty";
  return issues;
}

/** Khóa chống gửi trùng `manual:<uuid>`: sinh khi mở hộp thoại hoặc đổi loại, giữ khi gửi lại. */
export function newAdjustKey(): string {
  return `manual:${crypto.randomUUID()}`;
}
