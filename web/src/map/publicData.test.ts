import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import {
  countByType,
  pricesFor,
  studentPrices,
  toMapStations,
  toMapVehicles,
  toVehicleInfo,
  vehicleInfo,
} from "./publicData";

type PublicMap = components["schemas"]["PublicMapOut"];

const DATA = {
  vehicles: [
    {
      code: "N-05",
      vehicle_type: "e_scooter",
      status: "available",
      battery_pct: 82,
      range_m: 24_000,
      lon: 106.64,
      lat: 10.7,
      station_id: "s1",
      station_name: "Bãi giảng đường",
    },
    {
      code: "N-11",
      vehicle_type: "bike",
      status: "available",
      battery_pct: 100,
      range_m: null,
      lon: 106.641,
      lat: 10.701,
      station_id: "s1",
      station_name: "Bãi giảng đường",
    },
    {
      code: "N-30",
      vehicle_type: "e_bike",
      status: "available",
      battery_pct: 50,
      range_m: 10_000,
      lon: null,
      lat: null,
      station_id: null,
      station_name: null,
    },
  ],
  stations: [
    {
      id: "s1",
      campus: "N",
      name: "Bãi tòa N1",
      lon: 106.642,
      lat: 10.703,
      radius_m: 20,
      capacity: 20,
      available: 9,
    },
  ],
} as unknown as PublicMap;

describe("dữ liệu công khai cho bản đồ", () => {
  it("chỉ xe có vị trí thành chấm, mã xe làm id", () => {
    const v = toMapVehicles(DATA);
    expect(v.map((x) => x.id)).toEqual(["N-05", "N-11"]);
    expect(countByType(v)).toEqual({ all: 2, e_scooter: 1, e_bike: 0, bike: 1 });
  });
  it("thẻ xe: xe đạp không hiện pin", () => {
    expect(vehicleInfo(DATA, "N-05")?.batteryPct).toBe(82);
    expect(vehicleInfo(DATA, "N-11")?.batteryPct).toBeNull();
    expect(vehicleInfo(DATA, "X")).toBeNull();
  });
  it("giá Khách là giá sinh viên", () => {
    const p = studentPrices([
      {
        renter_kind: "staff",
        vehicle_type: "bike",
        unlock_fee: 600,
        per_minute: 120,
        per_km: 240,
        effective_from: "",
      },
      {
        renter_kind: "student",
        vehicle_type: "bike",
        unlock_fee: 500,
        per_minute: 100,
        per_km: 200,
        effective_from: "",
      },
    ] as never);
    expect(p.bike).toEqual({ unlock: 500, perMinute: 100, perKm: 200 });
  });
  it("giá đang hiệu lực: bỏ giá chưa tới ngày, dòng áp dụng gần nhất thắng", () => {
    const row = (from: string, unlock: number) => ({
      renter_kind: "student",
      vehicle_type: "e_scooter",
      unlock_fee: unlock,
      per_minute: 500,
      per_km: 1000,
      effective_from: from,
    });
    const now = new Date("2026-12-01T00:00:00Z");
    const p = studentPrices(
      [
        row("2026-06-01T00:00:00Z", 2500),
        row("2026-01-01T00:00:00Z", 2000),
        row("2027-01-01T00:00:00Z", 3000),
      ] as never,
      now,
    );
    expect(p.e_scooter?.unlock).toBe(2500);
  });
  it("giá theo loại Người thuê: giảng viên, nhân viên thấy giá của mình", () => {
    const rows = [
      {
        renter_kind: "staff",
        vehicle_type: "bike",
        unlock_fee: 600,
        per_minute: 120,
        per_km: 240,
        effective_from: "",
      },
      {
        renter_kind: "student",
        vehicle_type: "bike",
        unlock_fee: 500,
        per_minute: 100,
        per_km: 200,
        effective_from: "",
      },
    ] as never;
    expect(pricesFor(rows, "staff").bike).toEqual({ unlock: 600, perMinute: 120, perKm: 240 });
    expect(pricesFor(rows, "student")).toEqual(studentPrices(rows));
    expect(pricesFor(rows, "staff").e_scooter).toBeUndefined();
  });
  it("thẻ xe từ link QR: cùng cách đổi như chấm trên bản đồ", () => {
    const v = DATA.vehicles[0];
    expect(toVehicleInfo(v)).toEqual(vehicleInfo(DATA, "N-05"));
    expect(toVehicleInfo(DATA.vehicles[1]).batteryPct).toBeNull();
  });
  it("ghim bãi: số xe sẵn sàng, tọa độ theo thứ tự kinh độ, vĩ độ", () => {
    expect(toMapStations(DATA)).toEqual([
      {
        id: "s1",
        name: "Bãi tòa N1",
        position: [106.642, 10.703],
        radiusM: 20,
        available: 9,
        parked: 9,
        capacity: 20,
      },
    ]);
  });
});
