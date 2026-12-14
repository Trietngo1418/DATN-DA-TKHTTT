// Luật tài khoản dùng ở màn đăng ký, đăng nhập, đặt mật khẩu. Khớp backend:
// mật khẩu từ 8 ký tự, tối đa 72 byte UTF-8 (bcrypt); email trường quyết định loại tài khoản.
import type { components } from "@/api/schema";

export type UserRole = components["schemas"]["UserRole"];
export type RenterKind = components["schemas"]["RenterKind"];

export const PASSWORD_MIN_CHARS = 8;
export const PASSWORD_MAX_BYTES = 72;

const utf8 = new TextEncoder();

export type PasswordProblem = "empty" | "short" | "long";

/** Lý do mật khẩu chưa hợp lệ, hoặc null. Đếm ký tự theo điểm mã, đếm byte theo UTF-8. */
export function passwordProblem(password: string): PasswordProblem | null {
  if (password.length === 0) return "empty";
  if ([...password].length < PASSWORD_MIN_CHARS) return "short";
  if (utf8.encode(password).length > PASSWORD_MAX_BYTES) return "long";
  return null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Loại tài khoản theo đuôi email trường; email ngoài trường thì null. */
export function renterKindOf(email: string): RenterKind | null {
  const domain = normalizeEmail(email).split("@").at(-1);
  if (domain === "st.ueh.edu.vn") return "student";
  if (domain === "ueh.edu.vn") return "staff";
  return null;
}

/** Bề mặt của từng vai trò sau khi đăng nhập (AD-25). */
export function homeFor(role: UserRole): "/app" | "/admin" {
  return role === "renter" ? "/app" : "/admin";
}

/** Đường dẫn quay lại sau đăng nhập: chỉ nhận đường dẫn nội bộ đúng khu của vai trò. */
export function nextPathFor(role: UserRole, next: string | null): string {
  const home = homeFor(role);
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return home;
  const inArea = next === home || next.startsWith(`${home}/`);
  // Không quay về màn tài khoản (đăng nhập, đăng ký…) sau khi đã đăng nhập.
  return inArea && !ACCOUNT_PATHS.some((p) => next.startsWith(p)) ? next : home;
}

export const ACCOUNT_PATHS = [
  "/app/dang-nhap",
  "/app/dang-ky",
  "/app/kich-hoat",
  "/app/quen-mat-khau",
  "/app/dat-mat-khau",
] as const;

/** Chữ cái đầu cho ảnh đại diện: hai chữ đầu của họ tên, không có thì chữ đầu email. */
export function initials(fullName: string | null | undefined, email: string): string {
  const words = (fullName ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words.at(-2)?.[0] ?? ""}${words.at(-1)?.[0] ?? ""}`.toUpperCase();
  }
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (email[0] ?? "?").toUpperCase();
}

/** Trạng thái quyền vị trí ở màn đăng ký. */
export type LocationState = "idle" | "asking" | "granted" | "denied" | "unsupported";

export type RegisterDraft = {
  email: string;
  password: string;
  confirm: string;
  terms: boolean;
  location: LocationState;
};

export type RegisterIssues = {
  email?: "empty";
  password?: PasswordProblem;
  confirm?: "mismatch";
  terms?: "required";
  location?: "required";
};

/** Lỗi phía máy khách trước khi gửi đăng ký; rỗng là gửi được. Email trường do backend kiểm. */
export function registerIssues(d: RegisterDraft): RegisterIssues {
  const issues: RegisterIssues = {};
  if (normalizeEmail(d.email) === "") issues.email = "empty";
  const pw = passwordProblem(d.password);
  if (pw) issues.password = pw;
  else if (d.confirm !== d.password) issues.confirm = "mismatch";
  if (!d.terms) issues.terms = "required";
  if (d.location !== "granted") issues.location = "required";
  return issues;
}

/** Chỉ giữ chữ số, tối đa 6, cho ô nhập mã OTP. */
export function otpDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, 6);
}

/** Đếm ngược phút:giây cho Khóa đăng nhập tạm thời: 872 → "14:32", 5 → "0:05". */
export function countdown(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Màn đăng nhập kèm đường dẫn quay lại (chỉ đường dẫn nội bộ). */
export function signInPath(next: string): string {
  return `/app/dang-nhap?next=${encodeURIComponent(next)}`;
}
