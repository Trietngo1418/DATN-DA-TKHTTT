import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fitDistance, VEHICLE_MODEL, VEHICLE_STILL } from "./vehicleModel";

const PUBLIC = join(__dirname, "../../../public");

describe("khung 3D của xe", () => {
  it("mỗi Loại xe có GLB và ảnh tĩnh có thật trong public", () => {
    for (const type of ["e_scooter", "e_bike", "bike"] as const) {
      expect(existsSync(join(PUBLIC, VEHICLE_MODEL[type]))).toBe(true);
      expect(existsSync(join(PUBLIC, VEHICLE_STILL[type]))).toBe(true);
    }
  });

  it("khung ngang rộng thì chiều cao quyết định, khung hẹp thì bề ngang xe xoay quyết định", () => {
    const wide = fitDistance(1, 0.8, 28, 3.4);
    const narrow = fitDistance(1, 0.8, 28, 1);
    expect(narrow).toBeGreaterThan(wide);
    // Khung rộng: chiều cao cộng lề vừa khít ở độ sâu nửa bán kính phía trước tâm.
    const tanV = Math.tan((28 * Math.PI) / 360);
    expect(wide).toBeCloseTo(1.15 / (2 * tanV) + 0.4, 6);
    // Khung vuông: xe xoay tới đâu cũng nằm trong bề ngang.
    expect(0.8 * 1.1).toBeLessThanOrEqual((narrow - 0.8) * tanV + 1e-9);
  });
});
