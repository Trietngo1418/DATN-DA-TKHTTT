import { describe, expect, it } from "vitest";
import type { components } from "@/api/schema";
import { vehiclesLeft } from "@/copy/landing";
import { availableAtCampus } from "./count";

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
