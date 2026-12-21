// Mốc thời gian trong danh sách (thông báo, giao dịch ví, lịch sử chuyến) theo giờ Việt Nam:
// "Hôm nay · 07:55", "Hôm qua · 21:10", "26/11 · 21:10", khác năm thì "26/11/2025 · 21:10".
import { formatDate, formatTime } from "./format";

const DAY_MS = 86_400_000;
// Giờ Việt Nam là UTC+7 quanh năm, không đổi giờ mùa hè.
const VN_OFFSET_MS = 7 * 3_600_000;

const vnDay = (t: number) => Math.floor((t + VN_OFFSET_MS) / DAY_MS);

/** Ngày theo giờ Việt Nam dạng "2026-12-21": khóa để gom danh sách theo ngày. */
export function vnDate(at: Date | string): string {
  const t = typeof at === "string" ? Date.parse(at) : at.getTime();
  return new Date(t + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Tên ngày cho đầu nhóm: "Hôm nay", "Hôm qua", "26/11", khác năm thì "26/11/2025". */
export function formatDay(at: Date | string, now: Date | number = Date.now()): string {
  const d = typeof at === "string" ? new Date(at) : at;
  const n = typeof now === "number" ? now : now.getTime();
  const diff = vnDay(n) - vnDay(d.getTime());
  if (diff === 0) return "Hôm nay";
  if (diff === 1) return "Hôm qua";
  const date = formatDate(d);
  const sameYear = date.slice(-4) === formatDate(new Date(n)).slice(-4);
  return sameYear ? date.slice(0, 5) : date;
}

export function formatWhen(at: Date | string, now: Date | number = Date.now()): string {
  const d = typeof at === "string" ? new Date(at) : at;
  return `${formatDay(d, now)} · ${formatTime(d)}`;
}
