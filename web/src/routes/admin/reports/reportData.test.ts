import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import {
  change,
  hourlyForecast,
  peakSlotHour,
  periodRange,
  previousRange,
  slotsAtHour,
  tripsPerVehicleDay,
  usableAtPeak,
  utilization,
} from "./reportData";

type StationForecast = components["schemas"]["StationForecastOut"];
type Operations = components["schemas"]["OperationsOut"];

const slot = (day: string, h: number, n: number, suggestion = "keep") => ({
  slot_start: `${day}T${String(h).padStart(2, "0")}:00:00+07:00`,
  slot_end: `${day}T${String(h + 3).padStart(2, "0")}:00:00+07:00`,
  predicted_rentals: n,
  suggestion,
  suggestion_label: suggestion,
});

const station = (campus: string, slots: ReturnType<typeof slot>[]): StationForecast =>
  ({
    station_id: campus,
    name: campus,
    campus,
    capacity: 16,
    available: 8,
    slots,
  }) as StationForecast;

describe("kỳ báo cáo", () => {
  it("kỳ kết thúc hôm nay theo giờ Việt Nam, kể cả lúc 23 giờ giờ UTC hôm trước", () => {
    const now = new Date("2026-12-13T18:30:00Z"); // 01:30 ngày 14/12 ở Việt Nam
    expect(periodRange("hom-nay", now)).toEqual({ start: "2026-12-14", end: "2026-12-14" });
    expect(periodRange("7", now)).toEqual({ start: "2026-12-08", end: "2026-12-14" });
  });

  it("kỳ trước cùng số ngày, liền trước", () => {
    expect(previousRange({ start: "2026-12-08", end: "2026-12-14" })).toEqual({
      start: "2026-12-01",
      end: "2026-12-07",
    });
    expect(previousRange({ start: "2026-12-14", end: "2026-12-14" })).toEqual({
      start: "2026-12-13",
      end: "2026-12-13",
    });
  });
});

describe("KPI gộp từ số theo loại xe", () => {
  const ops = {
    start: "2026-12-08",
    end: "2026-12-14",
    trips: 140,
    usable_at_peak: 45,
    vehicles_at_peak: 50,
    by_type: [
      { usable_vehicles: 6, trip_minutes: 300, available_minutes: 3000 },
      { usable_vehicles: 4, trip_minutes: 100, available_minutes: 1000 },
    ],
  } as unknown as Operations;

  it("K8 = Chuyến ÷ xe dùng được ÷ ngày", () => {
    expect(tripsPerVehicleDay(ops)).toBeCloseTo(2);
  });
  it("K9 = phút có chuyến ÷ phút xe chạy được", () => {
    expect(utilization(ops)).toBeCloseTo(0.1);
  });
  it("K1 lúc cao điểm, null khi chưa có cao điểm", () => {
    expect(usableAtPeak(ops)).toBeCloseTo(0.9);
    expect(usableAtPeak({ ...ops, usable_at_peak: null })).toBeNull();
  });
  it("thay đổi so với kỳ trước, null khi kỳ trước bằng 0", () => {
    expect(change(104, 100)).toBeCloseTo(0.04);
    expect(change(5, 0)).toBeNull();
  });
});

describe("dự báo", () => {
  const stations = [
    station("N", [
      slot("2026-12-14", 6, 3),
      slot("2026-12-14", 15, 12, "add"),
      slot("2026-12-15", 15, 9),
    ]),
    station("A", [slot("2026-12-14", 15, 6)]),
  ];

  it("chia khung 3 giờ ra từng giờ và cộng các bãi trong phạm vi", () => {
    const all = hourlyForecast(stations, "2026-12-14", null);
    expect(all[5]).toBeNull();
    expect(all[6]).toBeCloseTo(1);
    expect(all[15]).toBeCloseTo(6);
    expect(all[17]).toBeCloseTo(6);
    expect(all[18]).toBeNull();
    expect(hourlyForecast(stations, "2026-12-14", "N")[15]).toBeCloseTo(4);
  });

  it("khung cao điểm là khung có tổng dự báo cao nhất ngày đầu", () => {
    expect(peakSlotHour(stations)).toBe(15);
    expect(peakSlotHour([])).toBeNull();
  });

  it("lấy khung cùng giờ của từng ngày theo thứ tự", () => {
    const s = slotsAtHour(stations[0].slots, 15);
    expect(s.map((x) => x.slot_start.slice(0, 10))).toEqual(["2026-12-14", "2026-12-15"]);
  });
});
