import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { vehiclesLeft } from "@/copy/landing";
import { availableAtCampus, HERO_BAY, landingQuota } from "./count";

type PublicMap = components["schemas"]["PublicMapOut"];

const station = (id: string, campus: "A" | "B" | "N") => ({
  id,
  campus,
  name: id,
  lon: 106.64,
  lat: 10.7,
  radius_m: 15,
  capacity: 10,
  available: 0,
});
const vehicle = (code: string, station_id: string | null) => ({
  code,
  vehicle_type: "e_scooter" as const,
  status: "available" as const,
  battery_pct: 80,
  range_m: 20_000,
  lon: 106.64,
  lat: 10.7,
  station_id,
  station_name: null,
});

describe("số xe ở Cơ sở N trên trang mở đầu", () => {
  it("chỉ đếm xe ở các Bãi thuộc Cơ sở N", () => {
    const data = {
      stations: [station("n1", "N"), station("n2", "N"), station("b1", "B")],
      vehicles: [
        vehicle("N-01", "n1"),
        vehicle("N-02", "n2"),
        vehicle("B-01", "b1"),
        vehicle("X-01", null),
      ],
    } as unknown as PublicMap;
    expect(availableAtCampus(data, "N")).toBe(2);
    expect(vehiclesLeft(availableAtCampus(data, "N"))).toBe("Còn 2 xe ở Cơ sở N");
    expect(availableAtCampus(data, "A")).toBe(0);
  });
});

describe("số xe từng bãi của cảnh trang mở đầu", () => {
  it("ghim điện thoại (xe rút gọn, cộng N-05 ở bãi xe chính) bằng số available của từng bãi", () => {
    // Như seed story 3.7: N-05 ở Bãi ký túc xá, không ở Bãi giảng đường.
    const ktx = { ...station("ktx", "N"), name: "Bãi ký túc xá", available: 3 };
    const gd = { ...station("gd", "N"), name: HERO_BAY, available: 2 };
    const data = {
      stations: [ktx, gd, { ...station("b1", "B"), available: 1 }],
      vehicles: [
        vehicle("N-04", "ktx"),
        vehicle("N-05", "ktx"),
        vehicle("N-07", "ktx"),
        vehicle("N-18", "gd"),
        vehicle("N-19", "gd"),
        vehicle("B-01", "b1"),
      ],
    } as unknown as PublicMap;
    const quota = landingQuota(data);
    expect(Object.keys(quota).sort()).toEqual(["Bãi giảng đường", "Bãi ký túc xá"]);
    for (const s of data.stations.filter((st) => st.campus === "N")) {
      const pin = quota[s.name] + (s.name === HERO_BAY ? 1 : 0);
      expect(pin, s.name).toBe(s.available);
    }
  });

  it("bãi xe chính trống thì không ra số âm", () => {
    const data = {
      stations: [{ ...station("gd", "N"), name: HERO_BAY }],
      vehicles: [],
    } as unknown as PublicMap;
    expect(landingQuota(data)[HERO_BAY]).toBe(0);
  });
});
