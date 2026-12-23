import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import { describe, expect, it } from "vitest";
import { VEHICLE_TYPES, type VehicleType } from "@/lib/vehicleDot";
import { SPEC } from "./machine";
import { type DriveState, IDLE, type Input, initialState, step } from "./physics";
import { World } from "./world";

const limits = (t: VehicleType) => ({
  maxKmh: SPEC[t].topKmh,
  hardBrake: -6.5,
  hardAccel: 4.5,
  fallTilt: 16.4,
  feel: SPEC[t].feel,
});
function ride(t: VehicleType, input: Partial<Input>, seconds: number, from?: DriveState) {
  let s = from ?? initialState(0, 0, 0);
  const events: string[] = [];
  for (let i = 0; i < seconds * 120; i++) {
    const r = step(s, { ...IDLE, ...input }, 1 / 120, limits(t));
    s = r.state;
    events.push(...r.events);
  }
  return { s, events };
}

describe("ba loại xe lái được", () => {
  it("xe đạp lên tốc độ chậm hơn xe đạp điện, xe đạp điện chậm hơn scooter", () => {
    const at = VEHICLE_TYPES.map((t) => ride(t, { throttle: true }, 2).s.v);
    const [scooter, ebike, bike] = at;
    expect(bike).toBeLessThan(ebike);
    expect(ebike).toBeLessThan(scooter);
  });

  it("đạp hết sức không bị ghi tăng tốc gấp, bóp phanh hết cỡ thì xe nào cũng bị ghi", () => {
    expect(ride("bike", { throttle: true, boost: true }, 4).events).toEqual([]);
    expect(ride("e_bike", { throttle: true, boost: true }, 2).events).toEqual(["hard_accel"]);
    for (const t of ["bike", "e_bike"] as const) {
      const { s } = ride(t, { throttle: true }, 12);
      expect(ride(t, { panic: true }, 1, s).events).toEqual(["hard_brake"]);
    }
  });

  it("xe đạp ở tốc độ cao nhất bẻ hết lái vẫn không đổ", () => {
    const { s } = ride("bike", { throttle: true }, 20);
    expect(ride("bike", { throttle: true, left: true }, 6, s).events).toEqual([]);
  });

  it("thân xe đạp dài hơn nên chạm tường sớm hơn scooter", () => {
    const mesh = (name: string, g: BufferGeometry, x = 0, y = 0) => {
      const m = new Mesh(g, new MeshBasicMaterial());
      m.name = name;
      m.position.set(x, y, 0);
      return m;
    };
    const scene = () => {
      const g = new Group();
      g.add(
        mesh("ground_base", new PlaneGeometry(60, 60).rotateX(-Math.PI / 2)),
        mesh("walls", new BoxGeometry(0.1, 3, 20), 5, 1.5),
      );
      return g;
    };
    const hit = (t: VehicleType) => {
      const w = new World(scene(), null, SPEC[t]);
      w.around(4.3, 0);
      return w.shove(4.3, 0, 0, 0);
    };
    expect(hit("e_scooter")).toBeNull();
    expect(hit("bike")?.x).toBeCloseTo(4.95 - 0.63 - 0.19, 2);
  });
});
