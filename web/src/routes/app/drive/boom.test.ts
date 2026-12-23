import { describe, expect, it } from "vitest";
import { between, boom } from "./boom";

describe("cần máy quay", () => {
  it("tường đứng yên sau lưng thì cần thu về một chỗ, không rung qua lại", () => {
    let now = 1;
    let turns = 0;
    let was = 0;
    for (let i = 0; i < 180; i++) {
      const next = boom(now, 0.35, 1 / 60);
      const d = next - now;
      if (d * was < 0) turns++;
      was = d;
      now = next;
    }
    expect(turns).toBe(0);
    expect(now).toBeCloseTo(0.35, 3);
  });

  it("thu vào nhanh hơn dài ra", () => {
    expect(1 - boom(1, 0.5, 1 / 60)).toBeGreaterThan(3 * (boom(0.5, 1, 1 / 60) - 0.5));
  });

  it("vẽ giữa hai bước: đi đều, quay qua ±180° không xoay ngược", () => {
    const p = between({ x: 0, z: 2, yaw: 3.1 }, { x: 1, z: 4, yaw: -3.1 }, 0.5);
    expect([p.x, p.z]).toEqual([0.5, 3]);
    expect(Math.abs(p.yaw)).toBeGreaterThan(3.1);
  });
});
