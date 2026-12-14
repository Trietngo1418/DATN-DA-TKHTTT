// Logic thuần của panel xe (QT-02): chọn lệnh khóa hay mở, khi nào hỏi lại, đọc kết quả lệnh và lý do
// chặn bảo trì từ lỗi API. Không gọi mạng, có test.
import { ApiError } from "@/api/client";
import type { components } from "@/api/schema";

export type VehiclePanelData = components["schemas"]["VehiclePanelOut"];
export type Command = components["schemas"]["CommandOut"];
export type CommandKind = components["schemas"]["CommandKind"];
export type MaintenanceBlock = components["schemas"]["MaintenanceBlock"];

/** Nút khóa/mở: xe đang khóa thì mở, còn lại (mở hoặc chưa rõ) thì khóa. */
export function lockKind(p: Pick<VehiclePanelData, "lock_state">): "lock" | "unlock" {
  return p.lock_state === "locked" ? "unlock" : "lock";
}

/** Khóa xe đang chạy (mở khóa, đang chuyển động hoặc có chuyến) phải qua bước hỏi lại (FR-24). */
export function needsConfirm(
  p: Pick<VehiclePanelData, "lock_needs_confirm">,
  kind: CommandKind,
): boolean {
  return kind === "lock" && p.lock_needs_confirm;
}

export type CommandPhase = "pending" | "succeeded" | "timeout" | "refused";

/** Kết quả lệnh cho panel: hết 30 giây không trả lời khác với xe trả lời "không làm được". */
export function commandPhase(c: Pick<Command, "status" | "acked_at">): CommandPhase {
  if (c.status === "pending") return "pending";
  if (c.status === "succeeded") return "succeeded";
  return c.acked_at ? "refused" : "timeout";
}

const BLOCKS: readonly MaintenanceBlock[] = ["VEHICLE_IN_TRIP", "MAJOR_DAMAGE_OPEN"];

/** Lý do chặn trong lỗi 409 `MAINTENANCE_BLOCKED`; lỗi khác thì null. */
export function blockReasons(error: unknown): MaintenanceBlock[] | null {
  if (!(error instanceof ApiError) || error.code !== "MAINTENANCE_BLOCKED") return null;
  const raw = error.details.reasons;
  if (!Array.isArray(raw)) return [];
  return raw.filter((r): r is MaintenanceBlock => BLOCKS.includes(r as MaintenanceBlock));
}

/** Kỳ bảo trì do Báo hỏng nặng mở (backend ghi `damage:<id>`). */
export function damageIdOfNote(note: string | null | undefined): string | null {
  return note?.startsWith("damage:") ? note.slice("damage:".length) : null;
}

/** Tốc độ một chữ số lẻ, dấu phẩy thập phân: 11 → "11", 10,46 → "10,5". */
export function speedText(kmh: number): string {
  const r = Math.round(kmh * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace(".", ",");
}
