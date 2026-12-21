import { describe, expect, it } from "vitest";
import {
  checkList,
  factorsText,
  kindColumns,
  kindCount,
  kindsText,
  type RiskItem,
  toCheck,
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
    station_name: "Bãi giảng đường",
    damage_kinds: [
      { category: "handlebar", count: 4 },
      { category: "broken", count: 2 },
    ],
    last_repair_at: "2026-12-09T03:00:00Z",
    repairs_90d: 8,
    maintenance_since: null,
    ...over,
  };
}

describe("màn xe dễ hỏng", () => {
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

  it("độ tin: số xe trúng làm tròn", () => {
    expect(
      trustNumbers({ top10_hits: 5.71, baseline_hits: 4.14, base_rate: 0.28, passed: true }),
    ).toEqual({ hits: 5.7, base: 4.1, random: 2.8 });
    expect(trustNumbers(null)).toBeNull();
  });

  it("việc cần kiểm lấy từ loại báo hỏng thật, chỗ lặp lại tính theo số xe", () => {
    expect(kindsText(item())).toBe("tay lái 4, gãy vỡ 2");
    expect(kindsText(item({ damage_kinds: [{ category: "other", count: 3 }] }))).toBe("");
    const cars = [
      item(),
      item({ vehicle_id: "v2", code: "N-25", damage_kinds: [{ category: "handlebar", count: 3 }] }),
      item({ vehicle_id: "v3", code: "A-04", damage_kinds: [{ category: "tire", count: 1 }] }),
    ];
    // Cột: loại lặp lại ở nhiều xe nhất trước (tay lái ở 2 xe), rồi theo tổng số lần.
    expect(kindColumns(cars, cars)).toEqual(["handlebar", "broken", "tire"]);
    // Cột tính trên mọi xe đang lọc: loại chỉ có ở xe ngoài danh sách kiểm vẫn có cột, đứng sau.
    expect(kindColumns(cars, cars.slice(0, 2))).toEqual(["handlebar", "broken", "tire"]);
    expect(kindCount(cars[1], "handlebar")).toBe(3);
    expect(kindCount(cars[1], "tire")).toBe(0);
  });

  it("xe cần kiểm: 10 xe đầu trừ xe đang bảo trì", () => {
    const many = Array.from({ length: 12 }, (_, k) =>
      item({ vehicle_id: `v${k}`, code: `N-${k}`, rank: k + 1 }),
    );
    many[0] = { ...many[0], status: "maintenance" };
    expect(toCheck(many).map((i) => i.rank)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("danh sách chép gom theo bãi, trong bãi giữ thứ hạng, xe ngoài bãi ghi riêng", () => {
    const text = checkList(
      [
        item(),
        item({ code: "N-05", station_name: "Bãi tòa N1", damage_kinds: [] }),
        item({ code: "N-25", damage_kinds: [{ category: "brake", count: 2 }] }),
        item({ code: "B-04", station_name: null }),
      ],
      "Kiểm:",
      "Ngoài bãi",
    );
    expect(text.split("\n")).toEqual([
      "Kiểm:",
      "Bãi giảng đường: N-31 (tay lái 4, gãy vỡ 2), N-25 (phanh 2)",
      "Bãi tòa N1: N-05 (báo hỏng 10 lần trong 90 ngày, đổ 3 lần)",
      "Ngoài bãi: B-04 (tay lái 4, gãy vỡ 2)",
    ]);
  });
});
