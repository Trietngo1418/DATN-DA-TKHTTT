import { Quaternion } from "three";
import { describe, expect, it } from "vitest";
import { deviceQuaternion, lookYaw, StepDetector, walkBy, yawOf } from "./walk";

describe("hướng nhìn theo điện thoại", () => {
  it("cầm dựng đứng thì nhìn ngang, xoay máy thì hướng nhìn xoay theo", () => {
    const q = new Quaternion();
    expect(yawOf(deviceQuaternion(q, 0, 90, 0, 0))).toBeCloseTo(0, 5);
    expect(yawOf(deviceQuaternion(q, 90, 90, 0, 0))).toBeCloseTo(Math.PI / 2, 5);
    // Cầm ngang (màn xoay 90°): vẫn nhìn ra mặt sau máy.
    expect(Number.isFinite(yawOf(deviceQuaternion(q, 0, 0, -90, 90)))).toBe(true);
  });

  it("nhìn thẳng xuống đất vẫn có hướng", () => {
    const q = deviceQuaternion(new Quaternion(), 30, 0, 0, 0);
    expect(yawOf(q)).toBeCloseTo((30 * Math.PI) / 180, 4);
  });
});

describe("đi trong cảnh", () => {
  it("đi tới là đi về phía đang nhìn", () => {
    const yaw = lookYaw(0, 0, 10, 0);
    const p = walkBy({ x: 0, z: 0 }, yaw, 2, 0);
    expect(p.x).toBeCloseTo(2, 5);
    expect(p.z).toBeCloseTo(0, 5);
    // Nhìn về đông thì bên phải là nam (+z).
    expect(walkBy({ x: 0, z: 0 }, yaw, 0, 1).z).toBeCloseTo(1, 5);
  });
});

describe("đếm bước", () => {
  it("đi bốn bước thì đếm bốn, cầm yên thì không", () => {
    const d = new StepDetector();
    let n = 0;
    for (let t = 0; t < 1000; t += 16) if (d.push(9.8 + Math.sin(t) * 0.2, t)) n++;
    expect(n).toBe(0);
    for (let t = 1000; t < 3000; t += 16)
      if (d.push(9.8 + 3 * Math.sin(((t - 1000) / 500) * 2 * Math.PI), t)) n++;
    expect(n).toBe(4);
  });
});
