import { describe, expect, it } from "vitest";
import { aimedAt, zoomFor } from "./aim";

const eye = { x: 0, y: 1.5, z: 0, dx: 1, dy: 0, dz: 0 };

describe("ngắm mã QR", () => {
  it("lấy xe gần giữa khung nhất, bỏ xe quá xa hay ngoài góc nhìn", () => {
    const near = { code: "N-30", x: 2, y: 1.4, z: 0.1 };
    const side = { code: "N-05", x: 2, y: 1.5, z: 0.4 };
    const far = { code: "N-09", x: 6, y: 1.5, z: 0 };
    expect(aimedAt(eye, [side, near, far])?.target.code).toBe("N-30");
    expect(aimedAt(eye, [far])).toBeNull();
    expect(aimedAt(eye, [{ code: "N-01", x: -2, y: 1.5, z: 0 }])).toBeNull();
  });

  it("càng xa càng thu ống kính, không quá mức hẹp nhất và không rộng hơn góc gốc", () => {
    expect(zoomFor(0.4, 0.22, 60)).toBe(60);
    expect(zoomFor(1, 0.22, 60)).toBeGreaterThan(zoomFor(1.6, 0.22, 60));
    expect(zoomFor(5, 0.22, 60)).toBe(17);
  });
});
