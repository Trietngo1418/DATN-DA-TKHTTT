// Lý do từ chối mở khóa (FR-10, story 4.6 phần 4.7): `POST /me/unlock-checks` trả 409
// `UNLOCK_REFUSED` với `details.reasons`. Hộp thoại chỉ liệt kê điều kiện trượt, chia hai nhóm
// Xe và Người thuê, mỗi nhóm một lối gỡ. Chữ của từng lý do ở copy/errors.ts.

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

/** Mã xe người dùng gõ ("n5", "n-05", " N-05 ") về đúng dạng in trên xe ("N-05"); sai dạng thì null. */
export function normalizeVehicleCode(input: string): string | null {
  const m = /^([A-Za-z])\s*-?\s*(\d{1,3})$/.exec(input.trim());
  if (!m) return null;
  return `${m[1].toUpperCase()}-${m[2].padStart(2, "0")}`;
}
