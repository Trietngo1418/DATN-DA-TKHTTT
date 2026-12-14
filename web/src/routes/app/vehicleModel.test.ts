import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FRAME_EDGE,
  FRAME_FILL,
  frameSilhouette,
  START_ANGLE,
  silhouetteExtents,
  spinAngles,
  VEHICLE_MODEL,
  VEHICLE_STILL,
} from "./vehicleModel";

const PUBLIC = join(__dirname, "../../../public");

describe("khung 3D của xe", () => {
  it("mỗi Loại xe có GLB và ảnh tĩnh có thật trong public", () => {
    for (const type of ["e_scooter", "e_bike", "bike"] as const) {
      expect(existsSync(join(PUBLIC, VEHICLE_MODEL[type]))).toBe(true);
      expect(existsSync(join(PUBLIC, VEHICLE_STILL[type]))).toBe(true);
    }
  });

  // Một "xe" đơn giản như scooter: cột lái cao 1 ở đầu xe, thân dài 0,9 nằm sát sàn.
  const scooter: number[] = [];
  for (let i = 0; i <= 20; i++) scooter.push(0.3, i / 20, 0);
  for (let i = 0; i <= 20; i++)
    scooter.push(-0.45 + (0.9 * i) / 20, 0.05, 0.08, -0.45 + (0.9 * i) / 20, 0.05, -0.08);
  const view = (f: { distance: number; targetY: number }, aspect: number, fov = 28, pitch = 14) => {
    const tanV = Math.tan((fov * Math.PI) / 360);
    return { tanV, tanH: tanV * aspect, pitch: (pitch * Math.PI) / 180, ...f };
  };

  it("khung rộng: bóng gộp qua mọi góc xoay cao 88% khung, bóng ở góc đầu nằm giữa mà xoay không chạm mép", () => {
    const angles = spinAngles();
    const f = frameSilhouette(scooter, { vfovDeg: 16, aspect: 3.4, pitchDeg: 10, angles });
    const all = silhouetteExtents(scooter, angles, view(f, 3.4, 16, 10));
    expect((all.top - all.bottom) / 2).toBeCloseTo(FRAME_FILL.v, 1);
    expect(all.top).toBeLessThanOrEqual(FRAME_EDGE + 1e-3);
    expect(all.bottom).toBeGreaterThanOrEqual(-FRAME_EDGE - 1e-3);
    const first = silhouetteExtents(scooter, angles.slice(0, 1), view(f, 3.4, 16, 10));
    const touches = all.top > FRAME_EDGE - 0.01 || all.bottom < -FRAME_EDGE + 0.01;
    expect(Math.abs(first.top + first.bottom) / 2 < 0.02 || touches).toBe(true);
    expect((all.right - all.left) / 2).toBeLessThan(FRAME_FILL.h);
  });

  it("khung hẹp: bề ngang xe xoay quyết định, máy quay lùi xa hơn và xe không chạm hai mép", () => {
    const angles = spinAngles();
    const wide = frameSilhouette(scooter, { vfovDeg: 28, aspect: 3.4, pitchDeg: 14, angles });
    const narrow = frameSilhouette(scooter, { vfovDeg: 28, aspect: 0.6, pitchDeg: 14, angles });
    expect(narrow.distance).toBeGreaterThan(wide.distance);
    const e = silhouetteExtents(scooter, angles, view(narrow, 0.6));
    expect((e.right - e.left) / 2).toBeCloseTo(FRAME_FILL.h, 2);
    expect((e.top - e.bottom) / 2).toBeLessThan(FRAME_FILL.v);
  });

  it("máy quay quá gần (có điểm sau lưng máy quay) thì báo không dùng được", () => {
    const e = silhouetteExtents(scooter, [0], view({ distance: 0.1, targetY: 0.5 }, 2));
    expect(e.ok).toBe(false);
  });

  it("góc lấy mẫu bắt đầu từ góc ban đầu và phủ trọn một vòng", () => {
    const a = spinAngles(8);
    expect(a).toHaveLength(8);
    expect(a[0]).toBe(START_ANGLE);
    expect(a[7] - a[0]).toBeCloseTo((7 / 8) * 2 * Math.PI, 9);
  });
});
