import { describe, expect, it } from "vitest";
import {
  campusVehicles,
  type FleetSnapshot,
  formatClock,
  statusCounts,
  toMapStations,
  toMapVehicles,
  typeCounts,
} from "./fleetData";

const v = (
  code: string,
  campus: "A" | "B" | "N",
  vehicle_type: "e_scooter" | "e_bike" | "bike",
  status: FleetSnapshot["vehicles"][number]["status"],
  pos: [number, number] | null = [106.64, 10.705],
): FleetSnapshot["vehicles"][number] => ({
  id: `id-${code}`,
  code,
  campus,
  vehicle_type,
  status,
  battery_pct: 80,
  station_id: null,
  lon: pos?.[0] ?? null,
  lat: pos?.[1] ?? null,
  last_seen_at: null,
});

const SNAP: FleetSnapshot = {
  at: "2026-12-14T00:00:00Z",
  vehicles: [
    v("N-01", "N", "e_scooter", "available"),
    v("N-02", "N", "e_scooter", "offline"),
    v("N-03", "N", "e_bike", "in_trip"),
    v("N-04", "N", "bike", "maintenance", null),
    v("B-01", "B", "e_scooter", "available"),
  ],
  stations: [
    {
      id: "s1",
      campus: "N",
      name: "Bãi tòa N1",
      lon: 106.64,
      lat: 10.705,
      radius_m: 15,
      capacity: 12,
      parked: 3,
    },
    {
      id: "s2",
      campus: "B",
      name: "Bãi cơ sở B",
      lon: 106.668,
      lat: 10.761,
      radius_m: 15,
      capacity: 10,
      parked: 1,
    },
  ],
};

describe("bản đồ đội xe (FR-22)", () => {
  it("lọc scooter điện của Cơ sở N thì chỉ còn scooter điện của Cơ sở N", () => {
    const out = campusVehicles(SNAP, "N", "e_scooter");
    expect(out.map((x) => x.code)).toEqual(["N-01", "N-02"]);
  });

  it("mọi trạng thái đều có chấm, trừ xe chưa gửi vị trí", () => {
    const dots = toMapVehicles(campusVehicles(SNAP, "N"));
    expect(dots.map((d) => d.status)).toEqual(["available", "offline", "in_trip"]);
    expect(dots[0]).toMatchObject({ id: "id-N-01", vehicleType: "e_scooter" });
  });

  it("ghim bãi mang số đang đỗ trên sức chứa của đúng Cơ sở", () => {
    expect(toMapStations(SNAP, "N")).toEqual([
      expect.objectContaining({ name: "Bãi tòa N1", parked: 3, capacity: 12, radiusM: 15 }),
    ]);
  });

  it("đếm theo sáu trạng thái và theo Loại xe", () => {
    const n = campusVehicles(SNAP, "N");
    expect(statusCounts(n)).toEqual({
      available: 1,
      reserved: 0,
      in_trip: 1,
      low_battery: 0,
      maintenance: 1,
      offline: 1,
    });
    expect(typeCounts(n)).toEqual({ all: 4, e_scooter: 2, e_bike: 1, bike: 1 });
  });

  it("giờ làm mới theo giờ Việt Nam, có giây", () => {
    expect(formatClock(new Date("2026-12-14T00:42:10Z"))).toBe("07:42:10");
  });
});
