// Luật nhỏ của màn Báo hỏng xe phía app (NT-22, story 7.1, 7.3): kiểm form trước khi gửi (khớp
// `POST /me/damage-reports`, server vẫn kiểm lại), giữ tối đa 3 ảnh, câu ghi chú lỗi nhẹ trên thẻ xe.
import type { components } from "@/api/schema";

type DamageCategory = components["schemas"]["DamageCategory"];

export const DAMAGE_PHOTO_MAX = 3;
export const DAMAGE_NOTE_MAX = 1000;

export type DamageProblems = { category?: true; photos?: true; note?: true };

/** Lỗi của form Báo hỏng; rỗng khi gửi được. Cần loại lỗi và ít nhất một ảnh, mô tả không bắt buộc. */
export function damageProblems(
  category: DamageCategory | null,
  photoCount: number,
  note: string,
): DamageProblems {
  const out: DamageProblems = {};
  if (!category) out.category = true;
  if (photoCount < 1) out.photos = true;
  if (note.trim().length > DAMAGE_NOTE_MAX) out.note = true;
  return out;
}

/** Thêm ảnh mới vào cuối, không vượt quá 3 ảnh (ảnh thừa bị bỏ). */
export function addPhotos<T>(current: readonly T[], incoming: readonly T[]): T[] {
  return [...current, ...incoming].slice(0, DAMAGE_PHOTO_MAX);
}

/** Danh sách loại lỗi nhẹ thành một cụm chữ theo bảng chữ thường: "lốp, phanh"; rỗng thì null. */
export function damageList(
  categories: readonly DamageCategory[] | undefined,
  text: Record<DamageCategory, string>,
): string | null {
  if (!categories || categories.length === 0) return null;
  return categories.map((c) => text[c]).join(", ");
}
