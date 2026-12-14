// Mức của ô KPI so với ngưỡng (EXPERIENCE.md, Dashboard và KPI). `better: "higher"` cho số
// càng lớn càng tốt (Xe dùng được: vàng dưới 34, đỏ dưới 32); `"lower"` cho số càng nhỏ càng
// tốt (Bãi hết xe: vàng từ 30 phút, đỏ từ 60 phút; Việc quá hạn: đỏ từ 1).

export type KpiLevel = "ok" | "near" | "over";

export type KpiThreshold = {
  /** Mốc chuyển vàng. Bỏ trống thì không có mức vàng. */
  warn?: number;
  /** Mốc chuyển đỏ. */
  alert: number;
  better: "higher" | "lower";
};

export function kpiLevel(value: number, t: KpiThreshold): KpiLevel {
  const worse = (mark: number) => (t.better === "higher" ? value < mark : value >= mark);
  if (worse(t.alert)) return "over";
  if (t.warn !== undefined && worse(t.warn)) return "near";
  return "ok";
}
