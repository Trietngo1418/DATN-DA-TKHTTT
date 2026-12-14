// Luật số tiền nạp (FR-16, story 8.2) và nhịp hỏi trạng thái đơn ở màn Kết quả nạp tiền.
// Giới hạn khớp `TopupIn` ở server (10.000đ đến 5.000.000đ); server vẫn kiểm lại.

export const TOPUP_MIN = 10_000;
export const TOPUP_MAX = 5_000_000;
export const TOPUP_PRESETS = [20_000, 50_000, 100_000, 200_000] as const;
export const TOPUP_DEFAULT = 50_000;

/** Nhịp hỏi lại đơn còn chờ, và thời gian tối đa trước khi thôi tự hỏi. */
export const TOPUP_POLL_MS = 1_500;
export const TOPUP_POLL_LIMIT_MS = 120_000;

/** "50.000", "50 000đ", "50,000" thành 50000; chuỗi có chữ khác số thì `null`. */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[\s.,]/g, "").replace(/(đ|d|vnd|vnđ)$/i, "");
  if (!/^\d{1,9}$/.test(cleaned)) return null;
  return Number(cleaned);
}

export type AmountProblem = "empty" | "format" | "min" | "max";

/** Lỗi của ô số tiền khác, `null` khi hợp lệ. */
export function amountProblem(text: string): AmountProblem | null {
  if (text.trim() === "") return "empty";
  const n = parseAmount(text);
  if (n === null) return "format";
  if (n < TOPUP_MIN) return "min";
  if (n > TOPUP_MAX) return "max";
  return null;
}

/** Tiền nạp trả Nợ cước trước, phần còn lại vào số dư (khớp `apply_txn` ở server). */
export function debtSplit(amount: number, debt: number): { toDebt: number; toBalance: number } {
  const toDebt = Math.min(Math.max(debt, 0), amount);
  return { toDebt, toBalance: amount - toDebt };
}

/** Màn Kết quả: đơn còn chờ thì hỏi lại theo nhịp, quá giới hạn thì dừng để người dùng tự hỏi. */
export function nextPollMs(
  status: string | undefined,
  startedAt: number,
  now: number,
): number | false {
  if (status !== "pending") return false;
  return now - startedAt < TOPUP_POLL_LIMIT_MS ? TOPUP_POLL_MS : false;
}
