import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import {
  change,
  forecastDeviation,
  hourlyForecast,
  hourlyForecastBand,
  hoursText,
  peakSlotHour,
  periodRange,
  previousRange,
  revenueDriver,
  slotsAtHour,
  stationGaps,
  todoItems,
  tripsPerVehicleDay,
  usableAtPeak,
  utilization,
  vehiclesNeeded,
  weekendShare,
} from "./reportData";

type StationForecast = components["schemas"]["StationForecastOut"];
type Operations = components["schemas"]["OperationsOut"];

const slot = (day: string, h: number, n: number, suggestion = "keep") => ({
  slot_start: `${day}T${String(h).padStart(2, "0")}:00:00+07:00`,
  slot_end: `${day}T${String(h + 3).padStart(2, "0")}:00:00+07:00`,
  predicted_rentals: n,
  predicted_low: Math.max(0, n - 2),
  predicted_high: n + 2,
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
  it("hôm nay theo giờ Việt Nam, kể cả lúc 23 giờ giờ UTC hôm trước", () => {
    const now = new Date("2026-12-13T18:30:00Z"); // 01:30 ngày 14/12 ở Việt Nam
    expect(periodRange("hom-nay", now)).toEqual({ start: "2026-12-14", end: "2026-12-14" });
  });

  it("kỳ nhiều ngày kết thúc ở hôm qua, không lấy ngày đang chạy dở", () => {
    const now = new Date("2026-12-13T18:30:00Z"); // 01:30 ngày 14/12 ở Việt Nam
    expect(periodRange("7", now)).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(periodRange("30", now)).toEqual({ start: "2026-11-14", end: "2026-12-13" });
    // Cùng một ngày, sáng hay tối thì kỳ và kỳ trước không đổi.
    const evening = new Date("2026-12-14T15:00:00Z"); // 22:00 ngày 14/12 ở Việt Nam
    expect(periodRange("7", evening)).toEqual(periodRange("7", now));
    expect(previousRange(periodRange("7", now))).toEqual({
      start: "2026-11-30",
      end: "2026-12-06",
    });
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

  it("khoảng 80% cộng nửa bề rộng các bãi theo căn tổng bình phương", () => {
    const band = hourlyForecastBand(stations, "2026-12-14", null);
    expect(band.low[5]).toBeNull();
    expect(band.high[5]).toBeNull();
    // 15h: hai bãi, mỗi bãi lệch 2 lượt trên khung 3 giờ => căn(2) * 2/3 mỗi giờ.
    expect(band.low[15]).toBeCloseTo(6 - (Math.SQRT2 * 2) / 3);
    expect(band.high[15]).toBeCloseTo(6 + (Math.SQRT2 * 2) / 3);
    expect(band.low[6]).toBeCloseTo(1 / 3);
    const zero = hourlyForecastBand([station("N", [slot("2026-12-14", 9, 0)])], "2026-12-14", null);
    expect(zero.low[9]).toBe(0);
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

describe("thiếu, dư theo bãi và dải Cần làm", () => {
  const load = (id: string, available: number) => ({
    station_id: id,
    name: id,
    campus: "N" as const,
    parked: available,
    available,
    capacity: 10,
    load: available / 10,
  });
  const now = Date.parse("2026-12-14T08:00:00+07:00");
  const fc = [
    station("A", [slot("2026-12-14", 6, 5), slot("2026-12-14", 9, 2.2, "add")]),
    station("B", [slot("2026-12-14", 9, 0.3, "remove")]),
  ];

  it("làm tròn số xe cần lên, dự báo 0 thì không cần xe", () => {
    expect(vehiclesNeeded(2.2)).toBe(3);
    expect(vehiclesNeeded(0.3)).toBe(1);
    expect(vehiclesNeeded(3)).toBe(3);
    expect(vehiclesNeeded(0)).toBe(0);
  });

  it("xếp bãi thiếu nhiều nhất lên đầu, bãi chưa có dự báo cuối", () => {
    const gaps = stationGaps([load("B", 4), load("C", 1), load("A", 1)], fc, now);
    expect(gaps.map((g) => [g.station.station_id, g.gap])).toEqual([
      ["A", -4],
      ["B", 3],
      ["C", null],
    ]);
    expect(gaps[0]?.slot?.slot_start).toContain("T06:00");
  });

  it("dải Cần làm gom bãi thiếu, mở khóa hỏng, xe ngừng, xe nằm yên; tối đa 3 việc", () => {
    const gaps = stationGaps([load("A", 1)], fc, now);
    const flag = { code: "N-12", vehicle_type: "e_scooter" as const, status: "available" as const };
    const o = {
      unlock_failures: [{ ...flag, station: null, hours: null, failed: 2, tries: 3 }],
      not_rentable: { count: 4, total: 37, down_hours: 10, longest: null },
      idle: [
        { ...flag, code: "N-17", station: "Bãi quảng trường", hours: 50, failed: 0, tries: 0 },
      ],
    } as unknown as Operations;
    expect(todoItems(o, gaps).map((t) => t.kind)).toEqual(["shortage", "unlock", "down"]);
    const calm = {
      ...o,
      unlock_failures: [],
      not_rentable: { count: 1, total: 37, down_hours: 1, longest: null },
      idle: [],
    } as unknown as Operations;
    expect(todoItems(calm, [])).toEqual([]);
  });

  it("độ lệch so với dự báo chỉ tính giờ đã qua", () => {
    const f = Array(24).fill(null);
    f[7] = 4;
    f[8] = 4;
    f[9] = 4;
    const a = Array(24).fill(0);
    a[7] = 6;
    a[8] = 3;
    a[9] = 50;
    expect(forecastDeviation(a, f, 9)).toEqual({ ratio: 1 / 8, worstHour: 7 });
    expect(forecastDeviation(a, f, 7)).toBeNull();
  });

  it("giờ ra chữ: phút, giờ, ngày", () => {
    expect(hoursText(0.5)).toBe("30 phút");
    expect(hoursText(5.2)).toBe("5 giờ");
    expect(hoursText(50)).toBe("2 ngày");
  });
});

describe("vì sao doanh thu đổi", () => {
  type Revenue = components["schemas"]["RevenueOut"];
  const line = (
    vehicle_type: string,
    trips: number,
    fares: number,
    prev_trips: number,
    prev_fares: number,
  ) => ({
    vehicle_type,
    trips,
    fares,
    refunds: 0,
    revenue: fares,
    usable_vehicles: 10,
    per_vehicle_day: 0,
    prev_trips,
    prev_fares,
    prev_refunds: 0,
  });

  it("nêu loại xe có thêm chuyến làm doanh thu tăng nhiều nhất", () => {
    const r = {
      refunds: 0,
      by_type: [line("e_scooter", 20, 100_000, 10, 50_000), line("bike", 10, 10_000, 10, 10_000)],
    } as unknown as Revenue;
    expect(revenueDriver(r)).toEqual({ kind: "trips", vehicleType: "e_scooter", amount: 50_000 });
  });

  it("nêu tiền hoàn khi đó là khoản lớn nhất", () => {
    const r = {
      refunds: 30_000,
      by_type: [line("bike", 10, 10_000, 10, 10_000)],
    } as unknown as Revenue;
    expect(revenueDriver(r)).toEqual({ kind: "refunds", amount: -30_000 });
  });

  it("cuối tuần so với ngày thường", () => {
    const days = [
      { day: "2026-12-11", total: 100 },
      { day: "2026-12-12", total: 40 },
      { day: "2026-12-13", total: 60 },
      { day: "2026-12-14", total: 100 },
    ];
    expect(weekendShare(days)).toBe(0.5);
    expect(weekendShare(days.slice(0, 1))).toBeNull();
    // Luật số 0: cuối tuần không thu đồng nào thì không viết câu "bằng 0% ngày thường".
    const idle = days.map((d) =>
      d.day === "2026-12-11" || d.day === "2026-12-14" ? d : { ...d, total: 0 },
    );
    expect(weekendShare(idle)).toBeNull();
  });
});
