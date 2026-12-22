import { describe, expect, it } from "vitest";
import { Glide } from "./glide";
import type { MapVehicle } from "./types";

const car = (id: string, lon: number, lat = 10): MapVehicle => ({
  id,
  code: id,
  vehicleType: "e_scooter",
  status: "in_trip",
  position: [lon, lat],
});

describe("chấm xe trượt giữa hai lần báo vị trí", () => {
  it("lần đầu hiện ngay, lần sau trượt đều tới chỗ mới", () => {
    const g = new Glide(1000);
    g.to([car("a", 106)], 0);
    expect(g.frame([car("a", 106)], 0)).toEqual({ vehicles: [car("a", 106)], moving: false });
    const next = [car("a", 106.001)];
    g.to(next, 5000);
    const half = g.frame(next, 5500);
    expect(half.moving).toBe(true);
    expect(half.vehicles[0].position[0]).toBeCloseTo(106.0005, 6);
    expect(g.frame(next, 6000)).toEqual({ vehicles: next, moving: false });
  });

  it("đổi đích giữa chừng thì đi tiếp từ chỗ đang vẽ, xa quá thì nhảy hẳn", () => {
    const g = new Glide(1000);
    g.to([car("a", 106)], 0);
    g.to([car("a", 106.001)], 0);
    g.to([car("a", 106.002)], 500);
    expect(g.frame([car("a", 106.002)], 500).vehicles[0].position[0]).toBeCloseTo(106.0005, 6);
    g.to([car("a", 106.5)], 600);
    expect(g.frame([car("a", 106.5)], 600)).toEqual({ vehicles: [car("a", 106.5)], moving: false });
  });
});
