import { describe, expect, it } from "vitest";
import { sceneToGeo } from "@/three/geo";
import { bays } from "./Fleet";
import { type LiveVehicle, lerpPose, parkedPoses, targetPose } from "./livePose";

const list = bays();
const gd = list.find((b) => b.name === "Bãi giảng đường");
if (!gd) throw new Error("thiếu Bãi giảng đường trong dữ liệu nạp sẵn");

function at(x: number, z: number) {
  return sceneToGeo(x, z);
}

const v = (id: string, code: string, extra: Partial<LiveVehicle> = {}): LiveVehicle => ({
  id,
  code,
  type: "e_scooter",
  status: "available",
  station: "Bãi giảng đường",
  ...at(gd.center.x, gd.center.z),
  ...extra,
});

describe("Xe đỗ trong bãi đứng đúng ô", () => {
  it("mỗi Xe một ô khác nhau trong bãi, xếp theo mã, cùng hướng bãi", () => {
    const poses = parkedPoses([v("b", "N-10"), v("a", "N-2"), v("c", "N-3")], list);
    const a = poses.get("a");
    const b = poses.get("b");
    const c = poses.get("c");
    if (!a || !b || !c) throw new Error("thiếu ô");
    // N-2 gần tâm bãi nhất (lấp từ giữa ra).
    const d = (p: { x: number; z: number }) => Math.hypot(p.x - gd.center.x, p.z - gd.center.z);
    expect(d(a)).toBeLessThanOrEqual(d(c));
    expect(d(c)).toBeLessThanOrEqual(d(b));
    expect(new Set([a, b, c].map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).size).toBe(3);
    expect(a.yaw).toBeCloseTo(b.yaw);
    expect(a.parked).toBe(true);
  });

  it("Xe đang chạy, hay đã đi xa khỏi bãi, thì không vào ô", () => {
    const far = at(gd.center.x + 80, gd.center.z);
    const poses = parkedPoses(
      [v("run", "N-1", { status: "in_trip" }), v("away", "N-4", far)],
      list,
    );
    expect(poses.size).toBe(0);
    const p = targetPose(v("away", "N-4", far), poses, undefined);
    expect(p?.x).toBeCloseTo(gd.center.x + 80, 0);
    expect(p?.parked).toBe(false);
  });
});

describe("Xe chạy theo GPS", () => {
  it("hướng theo chiều đi; đứng yên thì giữ hướng cũ; không có tọa độ thì không vẽ", () => {
    const empty = new Map();
    const east = targetPose(v("x", "N-1", { station: null, ...at(10, 0) }), empty, {
      x: 0,
      z: 0,
      yaw: 1,
      parked: false,
    });
    expect(east?.yaw).toBeCloseTo(0, 1);
    const south = targetPose(v("x", "N-1", { station: null, ...at(0, 10) }), empty, {
      x: 0,
      z: 0,
      yaw: 0,
      parked: false,
    });
    expect(south?.yaw).toBeCloseTo(-Math.PI / 2, 1);
    const still = targetPose(v("x", "N-1", { station: null, ...at(0.1, 0) }), empty, {
      x: 0,
      z: 0,
      yaw: 2,
      parked: false,
    });
    expect(still?.yaw).toBe(2);
    expect(
      targetPose(v("x", "N-1", { station: null, lon: null, lat: null }), empty, undefined),
    ).toBeNull();
  });

  it("nội suy hướng theo đường ngắn nhất", () => {
    const p = lerpPose(
      { x: 0, z: 0, yaw: Math.PI - 0.1, parked: false },
      { x: 10, z: 0, yaw: -Math.PI + 0.1, parked: false },
      0.5,
    );
    expect(p.x).toBe(5);
    expect(Math.abs(Math.abs(p.yaw) - Math.PI)).toBeLessThan(0.01);
  });
});
