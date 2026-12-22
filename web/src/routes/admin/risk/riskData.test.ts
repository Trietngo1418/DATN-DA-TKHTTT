import { describe, expect, it } from "vitest";
import {
  damageSpots,
  groupOf,
  isChecked,
  mainReason,
  type RiskItem,
  sideReasons,
  toCheck,
  trustNumbers,
} from "./riskData";

const END = "2026-12-15T00:00:00+07:00";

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
      { code: "km_since_maintenance", label: "x", value: 252.464, unit: "km" },
    ],
    station_name: "Bãi giảng đường",
    damage_kinds: [
      { category: "broken", count: 2 },
      { category: "handlebar", count: 4 },
      { category: "other", count: 9 },
    ],
    last_repair_at: "2026-12-09T03:00:00Z",
    repairs_90d: 8,
    maintenance_since: null,
    ...over,
  };
}

describe("màn Nguy cơ hỏng", () => {
  it("lý do chính: báo hỏng lặp lại thì nói đúng chỗ, còn lại theo yếu tố nặng nhất", () => {
    expect(mainReason(item(), END)).toEqual({ pre: "Báo hỏng tay lái", value: "4 lần" });
    expect(mainReason(item({ damage_kinds: [{ category: "tire", count: 1 }] }), END)).toEqual({
      pre: "Báo hỏng",
      value: "10 lần",
    });
    const f = (code: string, value: number, label = "x", unit = "lần") =>
      mainReason(item({ factors: [{ code, label, value, unit }] }), END);
    expect(f("km_since_maintenance", 1252.4)).toEqual({
      pre: "Chạy",
      value: "1.252 km",
      post: "từ lần sửa cuối",
    });
    expect(f("battery_drain_per_km", 1.26)?.value).toBe("1,3%");
    expect(f("la", 4.4, "Yếu tố mới")).toEqual({ pre: "Yếu tố mới", value: "4 lần" });
    expect(mainReason(item({ factors: [] }), END)).toBeNull();
  });

  it("khung bên phải: báo hỏng đã vẽ trên xe thì không lặp, xe vừa kiểm bỏ quãng đường cũ", () => {
    expect(damageSpots(item()).map((k) => k.category)).toEqual(["handlebar", "broken"]);
    expect(sideReasons(item(), END)).toEqual([
      { code: "falls", label: "Đổ xe", value: "3 lần" },
      { code: "km_since_maintenance", label: "Chạy từ lần sửa cuối", value: "252 km" },
    ]);
    expect(sideReasons(item({ last_repair_at: "2026-12-22T03:00:00Z" }), END)).toHaveLength(1);
    expect(sideReasons(item({ damage_kinds: [] }), END)[0]).toEqual({
      code: "damage_reports_90d",
      label: "Báo hỏng",
      value: "10 lần",
    });
  });

  it("dòng xe nói tổng số lần báo hỏng thì khung bên phải cũng có tổng", () => {
    const one = item({ damage_kinds: [{ category: "tire", count: 1 }] });
    expect(mainReason(one, END)?.value).toBe("10 lần");
    expect(sideReasons(one, END)[0]).toMatchObject({ label: "Báo hỏng", value: "10 lần" });
  });

  it("xe vừa kiểm không còn lý do tính từ lần sửa trước", () => {
    const km = { code: "km_since_maintenance", label: "x", value: 258, unit: "km" };
    const falls = { code: "falls", label: "x", value: 3, unit: "lần" };
    const i = { factors: [km, falls], damage_kinds: [] };
    expect(mainReason(item(i), END)?.value).toBe("258 km");
    expect(mainReason(item({ ...i, last_repair_at: "2026-12-22T03:00:00Z" }), END)?.pre).toBe(
      "Đổ xe",
    );
  });

  it("xe kiểm xong sau ngày cuối mô hình học thì rời danh sách", () => {
    expect(isChecked(item(), END)).toBe(false);
    const done = item({ last_repair_at: "2026-12-22T03:00:00Z" });
    expect(isChecked(done, END)).toBe(true);
    expect(isChecked({ ...done, status: "maintenance" }, END)).toBe(false);
    const many = Array.from({ length: 12 }, (_, k) => item({ vehicle_id: `v${k}`, rank: k + 1 }));
    many[0].status = "maintenance";
    many[4] = { ...done, rank: 5 };
    expect(toCheck({ items: many, data_end: END }).map((i) => i.rank)).toEqual([
      2, 3, 4, 6, 7, 8, 9, 10,
    ]);
    // Kiểm xong mà lại có báo hỏng chưa ai nhận: vẫn giữ lại, không chở đi.
    const report = {
      report_id: "r",
      vehicle_id: "v9",
      vehicle_code: "N-31",
      campus: "N" as const,
      category: "tire" as const,
      created_at: "2026-12-22T05:00:00Z",
    };
    const again = [{ ...done, vehicle_id: "v9" }];
    expect(toCheck({ items: again, data_end: END, unclaimed: [report] })).toHaveLength(1);
    expect(toCheck({ items: again, data_end: END, unclaimed: [] })).toEqual([]);
    expect(toCheck(undefined)).toEqual([]);
  });

  it("mỗi xe đúng một nhóm việc", () => {
    const g = (over: Partial<RiskItem>, job?: { todo: boolean }) => groupOf(item(over), job, END);
    const checked = { last_repair_at: "2026-12-22T03:00:00Z" };
    expect(g({})).toBe("todo");
    expect(g({ rank: 11 })).toBe("rest");
    expect(g({ status: "in_trip" }, { todo: true })).toBe("trip");
    expect(g({ status: "maintenance" })).toBe("doing");
    expect(g({ status: "maintenance" }, { todo: true })).toBe("todo");
    expect(g(checked)).toBe("done");
    // Kiểm xong rồi lại bị báo hỏng: quay về việc phải làm.
    expect(g(checked, { todo: true })).toBe("todo");
  });

  it("độ tin: số xe trúng làm tròn", () => {
    expect(
      trustNumbers({ top10_hits: 7.29, baseline_hits: 5.14, base_rate: 0.28, passed: true }),
    ).toEqual({ hits: 7, base: 5 });
    expect(trustNumbers(null)).toBeNull();
  });
});
