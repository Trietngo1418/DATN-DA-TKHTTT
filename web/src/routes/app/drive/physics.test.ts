import { describe, expect, it } from "vitest";
import {
  BOOST,
  bodyTilt,
  CRASH_MS,
  compassHeading,
  type DriveEvent,
  type DriveState,
  easeFall,
  IDLE,
  type Input,
  initialState,
  type Limits,
  LYING_DEG,
  leanFor,
  maxCurve,
  type Probe,
  peak,
  standUp,
  step,
  yawToward,
} from "./physics";

const LIMITS: Limits = { maxKmh: 14, hardBrake: -6.5, hardAccel: 4.5, fallTilt: 16.4 };
const DT = 1 / 60;

function run(
  s: DriveState,
  input: Partial<Input>,
  seconds: number,
  probe?: Probe,
): { s: DriveState; events: DriveEvent[]; minAx: number; maxAx: number } {
  const events: DriveEvent[] = [];
  let minAx = 0;
  let maxAx = 0;
  let cur = s;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    const prevV = cur.v;
    const r = step(cur, { ...IDLE, ...input }, DT, LIMITS, probe);
    const a = (r.state.v - prevV) / DT;
    minAx = Math.min(minAx, a);
    maxAx = Math.max(maxAx, a);
    events.push(...r.events);
    cur = r.state;
  }
  return { s: cur, events, minAx, maxAx };
}

const cruising = () => run(initialState(0, 0, 0), { throttle: true }, 12).s;

describe("lái thử: ga, phanh", () => {
  it("ga thường lên tới tốc độ tối đa mà không báo tăng tốc gấp", () => {
    const r = run(initialState(0, 0, 0), { throttle: true }, 12);
    expect(r.s.v * 3.6).toBeGreaterThan(13);
    expect(r.s.v * 3.6).toBeLessThanOrEqual(14);
    expect(r.events).toEqual([]);
    expect(r.maxAx).toBeLessThan(LIMITS.hardAccel);
    // Đi về hướng đông (+X).
    expect(r.s.x).toBeGreaterThan(20);
    expect(Math.abs(r.s.z)).toBeLessThan(1e-9);
  });

  it("lùi bao lâu rồi nhấn ga cũng chạy tới được", () => {
    for (let back = 0.1; back < 3; back += 0.05) {
      const r = run(initialState(0, 0, 0), { brake: true }, back).s;
      expect(run(r, { throttle: true }, 4).s.v, `lùi ${back.toFixed(2)} giây`).toBeGreaterThan(1);
      expect(run(r, {}, 4).s.v).toBe(0);
    }
  });

  it("vặn hết ga từ chỗ đứng báo một lần tăng tốc gấp", () => {
    const r = run(initialState(0, 0, 0), { throttle: true, boost: true }, 3);
    expect(r.events).toEqual(["hard_accel"]);
    expect(r.maxAx).toBeGreaterThan(LIMITS.hardAccel);
    expect(BOOST).toBeGreaterThan(LIMITS.hardAccel);
  });

  it("vặn hết ga khi đã nhanh thì không vượt ngưỡng", () => {
    const r = run(cruising(), { throttle: true, boost: true }, 2);
    expect(r.events).toEqual([]);
  });

  it("phanh thường không báo, Space báo một lần phanh gấp", () => {
    expect(run(cruising(), { brake: true }, 3).events).toEqual([]);
    const r = run(cruising(), { panic: true }, 3);
    expect(r.events).toEqual(["hard_brake"]);
    expect(r.minAx).toBeLessThan(LIMITS.hardBrake);
    expect(r.s.v).toBe(0);
  });

  it("chạm phanh gấp quá ngắn (dưới 0,1 giây trên ngưỡng) thì không báo", () => {
    expect(run(cruising(), { panic: true }, 0.12).events).toEqual([]);
  });

  it("phanh gấp hai lần cách nhau thì báo hai lần", () => {
    let s = cruising();
    const all: DriveEvent[] = [];
    for (let i = 0; i < 2; i++) {
      const a = run(s, { panic: true }, 2);
      all.push(...a.events);
      s = run(a.s, { throttle: true }, 10).s;
    }
    expect(all).toEqual(["hard_brake", "hard_brake"]);
  });

  it("đứng yên giữ phanh thì dắt lùi chậm", () => {
    const r = run(initialState(0, 0, 0), { brake: true }, 3);
    expect(r.s.v).toBeLessThan(0);
    expect(r.s.v).toBeGreaterThanOrEqual(-1.2);
    expect(r.s.x).toBeLessThan(0);
    expect(r.events).toEqual([]);
  });
});

describe("lái thử: cua, nghiêng, đổ", () => {
  it("góc nghiêng là atan(v²k/g)", () => {
    expect(leanFor(0)).toBe(0);
    expect(leanFor(9.81)).toBeCloseTo(45, 6);
    expect(maxCurve(0)).toBeCloseTo(1 / 2.4);
    expect(maxCurve(8)).toBeLessThan(maxCurve(2));
  });

  it("rẽ trái hết tay lái khi đi chậm: quay về bắc, nghiêng trái, không đổ", () => {
    let s = run(initialState(0, 0, 0), { throttle: true }, 1).s;
    expect(s.v * 3.6).toBeLessThan(10);
    s = run(s, { left: true }, 1.2).s;
    expect(s.yaw).toBeGreaterThan(0.3);
    expect(s.z).toBeLessThan(0);
    expect(s.lean).toBeGreaterThan(2);
    expect(s.lean).toBeLessThan(LIMITS.fallTilt);
    expect(s.down).toBe(0);
  });

  it("cua gắt ở tốc độ tối đa thì đổ về phía đang nghiêng, báo một lần, trượt rồi dừng", () => {
    const r = run(cruising(), { throttle: true, right: true }, 4);
    expect(r.events).toEqual(["fall"]);
    expect(r.s.down).toBe(-1);
    expect(r.s.v).toBe(0);
    expect(bodyTilt(r.s)).toBeCloseTo(-LYING_DEG, 0);
    // Trượt không thành phanh gấp.
    expect(r.minAx).toBeGreaterThan(LIMITS.hardBrake);
    // Đang nằm thì ga không làm xe chạy.
    expect(run(r.s, { throttle: true }, 2).s.v).toBe(0);
  });

  it("R dựng xe: thẳng dần lên, lại chạy được", () => {
    const fallen = run(cruising(), { throttle: true, left: true }, 4).s;
    expect(fallen.down).toBe(1);
    let s = standUp(fallen);
    expect(Math.abs(bodyTilt(s))).toBeGreaterThan(60);
    s = run(s, {}, 1.5).s;
    expect(Math.abs(bodyTilt(s))).toBeLessThan(1);
    s = run(s, { throttle: true }, 2).s;
    expect(s.v).toBeGreaterThan(1);
    expect(standUp(s)).toBe(s);
  });

  it("ngưỡng đổ lấy theo cấu hình truyền vào", () => {
    const loose: Limits = { ...LIMITS, fallTilt: 40 };
    let s = cruising();
    let fell = false;
    for (let i = 0; i < 240; i++) {
      const r = step(s, { ...IDLE, throttle: true, right: true }, DT, loose);
      if (r.events.includes("fall")) fell = true;
      s = r.state;
    }
    expect(fell).toBe(false);
  });

  it("ngã nhanh dần, nảy nhẹ khi chạm đất", () => {
    expect(easeFall(0)).toBe(0);
    expect(easeFall(0.4)).toBeLessThan(0.4);
    expect(easeFall(0.9)).toBeGreaterThan(1);
    expect(easeFall(1)).toBeCloseTo(1, 6);
  });
});

describe("lái thử: va chạm, hướng, đỉnh gia tốc", () => {
  it("chỗ tới không chạy được thì dừng tại chỗ", () => {
    const wall: Probe = (_from, to) => to.x < 5;
    const r = run(initialState(0, 0, 0), { throttle: true }, 8, wall);
    expect(r.s.x).toBeLessThan(5);
    expect(r.s.x).toBeGreaterThan(4);
    expect(r.s.v).toBeLessThan(1);
  });

  it("đâm tường từ 8 km/h là phanh gấp, gia tốc thật vào trạng thái; chạm nhẹ thì không", () => {
    const wall: Probe = (_from, to) => to.x < 5;
    let s = initialState(0, 0, 0);
    let crashAx = 0;
    const events: DriveEvent[] = [];
    for (let i = 0; i < 8 * 60; i++) {
      const r = step(s, { ...IDLE, throttle: true }, DT, LIMITS, wall);
      // Cú đâm đầu tiên; sau đó ga tiếp chỉ nhích rồi chạm nhẹ.
      if (r.blocked && crashAx === 0) {
        crashAx = r.state.realAx;
        expect(s.v).toBeGreaterThanOrEqual(CRASH_MS);
      }
      events.push(...r.events);
      s = r.state;
    }
    expect(events).toEqual(["hard_brake"]);
    expect(crashAx).toBeLessThanOrEqual(LIMITS.hardBrake);
    expect(crashAx).toBeGreaterThanOrEqual(-2 * 9.81);
    // Đứng yên sát tường: gia tốc thật về 0, không báo thêm.
    expect(s.realAx).toBe(0);

    const soft: Probe = (_from, to) => to.x < 0.4;
    const r = run(initialState(0, 0, 0), { throttle: true }, 3, soft);
    expect(r.events).toEqual([]);
    expect(r.s.realAx).toBe(0);
  });

  it("hướng la bàn: đông 90, bắc 0, tây 270", () => {
    expect(compassHeading(0)).toBeCloseTo(90);
    expect(compassHeading(Math.PI / 2)).toBeCloseTo(0);
    expect(compassHeading(Math.PI)).toBeCloseTo(270);
    expect(compassHeading(-Math.PI / 2)).toBeCloseTo(180);
    // Nhìn về phía bắc (−z).
    expect(yawToward(0, 0, 0, -10)).toBeCloseTo(Math.PI / 2);
  });

  it("giữ đỉnh gia tốc theo trị tuyệt đối", () => {
    expect(peak(null, 1)).toBe(1);
    expect(peak(-7, 2)).toBe(-7);
    expect(peak(2, -3)).toBe(-3);
  });
});
