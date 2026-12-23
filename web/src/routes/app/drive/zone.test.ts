import { describe, expect, it } from "vitest";
import { sceneToGeo } from "@/three/geo";
import { inZone, zoneOf } from "./zone";

describe("vùng hoạt động trong cảnh lái", () => {
  const ring = (pts: [number, number][]) =>
    pts.map(([x, z]) => {
      const g = sceneToGeo(x, z);
      return [g.lon, g.lat] as [number, number];
    });
  const zone = zoneOf([
    // Hình chữ L: góc khuyết không thuộc vùng.
    ring([
      [0, 0],
      [20, 0],
      [20, 10],
      [10, 10],
      [10, 20],
      [0, 20],
    ]),
    ring([
      [100, 100],
      [110, 100],
      [110, 110],
    ]),
  ]);
  it("trong, ngoài, góc khuyết và mảnh thứ hai", () => {
    expect(inZone(zone, 5, 5)).toBe(true);
    expect(inZone(zone, 5, 15)).toBe(true);
    expect(inZone(zone, 15, 15)).toBe(false);
    expect(inZone(zone, 108, 103)).toBe(true);
    expect(inZone(zone, 50, 50)).toBe(false);
  });
});
