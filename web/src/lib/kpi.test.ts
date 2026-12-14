import { describe, expect, it } from "vitest";
import { kpiLevel } from "./kpi";

describe("kpiLevel", () => {
  it("số càng lớn càng tốt: Xe dùng được cần ít nhất 34, đỏ dưới 32", () => {
    const t = { warn: 34, alert: 32, better: "higher" } as const;
    expect(kpiLevel(35, t)).toBe("ok");
    expect(kpiLevel(34, t)).toBe("ok");
    expect(kpiLevel(33, t)).toBe("near");
    expect(kpiLevel(32, t)).toBe("near");
    expect(kpiLevel(31, t)).toBe("over");
  });

  it("số càng nhỏ càng tốt: Bãi hết xe vàng từ 30 phút, đỏ từ 60 phút", () => {
    const t = { warn: 30, alert: 60, better: "lower" } as const;
    expect(kpiLevel(29, t)).toBe("ok");
    expect(kpiLevel(30, t)).toBe("near");
    expect(kpiLevel(59, t)).toBe("near");
    expect(kpiLevel(60, t)).toBe("over");
  });

  it("không có mốc vàng: Việc quá hạn đỏ từ 1", () => {
    const t = { alert: 1, better: "lower" } as const;
    expect(kpiLevel(0, t)).toBe("ok");
    expect(kpiLevel(1, t)).toBe("over");
  });
});
