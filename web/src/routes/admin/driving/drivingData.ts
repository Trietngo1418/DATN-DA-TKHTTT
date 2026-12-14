// Logic thuần của Điểm lái bên quản trị: gom số lần theo loại kèm điểm trừ theo trọng số đã chép lên
// Chuyến, định dạng điểm một chữ số lẻ. Không gọi mạng, có test.
import type { components } from "@/api/schema";
import { formatDecimal } from "@/lib/format";

export type TripDriving = components["schemas"]["TripDrivingOut"];
export type DrivingEvent = components["schemas"]["DrivingEventOut"];
export type DrivingEventKind = components["schemas"]["DrivingEventKind"];
export type RenterDriving = components["schemas"]["RenterDrivingScoreOut"];

/** Thứ tự đọc: lỗi nặng trước. */
export const KIND_ORDER: readonly DrivingEventKind[] = [
  "fall",
  "overspeed",
  "hard_brake",
  "hard_accel",
];

export type Deduction = {
  kind: DrivingEventKind;
  count: number;
  /** Tổng điểm trừ của loại này; Chuyến chưa đóng (chưa chép trọng số) thì null. */
  points: number | null;
};

/** Các loại có ít nhất một lần, theo `KIND_ORDER`, kèm điểm trừ = số lần × trọng số đã dùng. */
export function deductions(d: Pick<TripDriving, "counts" | "score_weights">): Deduction[] {
  return KIND_ORDER.flatMap((kind) => {
    const count = d.counts[kind] ?? 0;
    if (count <= 0) return [];
    const w = d.score_weights?.[kind];
    return [{ kind, count, points: typeof w === "number" ? count * w : null }];
  });
}

/**
 * Trạng thái của khối điểm lái một Chuyến:
 * - `running`: Chuyến chưa trả xe, điểm tính lúc trả.
 * - `unscored`: đã đóng nhưng không có điểm (Chuyến mẫu tạo thẳng, không qua lúc trả xe).
 * - `scored`: có điểm và trọng số đã chép.
 */
export type TripScoreState = "running" | "unscored" | "scored";

export function tripScoreState(d: Pick<TripDriving, "ended" | "driving_score">): TripScoreState {
  if (!d.ended) return "running";
  return d.driving_score == null ? "unscored" : "scored";
}

/** Có ít nhất một loại thực sự bị trừ điểm (trọng số 0 thì không tính). */
export function hasPenalty(rows: readonly Deduction[]): boolean {
  return rows.some((r) => r.points != null && r.points > 0);
}

/** Điểm lái kiểu Việt: 92 → "92", 86.5 → "86,5". */
export function scoreText(n: number): string {
  return formatDecimal(n);
}
