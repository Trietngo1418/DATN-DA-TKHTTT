// Lý do từ chối mở khóa (FR-10, story 4.6 phần 4.7): `POST /me/unlock-checks` trả 409
// `UNLOCK_REFUSED` với `details.reasons`. Hộp thoại chỉ liệt kê điều kiện trượt, chia hai nhóm
// Xe và Người thuê, mỗi nhóm một lối gỡ. Chữ của từng lý do ở copy/errors.ts.
import { TOPUP_MIN } from "./topup";
import { MIN_UNLOCK_BALANCE } from "./wallet";

export const UNLOCK_REASONS = [
  "ACCOUNT_LOCKED",
  "HAS_ACTIVE_TRIP",
  "HAS_DEBT",
  "BALANCE_LOW",
  "BATTERY_LOW",
  "MAJOR_DAMAGE_OPEN",
] as const;
export type UnlockReason = (typeof UNLOCK_REASONS)[number];

const VEHICLE: ReadonlySet<UnlockReason> = new Set(["BATTERY_LOW", "MAJOR_DAMAGE_OPEN"]);

/** Lý do đã biết trong `details.reasons`, đúng thứ tự khai báo, bỏ trùng và mã lạ. */
export function parseReasons(details: Record<string, unknown> | undefined): UnlockReason[] {
  const raw = details?.reasons;
  if (!Array.isArray(raw)) return [];
  const got = new Set(raw.filter((r): r is string => typeof r === "string"));
  return UNLOCK_REASONS.filter((r) => got.has(r));
}

export type ReasonGroups = { renter: UnlockReason[]; vehicle: UnlockReason[] };

export function groupReasons(reasons: readonly UnlockReason[]): ReasonGroups {
  return {
    renter: reasons.filter((r) => !VEHICLE.has(r)),
    vehicle: reasons.filter((r) => VEHICLE.has(r)),
  };
}

/** Lối gỡ của nhóm Người thuê: hỏi trợ giúp (tài khoản bị khóa thì nạp tiền cũng không mở được),
 *  về chuyến đang đi (phải kết thúc chuyến đó trước), nạp tiền, xem nợ cước. */
export type RenterWayOut = "topup" | "debt" | "help" | "trip" | null;

export function renterWayOut(renter: readonly UnlockReason[]): RenterWayOut {
  if (renter.includes("ACCOUNT_LOCKED")) return "help";
  if (renter.includes("HAS_ACTIVE_TRIP")) return "trip";
  if (renter.includes("BALANCE_LOW")) return "topup";
  if (renter.includes("HAS_DEBT")) return "debt";
  return null;
}

/** Hộp từ chối mà lối gỡ là nạp tiền (audit 21/12, C1): tiêu đề nói số tiền còn thiếu hoặc số nợ,
 *  nút nạp mang số tiền. `topup` = nợ cộng phần thiếu tới mức tối thiểu để mở khóa, không dưới mức
 *  nạp nhỏ nhất. Chưa biết số dư và nợ (ví chưa tải được) thì trả null, hộp giữ tiêu đề cũ. */
export type RefusalMoney = { kind: "short" | "debt"; owed: number; topup: number };

export function refusalMoney(
  reasons: readonly UnlockReason[],
  wallet: { balance?: number; debt?: number },
): RefusalMoney | null {
  const way = renterWayOut(groupReasons(reasons).renter);
  if (way !== "topup" && way !== "debt") return null;
  const debt = wallet.debt ?? 0;
  if (wallet.balance == null && debt <= 0) return null;
  const short = Math.max(0, MIN_UNLOCK_BALANCE - (wallet.balance ?? 0));
  if (debt > 0) return { kind: "debt", owed: debt, topup: Math.max(TOPUP_MIN, debt + short) };
  if (short > 0) return { kind: "short", owed: short, topup: Math.max(TOPUP_MIN, short) };
  return null;
}

/** Tiêu đề hộp từ chối chỉ nói số tiền khi tiền là thứ duy nhất phải gỡ. Xe cũng không dùng được
 *  (pin yếu, hỏng nặng) thì nạp xong vẫn chưa mở được xe đó: tiêu đề giữ câu chung, chỉ nút nạp
 *  mang số tiền. */
export function refusalTitleMoney(
  reasons: readonly UnlockReason[],
  wallet: { balance?: number; debt?: number },
): RefusalMoney | null {
  return groupReasons(reasons).vehicle.length > 0 ? null : refusalMoney(reasons, wallet);
}

/** Đi nạp tiền từ hộp từ chối thì nhớ mã xe (trong phiên trình duyệt, 30 phút) để về bản đồ mở lại
 *  thẻ của đúng xe đó. */
export const REMEMBER_UNLOCK_KEY = "ueh.mo-khoa-xe";
export const REMEMBER_UNLOCK_MS = 30 * 60_000;

type SessionStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function rememberUnlock(code: string, store?: SessionStore, now = Date.now()) {
  try {
    (store ?? sessionStorage).setItem(REMEMBER_UNLOCK_KEY, JSON.stringify({ code, at: now }));
  } catch {
    // Trình duyệt chặn lưu phiên: chỉ mất phần mở lại thẻ xe.
  }
}

/** Lấy (một lần) mã xe đã nhớ; quá 30 phút hay dữ liệu hỏng thì bỏ. */
export function takeRememberedUnlock(store?: SessionStore, now = Date.now()): string | null {
  try {
    const s = store ?? sessionStorage;
    const raw = s.getItem(REMEMBER_UNLOCK_KEY);
    if (!raw) return null;
    s.removeItem(REMEMBER_UNLOCK_KEY);
    const v = JSON.parse(raw) as { code?: unknown; at?: unknown };
    return typeof v.code === "string" &&
      typeof v.at === "number" &&
      now - v.at >= 0 &&
      now - v.at < REMEMBER_UNLOCK_MS
      ? v.code
      : null;
  } catch {
    return null;
  }
}

/** Mã xe người dùng gõ ("n5", "n-05", " N-05 ") về đúng dạng in trên xe ("N-05"); sai dạng thì null. */
export function normalizeVehicleCode(input: string): string | null {
  const m = /^([A-Za-z])\s*-?\s*(\d{1,3})$/.exec(input.trim());
  if (!m) return null;
  return `${m[1].toUpperCase()}-${m[2].padStart(2, "0")}`;
}
