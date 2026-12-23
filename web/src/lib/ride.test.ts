import { describe, expect, it } from "vitest";
import {
  bestVehicle,
  carsAt,
  type FreeVehicle,
  guestFare,
  type Lot,
  lotName,
  paidAsQuoted,
  pickOrigin,
  placesFrom,
  topupForTrip,
} from "./ride";

const lot = (id: string, campus: string, name: string, available: number, x = 0): Lot =>
  ({ id, campus, name, available, lon: 106.64 + x, lat: 10.7, radius_m: 30, capacity: 20 }) as Lot;
const LOTS = [
  lot("ktx", "N", "Bãi ký túc xá", 4),
  lot("gd", "N", "Bãi giảng đường", 9, 0.003),
  lot("n1", "N", "Bãi tòa N1", 0, 0.001),
  lot("b", "B", "Bãi cổng chính B", 12, 0.05),
];
const car = (code: string, over: Partial<FreeVehicle> = {}): FreeVehicle =>
  ({
    code,
    vehicle_type: "e_scooter",
    status: "available",
    battery_pct: 50,
    station_id: "ktx",
    damage_notes: [],
    ...over,
  }) as FreeVehicle;

describe("carsAt", () => {
  it("chỉ xe thuê được ở đúng bãi, xếp theo loại rồi pin nhiều trước", () => {
    const all = [
      car("N-01", { battery_pct: 30 }),
      car("N-11", { vehicle_type: "bike" }),
      car("N-02", { battery_pct: 90 }),
      car("N-03", { station_id: "gd" }),
      car("N-04", { status: "reserved" as FreeVehicle["status"] }),
    ];
    expect(carsAt(all, "ktx").map((v) => v.code)).toEqual(["N-02", "N-01", "N-11"]);
  });
});

describe("pickOrigin", () => {
  it("bãi tự chọn thắng, rồi vị trí thật, rồi bãi trả xe lần trước, rồi bãi N nhiều xe nhất", () => {
    const at = [106.64, 10.7] as const;
    expect(pickOrigin(LOTS, { chosen: "b", at })?.lot.id).toBe("b");
    expect(pickOrigin(LOTS, { at })).toMatchObject({ lot: { id: "ktx" }, here: true });
    expect(pickOrigin(LOTS, { lastLotName: "Bãi cổng chính B" })?.lot.id).toBe("b");
    expect(pickOrigin(LOTS, {})?.lot.id).toBe("gd");
  });
  it("bãi trả xe lần trước đã hết xe thì bỏ qua; ở xa mọi bãi thì không ghi là đang ở đó", () => {
    expect(pickOrigin(LOTS, { lastLotName: "Bãi tòa N1" })?.lot.id).toBe("gd");
    expect(pickOrigin(LOTS, { at: [106.6, 10.7] })?.here).toBe(false);
    expect(pickOrigin([], {})).toBeNull();
  });
});

describe("placesFrom", () => {
  const ways = new Map([
    ["gd", { length_m: 290 }],
    ["n1", { length_m: 410 }],
  ]);
  it("cùng Cơ sở trước theo đường đi thật, không có bãi đang đứng", () => {
    const p = placesFrom(LOTS, LOTS[0], ways);
    expect(p.same.map((l) => l.id)).toEqual(["gd", "n1"]);
    expect(p.other.map((l) => l.id)).toEqual(["b"]);
  });
  it("scooter không có nơi ở Cơ sở khác; Cơ sở một bãi thì trả lại chỗ cũ", () => {
    expect(placesFrom(LOTS, LOTS[0], ways, "e_scooter").other).toEqual([]);
    expect(placesFrom(LOTS, LOTS[3], ways, "e_scooter").same.map((l) => l.id)).toEqual(["b"]);
  });
});

describe("chọn xe và tiền", () => {
  it("xe lành trước, rồi pin nhiều nhất", () => {
    const cars = [
      car("N-01", { battery_pct: 95, damage_notes: ["brake"] }),
      car("N-02", { battery_pct: 80 }),
      car("N-03", { battery_pct: 60 }),
      car("N-09", { battery_pct: 99, station_id: "gd" }),
    ];
    expect(bestVehicle(cars, "ktx", "e_scooter")?.code).toBe("N-02");
    expect(bestVehicle(cars, "ktx", "bike")).toBeNull();
  });
  it("giá cho Khách khớp công thức server", () => {
    // 2.000 + 2 phút × 500 + 289 m × 1.000đ/km
    const p = { unlock: 2000, perMinute: 500, perKm: 1000 };
    expect(guestFare(p, { length_m: 289, duration_s: 116 })).toBe(3289);
  });
  it("ví thiếu thì nạp tròn 10.000đ, đủ cả mức mở khóa lẫn cước", () => {
    expect(topupForTrip(31_268, 3_289)).toBeNull();
    expect(topupForTrip(5_000, 3_289)).toEqual({ need: 10_000, topup: 10_000 });
    expect(topupForTrip(12_000, 26_400)).toEqual({ need: 26_400, topup: 20_000 });
  });
  it("chỉ nói trả đúng số đã báo khi hai số bằng nhau", () => {
    expect(paidAsQuoted({ estimated_fare: 3289, fare: { total: 3289 } })).toBe(true);
    expect(paidAsQuoted({ estimated_fare: 3289, fare: { total: 3790 } })).toBe(false);
    expect(paidAsQuoted({ estimated_fare: null, fare: { total: 3289 } })).toBe(false);
  });
  it("tên bãi trong câu", () => {
    expect(lotName(LOTS[0], LOTS)).toBe("ký túc xá");
    expect(lotName(LOTS[3], LOTS)).toBe("Cơ sở B");
  });
});
