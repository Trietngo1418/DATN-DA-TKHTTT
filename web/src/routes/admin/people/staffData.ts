// Hàm thuần của màn Tài khoản nhân viên (QT-27, story 6.4): trạng thái hiển thị, kiểm form thêm và
// sửa, đọc lỗi tại ô từ API, phần đã đổi để gửi PATCH. Có test.
import type { components } from "@/api/schema";

export type StaffAccount = components["schemas"]["StaffAccountOut"];
export type StaffInvited = components["schemas"]["StaffInvitedOut"];
export type StaffRole = StaffAccount["role"];

export const STAFF_ROLES: readonly StaffRole[] = ["operator", "admin"];
export const NAME_MAX = 100;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Chờ đặt mật khẩu mà link đã hết hạn thì tách riêng để Quản trị viên biết cần gửi lại. */
export type StaffState = "active" | "pending" | "expired" | "disabled";

export function staffState(a: Pick<StaffAccount, "status" | "invite_expires_at">): StaffState {
  if (a.status === "pending") return a.invite_expires_at ? "pending" : "expired";
  return a.status;
}

export function nameOf(a: Pick<StaffAccount, "full_name" | "email">): string {
  return a.full_name?.trim() || a.email;
}

export type StaffDraft = { email: string; full_name: string; role: StaffRole };
export type StaffIssues = { email?: "empty" | "invalid" | "taken"; name?: true };

export function checkDraft(d: StaffDraft, { withEmail }: { withEmail: boolean }): StaffIssues {
  const out: StaffIssues = {};
  if (withEmail) {
    const email = d.email.trim();
    if (!email) out.email = "empty";
    else if (!EMAIL.test(email)) out.email = "invalid";
  }
  if (d.full_name.trim().replace(/\s+/g, " ").length > NAME_MAX) out.name = true;
  return out;
}

/** Lỗi tại ô từ `error.details.fields` (khóa là phần cuối của `loc`). */
export function issuesOf(fields: Record<string, string>): StaffIssues {
  const out: StaffIssues = {};
  if (fields.email) out.email = fields.email === "taken" ? "taken" : "invalid";
  if (fields.full_name) out.name = true;
  return out;
}

export function hasIssues(i: StaffIssues): boolean {
  return Boolean(i.email || i.name);
}

/** Phần đã đổi so với tài khoản đang có; rỗng thì không gọi API. */
export function patchOf(
  a: Pick<StaffAccount, "full_name" | "role">,
  d: Pick<StaffDraft, "full_name" | "role">,
): { full_name?: string | null; role?: StaffRole } {
  const out: { full_name?: string | null; role?: StaffRole } = {};
  const name = d.full_name.trim().replace(/\s+/g, " ") || null;
  if (name !== (a.full_name?.trim() || null)) out.full_name = name;
  if (d.role !== a.role) out.role = d.role;
  return out;
}
