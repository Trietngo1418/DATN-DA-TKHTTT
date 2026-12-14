// Mốc thời gian trong danh sách (thông báo, giao dịch ví, lịch sử chuyến) theo giờ Việt Nam:
// "Hôm nay · 07:55", "Hôm qua · 21:10", "26/11 · 21:10", khác năm thì "26/11/2025 · 21:10".
import { formatDate, formatTime } from "./format";

const DAY_MS = 86_400_000;
// Giờ Việt Nam là UTC+7 quanh năm, không đổi giờ mùa hè.
const VN_OFFSET_MS = 7 * 3_600_000;

const vnDay = (t: number) => Math.floor((t + VN_OFFSET_MS) / DAY_MS);

export function formatWhen(at: Date | string, now: Date | number = Date.now()): string {
  const d = typeof at === "string" ? new Date(at) : at;
  const n = typeof now === "number" ? now : now.getTime();
  const time = formatTime(d);
  const diff = vnDay(n) - vnDay(d.getTime());
  if (diff === 0) return `Hôm nay · ${time}`;
  if (diff === 1) return `Hôm qua · ${time}`;
  const date = formatDate(d);
  const sameYear = date.slice(-4) === formatDate(new Date(n)).slice(-4);
  return `${sameYear ? date.slice(0, 5) : date} · ${time}`;
}
