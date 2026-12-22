import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { morningSlot, shiftDay, slotHours, stationDays } from "./shiftPlan";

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
    vehicles_needed: mid,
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

describe("khung sáng", () => {
  const days = stationDays(
    [
      station("Bãi ký túc xá", "N", 2, [10, 11, 6, 19]),
      station("Bãi giảng đường", "N", 12, [3, 5, 6, 15]),
    ],
    DAY,
  );

  it("số xe cần lấy từ máy chủ; khung sáng tệ nhất (6h–12h), bỏ khung chiều", () => {
    expect(morningSlot(days[0])).toMatchObject({ from: 9, gap: -9 });
    expect(morningSlot(days[1])).toMatchObject({ from: 9, gap: 7 });
  });

  it("có số xe dùng được của bản đồ thì dùng số đó", () => {
    const [st] = stationDays(
      [station("Bãi ký túc xá", "N", 9, [10])],
      DAY,
      new Map([["Bãi ký túc xá", 4]]),
    );
    expect([st.available, st.slots[0].gap]).toEqual([4, -6]);
  });

  it("cột là các khung của ngày", () => {
    expect(slotHours(days).map((s) => s.from)).toEqual([6, 9, 12, 15]);
  });
});
