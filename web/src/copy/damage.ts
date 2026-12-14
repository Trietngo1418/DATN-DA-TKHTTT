// Chữ của Báo hỏng: tên loại lỗi, mức, trạng thái phiếu (dùng chung cho app người thuê và web quản trị).
// Tên loại lỗi theo AC story 7.1: lốp, phanh, tay lái, xích/bàn đạp, gãy vỡ, khác.
import type { components } from "@/api/schema";

type DamageCategory = components["schemas"]["DamageCategory"];
type DamageSeverity = components["schemas"]["DamageSeverity"];
type DamageStatus = components["schemas"]["DamageStatus"];

export const DAMAGE_CATEGORIES: readonly DamageCategory[] = [
  "tire",
  "brake",
  "handlebar",
  "chain_pedal",
  "broken",
  "other",
];

export const DAMAGE_CATEGORY_TEXT: Record<DamageCategory, string> = {
  tire: "Lốp",
  brake: "Phanh",
  handlebar: "Tay lái",
  chain_pedal: "Xích, bàn đạp",
  broken: "Gãy vỡ",
  other: "Khác",
};

export const DAMAGE_SEVERITY_TEXT: Record<DamageSeverity, string> = {
  minor: "Nhẹ",
  major: "Nặng",
};

export const DAMAGE_STATUS_TEXT: Record<DamageStatus, string> = {
  new: "Mới",
  in_progress: "Đang xử lý",
  resolved: "Đã xong",
};
