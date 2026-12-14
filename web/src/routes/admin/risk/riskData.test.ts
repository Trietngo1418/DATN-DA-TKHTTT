import { describe, expect, it } from "vitest";
import {
  chancePct,
  checkText,
  codesText,
  factorsText,
  focusItems,
  type RiskItem,
  trustNumbers,
} from "./riskData";

function item(over: Partial<RiskItem> = {}): RiskItem {
  return {
    vehicle_id: "v1",
    code: "N-31",
    vehicle_type: "e_bike",
    status: "available",
    campus: "N",
    battery_pct: 80,
    rank: 1,
    risk: 0.983,
    factors: [
      { code: "damage_reports_90d", label: "Báo hỏng 90 ngày qua", value: 10, unit: "lần" },
      { code: "falls", label: "Số lần đổ xe", value: 3, unit: "lần" },
    ],
    ...over,
  };
}

describe("màn xe dễ hỏng", () => {
  it("khả năng hỏng làm tròn phần trăm nguyên, không 0% hay 100%", () => {
    expect(chancePct(0.983)).toBe("98%");
    expect(chancePct(0.999)).toBe("99%");
    expect(chancePct(0.001)).toBe("1%");
  });

  it("yếu tố viết bằng lời thường kèm đơn vị, không lộ mã", () => {
    expect(factorsText(item())).toBe("báo hỏng 10 lần trong 90 ngày, đổ 3 lần");
    expect(
      factorsText(
        item({
          factors: [
            { code: "km_since_maintenance", label: "x", value: 252.464, unit: "km" },
            { code: "battery_drain_per_km", label: "x", value: 1.26, unit: "%/km" },
            { code: "la", label: "Yếu tố mới", value: 4.4, unit: "lần" },
          ],
        }),
      ),
    ).toBe("252 km từ lần bảo trì trước, hao 1,3% pin mỗi km, yếu tố mới 4 lần");
  });

  it("việc nên làm theo yếu tố lớn nhất", () => {
    expect(checkText(item())).toBe("xem lại chỗ từng hỏng");
    expect(checkText(item({ factors: [] }))).toBe("kiểm tra tổng quát");
  });

  it("khối đầu: tối đa 3 xe chưa bảo trì, giữ thứ tự", () => {
    const items = [
      item({ code: "A", status: "maintenance" }),
      item({ code: "B" }),
      item({ code: "C", status: "low_battery" }),
      item({ code: "D" }),
      item({ code: "E" }),
    ];
    expect(focusItems(items).map((i) => i.code)).toEqual(["B", "C", "D"]);
    expect(codesText(["N-31"])).toBe("N-31");
    expect(codesText(["N-31", "N-12", "N-13"])).toBe("N-31, N-12 và N-13");
  });

  it("độ tin: số xe trúng làm tròn", () => {
    expect(
      trustNumbers({ top10_hits: 5.71, baseline_hits: 4.14, base_rate: 0.28, passed: true }),
    ).toEqual({ hits: 6, base: 4 });
    expect(trustNumbers(null)).toBeNull();
  });
});
