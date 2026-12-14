// Định dạng số, tiền, quãng đường, giờ theo DESIGN.md. Mọi màn gọi hàm ở đây, không tự ghép chuỗi.
// Đúng: "3.500đ", "0,5 km", "9,2 triệu", "33/37". Sai: "2.900Đ", "12k", "9,2 TR".
// Số không hợp lệ (NaN, vô cực, ngày hỏng) ném RangeError thay vì in "NaNđ" lên màn.

const TZ = "Asia/Ho_Chi_Minh";
const MINUS = "−";

const integer = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const clock = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});
const dayMonth = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: TZ,
});

function finite(n: number, what = "Số"): number {
  if (!Number.isFinite(n)) throw new RangeError(`${what} không hợp lệ: ${n}`);
  return n;
}

function toDate(at: Date | string): Date {
  const d = typeof at === "string" ? new Date(at) : at;
  if (Number.isNaN(d.getTime())) throw new RangeError(`Ngày giờ không hợp lệ: ${String(at)}`);
  return d;
}

/** Số nguyên có dấu chấm ngăn nghìn: 12500 → "12.500". Làm tròn trước rồi mới xét dấu. */
export function formatNumber(n: number): string {
  const r = Math.round(finite(n));
  return (r < 0 ? MINUS : "") + integer.format(Math.abs(r));
}

/** Số một chữ số lẻ theo kiểu Việt: 3.44 → "3,4", 2 → "2". */
export function formatDecimal(n: number): string {
  const v = finite(n);
  return (v < 0 ? MINUS : "") + oneDecimal.format(Math.abs(v));
}

/** Tiền là số nguyên đồng: 3500 → "3.500đ"; âm dùng dấu trừ thật. */
export function formatMoney(dong: number): string {
  return `${formatNumber(dong)}đ`;
}

/** Tiền lớn rút gọn cho KPI: 9.200.000 → "9,2 triệu"; dưới một triệu giữ nguyên đồng.
 *  Đơn vị chọn sau khi làm tròn, nên 999.950.000 ra "1 tỷ", không "1.000 triệu". */
export function formatMoneyShort(dong: number): string {
  const abs = Math.abs(finite(dong));
  const sign = dong < 0 ? MINUS : "";
  if (abs < 1_000_000) return formatMoney(dong);
  const inMillions = Math.round(abs / 100_000) / 10;
  if (inMillions < 1000) return `${sign}${oneDecimal.format(inMillions)} triệu`;
  return `${sign}${oneDecimal.format(Math.round(abs / 1e8) / 10)} tỷ`;
}

/** Quãng đường Chuyến là số nguyên mét, hiện theo km một chữ số lẻ: 500 → "0,5 km". */
export function formatDistance(meters: number): string {
  if (finite(meters, "Quãng đường") < 0) throw new RangeError(`Quãng đường âm: ${meters}`);
  return `${oneDecimal.format(meters / 1000)} km`;
}

/** Khoảng cách đi bộ tới xe hay bãi: dưới 1 km theo mét tròn chục ("cách 120 m"), từ 1 km theo km. */
export function formatWalkDistance(meters: number): string {
  if (finite(meters, "Khoảng cách") < 0) throw new RangeError(`Khoảng cách âm: ${meters}`);
  const rounded = Math.round(meters / 10) * 10;
  return rounded < 1000 ? `${integer.format(rounded)} m` : formatDistance(meters);
}

/** Tỉ lệ đếm được: 33 trên 37 → "33/37". */
export function formatRatio(part: number, whole: number): string {
  return `${formatNumber(part)}/${formatNumber(whole)}`;
}

/** Phần trăm đã ở thang 0–100 (pin, tỉ lệ có sẵn): 82 → "82%", 1 → "1%". */
export function formatPercent(pct: number): string {
  const p = finite(pct);
  // Tỉ lệ dương dưới 1% giữ một chữ số lẻ ("0,3%"): làm tròn thành "0%" đọc như không có gì.
  if (p > 0 && p < 0.95) return `${oneDecimal.format(Math.max(0.1, p))}%`;
  return `${formatNumber(p)}%`;
}

/** Tỉ số ở thang 0–1 đổi ra phần trăm: 0,82 → "82%". */
export function formatPercentFromRatio(ratio: number): string {
  return formatPercent(finite(ratio) * 100);
}

/** Giờ phút theo giờ Việt Nam: "14:05". */
export function formatTime(at: Date | string): string {
  return clock.format(toDate(at));
}

/** Ngày theo giờ Việt Nam: "01/01/2026". */
export function formatDate(at: Date | string): string {
  return dayMonth.format(toDate(at));
}

/** Thời lượng ngắn gọn: 130 phút → "2 giờ 10", 45 → "45 phút". */
export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(finite(minutes)));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} phút`;
  return rest === 0 ? `${formatNumber(h)} giờ` : `${formatNumber(h)} giờ ${rest}`;
}

/** Tuổi của việc chờ: "chờ 2 giờ 10". */
export function formatWait(minutes: number): string {
  return `chờ ${formatDuration(minutes)}`;
}

export type FareParts = {
  unlockFee: number;
  minuteFee: number;
  minutes: number;
  distanceFee: number;
  meters: number;
};

/** Dòng cách tính Cước bằng tiền: "2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)". */
export function formatFareBreakdown(p: FareParts): string {
  return [
    `${formatMoney(p.unlockFee)} mở khóa`,
    `${formatMoney(p.minuteFee)} (${formatNumber(p.minutes)} phút)`,
    `${formatMoney(p.distanceFee)} (${formatDistance(p.meters)})`,
  ].join(" + ");
}

/** Viết thường chữ đầu để ghép vào giữa câu, trừ từ viết tắt ("GPS nhiễu" giữ nguyên). */
export function lowerFirst(s: string): string {
  const second = s.charAt(1);
  return second && second === second.toUpperCase() && second !== second.toLowerCase()
    ? s
    : s.charAt(0).toLowerCase() + s.slice(1);
}
