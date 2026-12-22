import { describe, expect, it } from "vitest";
import { ageMinutes, alertWhat, latestByVehicle, roughAge, roughSpan } from "./alertData";

describe("Cảnh báo", () => {
  it("pin yếu kèm số pin lúc phát hiện", () => {
    expect(alertWhat({ kind: "moving_without_trip", detail: {} })).toBe("chạy khi không có chuyến");
    expect(alertWhat({ kind: "low_battery", detail: { battery_pct: 18.4 } })).toBe("pin 18%");
    expect(alertWhat({ kind: "low_battery", detail: {} })).toBe("pin yếu");
  });

  it("mỗi Xe giữ Cảnh báo đang mở mới nhất", () => {
    const m = latestByVehicle([
      { vehicle_id: "a", opened_at: "2026-12-14T01:00:00Z", status: "new", id: "1" },
      { vehicle_id: "a", opened_at: "2026-12-14T02:00:00Z", status: "in_progress", id: "2" },
      { vehicle_id: "a", opened_at: "2026-12-14T03:00:00Z", status: "resolved", id: "3" },
      { vehicle_id: "b", opened_at: "2026-12-14T01:00:00Z", status: "new", id: "4" },
    ]);
    expect([...m.entries()].map(([k, v]) => [k, v.id])).toEqual([
      ["a", "2"],
      ["b", "4"],
    ]);
  });

  it("tuổi tính bằng phút, không âm", () => {
    const at = "2026-12-14T00:00:00Z";
    expect(ageMinutes(at, Date.parse(at) + 15 * 60_000 + 30_000)).toBe(15);
    expect(ageMinutes(at, Date.parse(at) - 60_000)).toBe(0);
  });

  it("khoảng thời gian đọc lướt", () => {
    expect(roughSpan(95)).toBe("1 giờ 35");
    expect(roughSpan(15 * 60 + 41)).toBe("15 giờ");
    expect(roughSpan(26 * 60)).toBe("26 giờ");
    expect(roughAge(3 * 60 + 41)).toBe("3 giờ");
    expect(roughAge(7 * 1440 + 90)).toBe("7 ngày");
    expect(roughAge(0)).toBe("1 phút");
  });
});
