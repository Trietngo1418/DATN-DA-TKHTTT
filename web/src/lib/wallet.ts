// Dòng giao dịch Ví (FR-17, story 4.16) và trạng thái số dư so với mức tối thiểu để mở khóa.
// Server trả `amount` luôn dương; chiều tiền theo loại giao dịch: chỉ Cước chuyến là tiền ra.
import type { components } from "@/api/schema";
import { formatMoney } from "./format";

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
