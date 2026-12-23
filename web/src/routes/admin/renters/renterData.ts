// Hàm thuần của trang Người thuê (QT-13, QT-14; làm lại 22/12) và điều chỉnh số dư (QT-15, QT-16): bộ lọc
// trên URL, chữ của từng dòng, thời lượng Chuyến, số tiền có dấu của Giao dịch, kiểm form. Có test.
import type { components } from "@/api/schema";
import { RENTER_TEXT as T } from "@/copy/admin";
import { stationShort } from "@/copy/reportDecide";
import { formatDate, formatMoney } from "@/lib/format";
import { parseWhole } from "../forms";
import { ADMIN_PATHS } from "../nav";
import { dayKey, shortDay } from "../trips/tripData";

export type RenterRow = components["schemas"]["RenterRowOut"];
export type RenterGroup = components["schemas"]["RenterGroup"];
export type RenterKind = components["schemas"]["RenterKind"];
/** Một chuyến trong hồ sơ; chỉ bản Quản trị viên có `fare`. */
export type RenterTrip = components["schemas"]["RenterTripOut"] & { fare?: number | null };
export type RenterDetail = Omit<components["schemas"]["RenterDetailOut"], "recent_trips"> & {
  recent_trips: RenterTrip[];
};
export type WalletTxn = components["schemas"]["WalletTxnOut"];
export type StaffTrip = components["schemas"]["StaffTripRow"] & { fare?: number | null };

export const TRIP_PAGE_SIZE = 20;
export const TXN_PAGE_SIZE = 20;
/** Mở Ví ra thấy từng này giao dịch, còn lại bấm mới hiện. */
export const TXN_FIRST = 4;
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

/** Bộ lọc trên URL: `?q=&nhom=vi-pham|manh-tay|khoa&loai=student|staff`; người đang mở nằm ở đường dẫn. */
export type RenterFilter = {
  q: string;
  kind: RenterKind | "";
  group: "repeat" | "rough" | "locked" | "";
};

export const RENTER_KINDS: readonly RenterKind[] = ["student", "staff"];
const GROUP_PARAM = { repeat: "vi-pham", rough: "manh-tay", locked: "khoa" } as const;

export function readFilter(params: URLSearchParams): RenterFilter {
  const group = params.get("nhom");
  return {
    q: (params.get("q") ?? "").trim(),
    kind: RENTER_KINDS.find((k) => k === params.get("loai")) ?? "",
    group: (["repeat", "rough", "locked"] as const).find((g) => GROUP_PARAM[g] === group) ?? "",
  };
}

export function writeFilter(f: RenterFilter): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.group) p.set("nhom", GROUP_PARAM[f.group]);
  if (f.kind) p.set("loai", f.kind);
  return p;
}

/** Có tìm hay lọc loại không: khi đó "không ai vi phạm nhiều lần" là nói sai. */
export function narrowed(f: RenterFilter): boolean {
  return Boolean(f.q || f.kind);
}

export function renterPath(id: string): string {
  return `${ADMIN_PATHS.renters}/${id}`;
}

/** Từ 2 vi phạm trong 30 ngày và chưa khóa: người cần quyết trước. Khớp `REPEAT_MIN` của backend. */
export function isRepeat(r: Pick<RenterRow, "violations_30d" | "account_locked">): boolean {
  return r.violations_30d >= 2 && !r.account_locked;
}

/** "Bãi ký túc xá" → "Ký túc xá": đứng một mình thì viết hoa đầu. */
export function stationLabel(name: string): string {
  const short = stationShort(name);
  return short.charAt(0).toLocaleUpperCase("vi-VN") + short.slice(1);
}

/** Dòng phụ dưới tên: lần vi phạm gần nhất, hoặc loại khi không phải sinh viên. */
export function subline(r: RenterRow, today: string): string | null {
  if (isRepeat(r) && r.last_violation_at)
    return T.latest(
      shortDay(r.last_violation_at, today),
      r.last_violation_station && stationLabel(r.last_violation_station),
    );
  return r.renter_kind === "staff" ? T.kinds.staff : null;
}

/** Cột phải: số chuyến trong 30 ngày; không đi thì nói lần cuối. */
export function rideText(r: Pick<RenterRow, "trips_30d" | "last_trip_at">, today: string): string {
  if (r.trips_30d > 0) return T.tripCount(r.trips_30d);
  return r.last_trip_at ? T.lastTrip(shortDay(r.last_trip_at, today)) : T.neverRode;
}

/** Ngày kích hoạt chỉ đáng nói khi chưa kích hoạt hoặc khác ngày đăng ký; còn lại thì null. */
export function activatedText(r: Pick<RenterDetail, "created_at" | "activated_at">): string | null {
  if (!r.activated_at) return T.notActivated;
  return dayKey(r.activated_at) === dayKey(r.created_at) ? null : formatDate(r.activated_at);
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

/** Khóa chống gửi trùng `manual:<uuid>`: sinh khi mở form hoặc đổi loại, giữ khi gửi lại. */
export function newAdjustKey(): string {
  return `manual:${crypto.randomUUID()}`;
}
