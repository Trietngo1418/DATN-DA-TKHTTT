// Dữ liệu màn xe dễ hỏng (QT-08, story 11.5): xe cần kiểm tra trước, khả năng hỏng làm tròn, yếu tố
// viết bằng lời thường. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { DAMAGE_CATEGORY_TEXT } from "@/copy/damage";
import { RISK_FACTOR_TEXT } from "@/copy/risk";
import { formatNumber } from "@/lib/format";

export type RiskList = components["schemas"]["FailureRiskListOut"];
export type RiskItem = components["schemas"]["FailureRiskItemOut"];
type Factor = components["schemas"]["RiskFactorOut"];
type Evaluation = components["schemas"]["RiskEvaluationOut"];

export function factorText(f: Factor): string {
  const known = RISK_FACTOR_TEXT[f.code];
  if (known) return known(f.value);
  return `${f.label.toLowerCase()} ${formatNumber(Math.round(f.value))} ${f.unit}`.trim();
}

export function factorsText(item: Pick<RiskItem, "factors">): string {
  return item.factors.map(factorText).join(", ");
}

/** Số xe trúng của mô hình và của luật theo km, làm tròn; null khi chưa có lần đánh giá. */
/**
 * Độ trúng của 10 xe đầu, trung bình các mốc kiểm lùi (một chữ số lẻ): theo mô hình, theo luật kiểm sau mỗi N km,
 * và nếu chọn ngẫu nhiên (tỉ lệ nền nhân 10). Điểm từng xe không phải xác suất đã hiệu chỉnh nên màn hình chỉ hiện
 * thứ hạng và ba số này (kiểm lùi 14/12: 10 xe đầu điểm trung bình 88,6% nhưng thật chỉ 57% có báo hỏng).
 */
export function trustNumbers(
  ev: Evaluation | null,
): { hits: number; base: number; random: number } | null {
  if (!ev) return null;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return { hits: r1(ev.top10_hits), base: r1(ev.baseline_hits), random: r1(ev.base_rate * 10) };
}

/** Xe nêu ở câu đầu: chưa bảo trì, không trong chuyến, trong 10 xe đầu (mốc đã được chấm, TOP_K). */
export const TOP = 10;

export function toCheck(items: readonly RiskItem[]): RiskItem[] {
  return items.filter((i) => i.rank <= TOP && i.status !== "maintenance");
}

/** "tay lái 4, gãy vỡ 3" từ loại báo hỏng 90 ngày. Loại "khác" không chỉ ra chỗ cần kiểm nên bỏ. */
export function kindsText(item: Pick<RiskItem, "damage_kinds">): string {
  return item.damage_kinds
    .filter((k) => k.category !== "other")
    .map((k) => `${DAMAGE_CATEGORY_TEXT[k.category].toLowerCase()} ${k.count}`)
    .join(", ");
}

/** Loại hỏng có ở nhiều xe nhất trong danh sách: [["tay lái", 7], ["gãy vỡ", 6]]. */
export function commonKinds(items: readonly RiskItem[], top = 2): [string, number][] {
  const cars = new Map<string, number>();
  // Chỉ loại hỏng lặp lại (từ 2 lần) ở một xe mới tính là "chỗ hỏng lặp lại".
  for (const i of items)
    for (const k of i.damage_kinds)
      if (k.category !== "other" && k.count >= 2)
        cars.set(k.category, (cars.get(k.category) ?? 0) + 1);
  return [...cars.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([c, n]) => [
      DAMAGE_CATEGORY_TEXT[c as keyof typeof DAMAGE_CATEGORY_TEXT].toLowerCase(),
      n,
    ]);
}

/** Danh sách chép cho đội kỹ thuật, gom theo bãi (người kéo xe đi theo bãi), trong bãi giữ thứ hạng. */
export function checkList(items: readonly RiskItem[], head: string, noLot: string): string {
  const lots = new Map<string, string[]>();
  for (const i of items) {
    const lot = i.station_name ?? noLot;
    const why = kindsText(i) || factorsText(i);
    lots.set(lot, [...(lots.get(lot) ?? []), `${i.code} (${why})`]);
  }
  return [head, ...[...lots].map(([lot, cars]) => `${lot}: ${cars.join(", ")}`)].join("\n");
}
