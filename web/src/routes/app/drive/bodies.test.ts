import { describe, expect, it } from "vitest";
import { type Body, bump, HALF, overlap, PERSON, WIDE } from "./bodies";
import { IDLE, initialState, step } from "./physics";

const half = HALF.e_scooter;
const car = (x: number, z: number, yaw = 0): Body => ({ x, z, yaw, half, r: WIDE });
const LIMITS = { maxKmh: 20, hardBrake: -6.5, hardAccel: 4.5, fallTilt: 20 };

/** Giữ ga `s` giây rồi trả trạng thái cuối. */
function ride(x: number, yaw: number, bodies: Body[], s = 6) {
  let st = initialState(x, 0, yaw);
  const events: string[] = [];
  for (let t = 0; t < s; t += 1 / 120) {
    const from = st;
    const r = step(
      st,
      { ...IDLE, throttle: true },
      1 / 120,
      LIMITS,
      () => true,
      (a, b, c) => bump(from, { x: a, z: b, yaw: c }, half, bodies),
    );
    st = r.state;
    events.push(...r.events);
  }
  return { st, events };
}

describe("va chạm giữa người chơi", () => {
  it("chạy thẳng vào xe đang dừng thì đứng lại trước nó, không xuyên qua", () => {
    const { st, events } = ride(0, 0, [car(8, 0)]);
    expect(st.x).toBeLessThan(8 - 2 * half - 2 * WIDE + 0.05);
    expect(st.x).toBeGreaterThan(6);
    expect(events).toContain("hard_brake");
  });

  it("gặp xe nằm ngang đường, xe ngược chiều và người đi bộ cũng dừng", () => {
    expect(ride(0, 0, [car(8, 0, Math.PI / 2)]).st.x).toBeLessThan(8 - half - 2 * WIDE + 0.05);
    expect(ride(0, 0, [car(8, 0, Math.PI)]).st.x).toBeLessThan(8 - 2 * half - 2 * WIDE + 0.05);
    const person: Body = { x: 8, z: 0, yaw: 0, half: 0, r: PERSON };
    expect(ride(0, 0, [person]).st.x).toBeLessThan(8 - half - WIDE - PERSON + 0.05);
  });

  it("chạy song song cách một ô thì không vướng nhau", () => {
    expect(ride(0, 0, [car(8, 0.78)]).st.x).toBeGreaterThan(12);
  });

  it("lỡ chồng lên nhau vì mạng trễ thì vẫn chạy ra được, không lún thêm", () => {
    expect(ride(8.2, 0, [car(8, 0)]).st.x).toBeGreaterThan(12);
    expect(bump(car(8, 0), car(8, 0), half, [car(8, 0)])).toBeNull();
  });

  it("đo độ lún hai chiều như nhau", () => {
    const a = car(0, 0);
    const b = car(0.5, 0.2, 0.7);
    expect(overlap(a, b).deep).toBeCloseTo(overlap(b, a).deep, 6);
    expect(overlap(a, car(5, 0)).deep).toBeLessThan(0);
  });
});
