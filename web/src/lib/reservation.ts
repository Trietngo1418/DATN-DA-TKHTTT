// Đếm ngược của panel Xe đang giữ (story 4.6). Mốc hết hạn là `expires_at` của server; server trả
// kèm `seconds_left` tính lúc trả lời, nên mốc trên máy người dùng là lúc nhận + `seconds_left`.
// Cách này không lệch khi đồng hồ điện thoại chạy sai giờ so với server.

export type HeldReservation = { expires_at: string; seconds_left: number };

/** Mốc hết hạn theo đồng hồ máy (ms). `receivedAt` là lúc nhận phản hồi (ms). */
export function localDeadline(r: HeldReservation, receivedAt: number): number {
  if (Number.isFinite(r.seconds_left)) return receivedAt + Math.max(0, r.seconds_left) * 1000;
  // Thiếu `seconds_left` thì lấy thẳng `expires_at` (đúng khi đồng hồ máy khớp server).
  const at = Date.parse(r.expires_at);
  return Number.isFinite(at) ? at : receivedAt;
}

/** Số giây còn giữ tại thời điểm `now`, làm tròn lên, không âm. */
export function secondsLeftAt(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** "09:41"; từ một giờ trở lên thì "1:05:00" (cấu hình giữ dài). */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${rest}`
    : `${String(m).padStart(2, "0")}:${rest}`;
}
