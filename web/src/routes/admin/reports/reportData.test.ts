import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import {
  change,
  hourlyForecast,
  lotTrouble,
  mainDriver,
  periodRange,
  previousRange,
  quietHours,
  readyShare,
  revenueParts,
  weekendShare,
} from "./reportData";

type StationForecast = components["schemas"]["StationForecastOut"];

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

describe("mốc để so", () => {
  it("tỉ lệ xe sẵn sàng = phút cho thuê được ÷ mọi phút của loại xe", () => {
    const t = { vehicles: 2, available_minutes: 2592 } as never;
    expect(readyShare(t, 1)).toBe(0.9);
    expect(readyShare({ vehicles: 0, available_minutes: 0 } as never, 7)).toBeNull();
  });
  it("bãi hết xe nặng hơn bãi hết chỗ; dưới ngưỡng thì không nêu", () => {
    const st = (name: string, empty_share: number, full_share: number) =>
      ({ name, hours: { by_hour: [], empty_share, full_share } }) as never;
    expect(lotTrouble([st("A", 0, 0.5), st("B", 0, 0.6), st("N", 0.01, 0)])).toEqual({
      kind: "full",
      lots: ["B", "A"],
      share: 0.55,
    });
    expect(lotTrouble([st("A", 0, 0.5), st("N", 0.05, 0)])?.kind).toBe("empty");
    expect(lotTrouble([st("A", 0, 0.05), { name: "X", hours: null } as never])).toBeNull();
  });
  it("hai giờ vắng nhất chỉ tìm trong giờ làm", () => {
    const h = Array(24).fill(5);
    h[3] = 0;
    h[10] = 1;
    h[11] = 2;
    expect(quietHours(h)).toEqual({ from: 10, to: 12 });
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
});

describe("vì sao doanh thu đổi", () => {
  it("ba thừa số nhân lại đúng bằng doanh thu", () => {
    const p = revenueParts(100, 650, 5_000_000);
    expect(p && p.renters * p.tripsEach * p.perTrip).toBeCloseTo(5_000_000);
    expect(revenueParts(0, 0, 0)).toBeNull();
  });
  it("nêu thừa số kéo cùng chiều mạnh nhất, không nêu thừa số đi ngược", () => {
    const prev = { renters: 100, tripsEach: 6, perTrip: 7000 };
    expect(mainDriver({ renters: 95, tripsEach: 4, perTrip: 8000 }, prev)).toBe("tripsEach");
    expect(mainDriver({ renters: 180, tripsEach: 4, perTrip: 8000 }, prev)).toBe("renters");
    expect(mainDriver(prev, prev)).toBeNull();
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
