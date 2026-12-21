// Dòng giao dịch Ví (FR-17, story 4.16) và trạng thái số dư so với mức tối thiểu để mở khóa.
// Server trả `amount` luôn dương; chiều tiền theo loại giao dịch: chỉ Cước chuyến là tiền ra.
import type { components } from "@/api/schema";
import { formatMoney } from "./format";
import { vnDate } from "./when";

export type WalletTxn = components["schemas"]["WalletTxnOut"];
export type WalletTxnKind = components["schemas"]["WalletTxnKind"];

/** Mức số dư tối thiểu để mở khóa (khớp `min_unlock_balance` ở server, FR-10). */
export const MIN_UNLOCK_BALANCE = 10_000;

export const TXN_PAGE_SIZE = 20;

export function isOutgoing(kind: WalletTxnKind): boolean {
  return kind === "trip_charge";
}

/** "+50.000đ" hay "−3.500đ" (dấu trừ thật, như `formatMoney`). */
export function signedAmount(t: Pick<WalletTxn, "kind" | "amount">): string {
  return isOutgoing(t.kind) ? formatMoney(-t.amount) : `+${formatMoney(t.amount)}`;
}

/** Phần của giao dịch đụng tới Nợ cước: cước thiếu tiền thành nợ, tiền nạp trả nợ trước. */
export function debtPart(t: Pick<WalletTxn, "debt_delta">): { added: number; paid: number } {
  return {
    added: Math.max(t.debt_delta, 0),
    paid: Math.max(-t.debt_delta, 0),
  };
}

/** Mức nạp nhỏ nhất (khớp `TopupIn` ở server). */
const TOPUP_MIN = 10_000;

/** Số tiền nên nạp để thuê lại được (D-05): trả hết nợ rồi số dư đạt mức mở khóa, không dưới mức
 *  nạp nhỏ nhất. Đủ tiền thì `null` (nút chỉ ghi "Nạp tiền"). */
export function topupToRent(balance: number, debt: number): number | null {
  const need = Math.max(debt, 0) + Math.max(MIN_UNLOCK_BALANCE - balance, 0);
  if (debt <= 0 && need <= 0) return null;
  return Math.max(need, TOPUP_MIN);
}

/** Màn Kết quả nạp (D-11): nạp xong mà vẫn còn nợ thì trả số nên nạp tiếp (nút chính "Nạp lại"
 *  mang số này); hết nợ thì `null` và màn báo thành công. */
export function topupAgainAfterPaid(
  balance: number | null | undefined,
  debt: number | null | undefined,
): number | null {
  const owed = debt ?? 0;
  return owed > 0 ? topupToRent(balance ?? 0, owed) : null;
}

/** Phần còn thiếu để mở khóa khi không nợ (dòng "Thiếu 6.000đ để mở khóa xe."). */
export function shortOfUnlock(balance: number): number {
  return Math.max(MIN_UNLOCK_BALANCE - balance, 0);
}

export type BalanceState = "debt" | "low" | "ok";

export function balanceState(balance: number, debt: number): BalanceState {
  if (debt > 0) return "debt";
  return balance < MIN_UNLOCK_BALANCE ? "low" : "ok";
}

/** Số trang (ít nhất 1) và trang hợp lệ từ tham số `?trang=` trên URL. */
export function pageCount(total: number, size = TXN_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / size));
}

export function pageFromParam(raw: string | null): number {
  const n = raw === null ? 1 : Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}

/** Gom danh sách (đã xếp mới nhất trước) theo ngày, giữ thứ tự (ví: giao dịch nhóm theo ngày). */
export function groupByDay<T extends { created_at: string }>(
  rows: readonly T[],
): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const r of rows) {
    const day = vnDate(r.created_at);
    const last = groups.at(-1);
    if (last && last.day === day) last.items.push(r);
    else groups.push({ day, items: [r] });
  }
  return groups;
}
