// Điểm lái phía Người thuê (story 10.4, NT-15, NT-17): tóm tắt số lần trừ điểm theo loại, giờ của
// từng lần, điểm trung bình. Điểm và điểm bị trừ do server tính theo trọng số đã chép lên Chuyến.
import type { components } from "@/api/schema";
import { formatDecimal } from "./format";

export type DrivingKind = components["schemas"]["DrivingEventKind"];

/** Thứ tự cố định khi tóm tắt: lỗi nặng điểm trước. */
export const DRIVING_KINDS: readonly DrivingKind[] = [
  "fall",
  "overspeed",
  "hard_brake",
  "hard_accel",
];

/** "2 phanh gấp, 1 tăng tốc gấp" theo số đếm của server; không có lần nào thì null. */
export function drivingSummary(
  counts: Partial<Record<string, number>>,
  text: Record<DrivingKind, string>,
): string | null {
  const parts = DRIVING_KINDS.flatMap((k) => {
    const n = counts[k] ?? 0;
    return n > 0 ? [`${n} ${text[k]}`] : [];
  });
  return parts.length > 0 ? parts.join(", ") : null;
}

const clock = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Ho_Chi_Minh",
});

/** Giờ của một lần trừ điểm, có giây (nhiều lần có thể cùng một phút): "08:12:05". */
export function eventClock(ts: string): string {
  return clock.format(new Date(ts));
}

/** Điểm trung bình một chữ số lẻ: 88.7 → "88,7", 90 → "90". */
export function formatAverage(avg: number): string {
  return formatDecimal(avg);
}
