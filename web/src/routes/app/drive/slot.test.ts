import { describe, expect, it } from "vitest";
import { bays, fleetSlots } from "@/three/scene/Fleet";
import { cornersOf, fitIn, mouthOf, openSlots, settle, slotNear, slotsAt } from "./slot";

const all = bays().map((b) => ({ b, slots: slotsAt(b.center.x, b.center.z) }));

describe("ô đỗ", () => {
  it("bốn bãi đều có ô, đứng giữa ô thuận đầu là đạt", () => {
    expect(all).toHaveLength(4);
    for (const { slots } of all) {
      expect(slots.length).toBeGreaterThan(10);
      for (const s of slots) expect(fitIn(s, s)).toBe("ok");
    }
  });
  it("cùng chiều với đàn xe đang đỗ trong cảnh", () => {
    // Xe đàn hướng +X trong mô hình: cột đầu của ma trận là hướng đầu xe.
    for (const f of fleetSlots(40)) {
      const e = f.matrix.elements;
      const s = all.flatMap((a) => a.slots).find((q) => Math.hypot(q.x - e[12], q.z - e[14]) < 0.3);
      if (!s) continue;
      expect(e[0] * s.dx + e[2] * s.dz).toBeGreaterThan(0.99);
      expect(Math.cos(s.yaw)).toBeCloseTo(s.dx, 5);
      expect(-Math.sin(s.yaw)).toBeCloseTo(s.dz, 5);
    }
  });
  it("nằm ngang hay quay đuôi vào trong thì chưa đạt", () => {
    for (const { slots } of all) {
      const s = slots[0];
      expect(fitIn(s, { ...s, yaw: s.yaw + Math.PI / 2 })).toBe("turn");
      expect(fitIn(s, { ...s, yaw: s.yaw + Math.PI })).toBe("turn");
      expect(fitIn(s, { ...s, yaw: s.yaw + 0.3 + 2 * Math.PI })).toBe("ok");
    }
  });
  it("còn ở miệng ô hay đè vạch thì chưa nằm gọn", () => {
    for (const { slots } of all) {
      const s = slots[0];
      expect(fitIn(s, { ...mouthOf(s, 0), yaw: s.yaw })).toBe("move");
      const [a, b] = cornersOf(s);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeCloseTo(2 * s.halfW - 0.12, 5);
      expect(fitIn(s, { x: s.x - s.dz * s.halfW, z: s.z + s.dx * s.halfW, yaw: s.yaw })).toBe(
        "move",
      );
    }
  });
  it("dựng xe: thẳng theo ô, không ra khỏi ô; ở xa thì không có ô nào", () => {
    const s = all[0].slots[0];
    const p = settle(s, { x: s.x - s.dz * 0.25, z: s.z + s.dx * 0.25, yaw: s.yaw + 0.2 });
    expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeCloseTo(0.12, 5);
    expect(p.yaw).toBe(s.yaw);
    expect(slotNear(all[0].slots, s)).toBe(s);
    expect(slotNear(all[0].slots, { x: s.x + 40, z: s.z })).toBeNull();
  });
  it("bỏ ô có miệng nằm dưới ban công hay trong hốc kín", () => {
    const { slots } = all[0];
    const under = mouthOf(slots[0]);
    const shut = mouthOf(slots[1]);
    const close = (p: { x: number; z: number }, x: number, z: number) =>
      Math.hypot(p.x - x, p.z - z);
    const cellAt = (x: number, z: number) => {
      if (close(under, x, z) < 0.1) return { y: 14.8, cost: 1 };
      // Vành chắn quanh miệng ô thứ hai, hở đúng chỗ miệng ô.
      const d = close(shut, x, z);
      return d > 0.8 && d < 3 ? null : { y: 0, cost: 1 };
    };
    const got = openSlots(slots, cellAt, () => true, 40);
    expect(got).not.toContain(slots[0]);
    expect(got).not.toContain(slots[1]);
    expect(got).toContain(slots[slots.length - 1]);
    expect(openSlots(slots, cellAt, () => true)).toHaveLength(3);
  });
});
