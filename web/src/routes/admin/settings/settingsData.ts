// Luật của màn Cấu hình hệ thống (QT-29, FR-55): bản nháp theo từng khóa, chỉ gửi mục đã đổi, kiểm
// số nguyên và miền hợp lệ ở máy trước khi gửi (backend kiểm lại). Hàm thuần, có test.
import type { components } from "@/api/schema";
import { SETTINGS_TEXT as T } from "@/copy/admin";
import { formatNumber } from "@/lib/format";
import { parseWhole } from "../forms";

export type SettingGroup = components["schemas"]["SettingGroupOut"];
export type SettingItem = components["schemas"]["SettingOut"];

export function draftOf(groups: readonly SettingGroup[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const g of groups) for (const i of g.items) out[i.key] = String(i.value);
  return out;
}

/** Mục đã đổi so với giá trị đang lưu, kèm lỗi theo ô nếu có. */
export function diffDraft(
  groups: readonly SettingGroup[],
  draft: Record<string, string>,
): { values: Record<string, number>; errors: Record<string, string>; changed: number } {
  const values: Record<string, number> = {};
  const errors: Record<string, string> = {};
  let changed = 0;
  for (const g of groups) {
    for (const i of g.items) {
      const raw = draft[i.key] ?? String(i.value);
      if (raw.trim() === String(i.value)) continue;
      changed += 1;
      const n = parseWhole(raw);
      if (raw.trim() === "") errors[i.key] = "required";
      else if (n === null) errors[i.key] = "setting_invalid_type";
      else if (n < i.min || n > i.max) errors[i.key] = "setting_out_of_range";
      else if (n !== i.value) values[i.key] = n;
      else changed -= 1;
    }
  }
  return { values, errors, changed };
}

/** Các ô đã đổi, theo thứ tự trên màn, cho thanh lưu ở đáy: nhãn, giá trị đang lưu, giá trị mới. */
export function changedItems(
  groups: readonly SettingGroup[],
  draft: Record<string, string>,
): { key: string; label: string; from: string; to: string }[] {
  const out: { key: string; label: string; from: string; to: string }[] = [];
  for (const g of groups) {
    for (const i of g.items) {
      const raw = (draft[i.key] ?? String(i.value)).trim();
      if (raw === String(i.value) || parseWhole(raw) === i.value) continue;
      const n = parseWhole(raw);
      out.push({
        key: i.key,
        label: T.keys[i.key] ?? i.key,
        from: withUnit(i.value, i.unit),
        to: n === null ? raw || T.blank : withUnit(n, i.unit),
      });
    }
  }
  return out;
}

export function unitText(unit: string): string {
  return T.units[unit] ?? unit;
}

export function withUnit(n: number, unit: string): string {
  return `${formatNumber(n)} ${unitText(unit)}`;
}

/** Khoảng cho phép, hiện khi đang gõ ở ô đó: "Từ 1 đến 30 phút". */
export function rangeHint(i: SettingItem): string {
  return T.range(formatNumber(i.min), withUnit(i.max, i.unit));
}

/** Ba khối trên màn: các mốc thời gian gom một chỗ thay vì mỗi nhóm một thẻ có đúng một ô. */
export function sectionsOf(
  groups: readonly SettingGroup[],
): { key: keyof typeof T.sections; items: SettingItem[] }[] {
  const items = (pick: (group: string) => boolean) =>
    groups.filter((g) => pick(g.group)).flatMap((g) => g.items);
  return [
    { key: "time" as const, items: items((g) => g !== "driving_score" && g !== "speed_limit") },
    { key: "score" as const, items: items((g) => g === "driving_score") },
    { key: "speed" as const, items: items((g) => g === "speed_limit") },
  ].filter((x) => x.items.length > 0);
}

export function settingFieldText(type: string, i: SettingItem): string {
  if (type === "setting_out_of_range") {
    return T.fieldError.out_of_range(formatNumber(i.min), withUnit(i.max, i.unit));
  }
  if (type === "required" || type === "setting_invalid_type") return T.fieldError[type];
  return T.fieldError.invalid;
}
