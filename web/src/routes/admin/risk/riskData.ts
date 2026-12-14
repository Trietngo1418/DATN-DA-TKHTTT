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

/** Xác suất ra phần trăm nguyên, không ghi 0% hay 100% cho một dự báo. */
export function chancePct(risk: number): string {
  return `${Math.min(99, Math.max(1, Math.round(risk * 100)))}%`;
}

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
export function trustNumbers(ev: Evaluation | null): { hits: number; base: number } | null {
  if (!ev) return null;
  return { hits: Math.round(ev.top10_hits), base: Math.round(ev.baseline_hits) };
}
