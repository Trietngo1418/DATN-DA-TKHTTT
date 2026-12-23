import {
  BoxGeometry,
  type BufferGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
} from "three";
import { describe, expect, it } from "vitest";
import { IDLE, initialState, step } from "./physics";
import { World } from "./world";

const LIMITS = { maxKmh: 25, hardBrake: -4, hardAccel: 3.5, fallTilt: 40 };
const mesh = (name: string, g: BufferGeometry, x = 0, y = 0, z = 0) => {
  const m = new Mesh(g, new MeshBasicMaterial());
  m.name = name;
  m.position.set(x, y, z);
  return m;
};
const flat = () => mesh("ground_base", new PlaneGeometry(200, 200).rotateX(-Math.PI / 2));

function drive(w: World, x: number, z: number, yaw: number, seconds: number) {
  let s = initialState(x, z, yaw);
  let y = 0;
  let crashed = false;
  w.around(x, z);
  for (let i = 0; i < seconds * 120; i++) {
    const r = step(
      s,
      { ...IDLE, throttle: true },
      1 / 120,
      LIMITS,
      (a, b) => {
        const h = w.roll(a, b, y);
        if (h !== null) y = h;
        return h !== null;
      },
      (px, pz, a) => w.shove(px, pz, a, y),
    );
    s = r.state;
    w.around(s.x, s.z);
    crashed ||= r.events.includes("hard_brake");
  }
  return { s, y, crashed };
}

describe("va chạm của màn lái", () => {
  it("đâm thẳng tường thì đầu xe dừng ngay trước mặt tường, tính là phanh gấp", () => {
    const g = new Group();
    g.add(flat(), mesh("walls", new BoxGeometry(0.1, 3, 20), 15, 1.5, 0));
    const { s, crashed } = drive(new World(g, null), 0, 0, 0, 8);
    expect(s.x).toBeGreaterThan(14.2);
    expect(s.x).toBeLessThan(14.95 - 0.5);
    expect(crashed).toBe(true);
  });

  it("tường một mặt nhìn từ phía sau vẫn chặn", () => {
    const g = new Group();
    // Mặt phẳng quay lưng về phía xe: tia dò thường xuyên qua.
    g.add(flat(), mesh("walls", new PlaneGeometry(20, 4).rotateY(Math.PI / 2), 10, 1, 0));
    expect(drive(new World(g, null), 0, 0, 0, 8).s.x).toBeLessThan(10);
  });

  it("quệt xiên thì trượt dọc tường, không đứng khựng, không lọt qua", () => {
    const g = new Group();
    g.add(flat(), mesh("walls", new BoxGeometry(100, 3, 0.1), 30, 1.5, -2));
    const { s } = drive(new World(g, null), 0, 0, 0.35, 8);
    expect(s.z).toBeGreaterThan(-2);
    expect(s.x).toBeGreaterThan(15);
  });

  it("khe rộng hơn xe thì lọt, hẹp hơn thì không", () => {
    const gate = (w: number) => {
      const g = new Group();
      for (const k of [1, -1])
        g.add(mesh("walls", new BoxGeometry(0.2, 3, 10), 10, 1.5, k * (5 + w / 2)));
      g.add(flat());
      return drive(new World(g, null), 0, 0, 0, 8).s.x;
    };
    expect(gate(0.7)).toBeGreaterThan(20);
    expect(gate(0.3)).toBeLessThan(10);
  });

  it("leo được bó vỉa 15 cm, bị thành cao 30 cm trong lớp mặt đất chặn lại", () => {
    const at = (h: number) => {
      const g = new Group();
      g.add(flat(), mesh("ground_square", new BoxGeometry(80, h, 20), 50, h / 2, 0));
      return drive(new World(g, null), 0, 0, 0, 8);
    };
    expect(at(0.15).s.x).toBeGreaterThan(15);
    expect(at(0.15).y).toBeCloseTo(0.15);
    expect(at(0.3).s.x).toBeLessThan(10);
    expect(at(1.8).s.x).toBeLessThan(10);
  });

  it("xuống nước và ra khỏi mép bản đồ thì bị chặn, đi men theo mép cũng không lọt", () => {
    const g = new Group();
    g.add(flat(), mesh("ground_water", new BoxGeometry(20, 0.04, 200), 20, 0, 0));
    const w = new World(g, null);
    for (const yaw of [0, 0.9, 1.4]) expect(drive(w, 5, 0, yaw, 10).s.x).toBeLessThan(10);
    for (const yaw of [Math.PI, 2.2]) expect(drive(w, -92, 0, yaw, 12).s.x).toBeGreaterThan(-100.3);
  });

  it("mái và dầm trên đầu không chặn xe", () => {
    const g = new Group();
    g.add(flat(), mesh("canopy_grey", new BoxGeometry(4, 0.1, 4), 10, 2.8, 0));
    expect(drive(new World(g, null), 0, 0, 0, 8).s.x).toBeGreaterThan(20);
  });
});
