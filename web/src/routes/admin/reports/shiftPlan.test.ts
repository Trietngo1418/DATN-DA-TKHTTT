import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import {
  campusShortfalls,
  morningSlot,
  shiftDay,
  shiftPlan,
  shiftPlans,
  shortStations,
  slotHours,
  stationDays,
} from "./shiftPlan";

type StationForecast = components["schemas"]["StationForecastOut"];

/** Khung 3 giờ bắt đầu lúc `h` giờ Việt Nam ngày 22/12. */
function slot(h: number, mid: number, low = mid, high = mid) {
  const start = new Date(Date.UTC(2026, 11, 22, h - 7));
  const end = new Date(start.getTime() + 3 * 3_600_000);
  return {
    slot_start: start.toISOString(),
    slot_end: end.toISOString(),
    predicted_rentals: mid,
    predicted_low: low,
    predicted_high: high,
    suggestion: null,
    suggestion_label: null,
  } as unknown as StationForecast["slots"][number];
}

function station(
  name: string,
  campus: string,
  available: number,
  needs: number[],
): StationForecast {
  return {
    station_id: name,
    name,
    campus,
    capacity: 20,
    available,
    slots: needs.map((n, i) => slot(6 + i * 3, n)),
  } as unknown as StationForecast;
}

const DAY = "2026-12-22";

describe("shiftDay", () => {
  it("trước 6h là hôm nay, từ 6h là ngày mai (giờ Việt Nam)", () => {
    expect(shiftDay(new Date("2026-12-21T22:30:00Z"))).toBe("2026-12-22"); // 5h30 ngày 22
    expect(shiftDay(new Date("2026-12-21T23:00:00Z"))).toBe("2026-12-23"); // 6h ngày 22
    expect(shiftDay(new Date("2026-12-21T12:00:00Z"))).toBe("2026-12-22"); // 19h ngày 21
  });
});

describe("shiftPlan", () => {
  const days = stationDays(
    [
      station("Bãi ký túc xá", "N", 2, [10, 11, 6, 9]),
      station("Bãi giảng đường", "N", 12, [5, 4, 3, 13]),
      station("Bãi tòa N1", "N", 6, [3, 4, 2, 8]),
      station("Bãi quảng trường", "N", 4, [6, 3, 1, 2]),
      station("Bãi A1", "A", 9, [1, 1, 1, 1]),
    ],
    DAY,
  );

  it("lấy khung sáng tệ nhất (6h–12h), bỏ khung chiều", () => {
    const ktx = days[0];
    expect(morningSlot(ktx)).toMatchObject({ from: 9, gap: -9 });
  });

  it("bãi thiếu nhiều nhất nhận xe từ bãi cùng cơ sở dư nhiều nhất trước", () => {
    const plan = shiftPlan(days);
    expect(plan?.receiver.st.name).toBe("Bãi ký túc xá");
    expect(plan?.campus).toBe("N");
    expect(plan?.moves.map((m) => [m.from.st.name, m.n])).toEqual([
      ["Bãi giảng đường", 7],
      ["Bãi tòa N1", 2],
    ]);
    expect(plan?.uncovered).toBe(0);
    // Khung tệ nhất là 9h–12h nhưng 6h–9h đã thiếu: phải chở xong trước 6h.
    expect(plan?.by).toBe(6);
    // Hàng biểu đồ: bãi nhận rồi các bãi cho; bãi thiếu không ai lo không vào hình.
    expect(plan?.rows.map((r) => r.st.name)).toEqual([
      "Bãi ký túc xá",
      "Bãi giảng đường",
      "Bãi tòa N1",
    ]);
  });

  it("xe cần kiểm ở bãi cho không được chở: phần dư trừ đi, lệnh luôn làm được", () => {
    const held = [
      ...["N-25", "N-21", "N-27", "N-22"].map((code) => ({
        code,
        station_name: "Bãi giảng đường",
      })),
      ...["N-31", "N-05"].map((code) => ({ code, station_name: "Bãi tòa N1" })),
    ];
    const plan = shiftPlans(days, held)[0];
    // Giảng đường dư 7, bớt 4 xe cần kiểm còn chở 3; tòa N1 dư 2, bớt 2 còn 0 nhưng vẫn có dòng.
    expect(plan.moves.map((m) => [m.from.st.name, m.n, m.held.length])).toEqual([
      ["Bãi giảng đường", 3, 4],
      ["Bãi tòa N1", 0, 2],
    ]);
    expect(plan.uncovered).toBe(6);
    // Bãi khác có phần dư thì lên trước bãi bị ăn hết phần dư.
    const other = shiftPlans(days, held.slice(0, 4))[0];
    expect(other.moves.map((m) => [m.from.st.name, m.n])).toEqual([
      ["Bãi giảng đường", 3],
      ["Bãi tòa N1", 2],
    ]);
  });

  it("không bãi nào dư thì kế hoạch không có chuyến chở và còn thiếu đủ số", () => {
    const plan = shiftPlan(stationDays([station("X", "B", 1, [4, 2])], DAY));
    expect(plan?.moves).toEqual([]);
    expect(plan?.uncovered).toBe(3);
  });

  it("mỗi cơ sở một kế hoạch, cơ sở thiếu nặng nhất trước", () => {
    const plans = shiftPlans(
      stationDays(
        [
          station("B1", "B", 1, [3, 1]),
          station("B2", "B", 6, [1, 1]),
          station("N1", "N", 0, [5, 4]),
          station("N2", "N", 2, [1, 1]),
        ],
        DAY,
      ),
    );
    expect(plans.map((p) => [p.campus, p.receiver.st.name, p.moves.map((m) => m.n)])).toEqual([
      ["N", "N1", [1]],
      ["B", "B1", [2]],
    ]);
  });

  it("không bãi nào thiếu thì null", () => {
    expect(shiftPlan(stationDays([station("X", "B", 9, [4, 2])], DAY))).toBeNull();
  });

  it("khoảng dự báo ra khoảng thiếu: cận trên của dự báo là thiếu nhiều nhất", () => {
    const st = {
      ...station("Y", "N", 2, []),
      slots: [slot(6, 10.2, 8.1, 11.6)],
    } as StationForecast;
    expect(morningSlot(stationDays([st], DAY)[0])).toMatchObject({ gap: -9, low: -10, high: -7 });
  });
});

describe("lưới cả ngày", () => {
  const days = stationDays(
    [
      station("Bãi ký túc xá", "N", 2, [10, 11, 6, 9]),
      station("Bãi giảng đường", "N", 12, [5, 4, 3, 13]),
      station("Bãi A1", "A", 9, [1, 1, 1, 1]),
    ],
    DAY,
  );

  it("cả cơ sở thiếu ở khung nào: mỗi cơ sở một dòng, khung tệ nhất", () => {
    expect(campusShortfalls(days)).toEqual([{ campus: "N", from: 15, to: 18, gap: -8 }]);
  });

  it("cột là các khung của ngày, chỉ liệt kê bãi có khung thiếu", () => {
    expect(slotHours(days).map((s) => s.from)).toEqual([6, 9, 12, 15]);
    expect(shortStations(days).map((s) => s.name)).toEqual(["Bãi ký túc xá", "Bãi giảng đường"]);
    expect(shortStations(days, "Bãi giảng đường").map((s) => s.name)).toEqual([
      "Bãi giảng đường",
      "Bãi ký túc xá",
    ]);
  });
});
