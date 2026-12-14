// Dữ liệu màn xe dễ hỏng (QT-08, story 11.5): xe cần kiểm tra trước, khả năng hỏng làm tròn, yếu tố
// viết bằng lời thường. Hàm thuần, có test.
import type { components } from "@/api/schema";
import { RISK_CHECK_TEXT, RISK_FACTOR_TEXT } from "@/copy/risk";
import { formatNumber } from "@/lib/format";

export type RiskList = components["schemas"]["FailureRiskListOut"];
export type RiskItem = components["schemas"]["FailureRiskItemOut"];
type Factor = components["schemas"]["RiskFactorOut"];
type Evaluation = components["schemas"]["RiskEvaluationOut"];

/** Số xe nêu ở khối đầu (luật KPI: tối đa 3 ngoại lệ). */
export const FOCUS = 3;

export function factorText(f: Factor): string {
  const known = RISK_FACTOR_TEXT[f.code];
  if (known) return known(f.value);
  return `${f.label.toLowerCase()} ${formatNumber(Math.round(f.value))} ${f.unit}`.trim();
}

export function factorsText(item: Pick<RiskItem, "factors">): string {
  return item.factors.map(factorText).join(", ");
}

/** Việc nên làm theo yếu tố lớn nhất. */
export function checkText(item: Pick<RiskItem, "factors">): string {
  const top = item.factors[0];
  return (top && RISK_CHECK_TEXT[top.code]) || "kiểm tra tổng quát";
}

/** Xe chưa bảo trì có khả năng hỏng cao nhất: cần kiểm tra trước. */
export function focusItems(items: readonly RiskItem[]): RiskItem[] {
  return items.filter((i) => i.status !== "maintenance").slice(0, FOCUS);
}

/** "N-31", "N-31 và N-12", "N-31, N-12 và N-13". */
export function codesText(codes: readonly string[]): string {
  if (codes.length <= 1) return codes[0] ?? "";
  return `${codes.slice(0, -1).join(", ")} và ${codes[codes.length - 1]}`;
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
