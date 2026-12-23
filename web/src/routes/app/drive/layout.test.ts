import { describe, expect, it } from "vitest";
import { bays } from "@/three/scene/Fleet";
import { type IdleCar, parkCars } from "./layout";
import { slotsAt } from "./slot";

const lots = bays().map((b) => ({ id: b.name, x: b.center.x, z: b.center.z }));
const lot = lots.find((l) => l.id === "Bãi ký túc xá") ?? lots[0];
const slots = slotsAt(lot.x, lot.z);
const car = (n: number, at: { x: number; z: number } = lot): IdleCar => ({
  code: `N-${String(n).padStart(2, "0")}`,
  type: "e_scooter",
  lot: lot.id,
  x: at.x,
  z: at.z,
});
const where = (list: ReturnType<typeof parkCars>) => new Map(list.map((c) => [c.code, c.slot]));

describe("sơ đồ xe đỗ", () => {
  it("mỗi xe một ô, thứ tự danh sách không làm đổi sơ đồ", () => {
    const cars = Array.from({ length: 8 }, (_, i) => car(i + 1));
    const a = parkCars([lot], cars);
    expect(new Set(a.map((c) => c.slot)).size).toBe(8);
    expect(where(parkCars([lot], [...cars].reverse()))).toEqual(where(a));
  });

  it("xe báo vị trí trong ô nào thì ở đúng ô đó, kể cả khi bãi đang đông", () => {
    const spot = slots[slots.length - 1];
    const cars = [...Array.from({ length: 6 }, (_, i) => car(i + 1)), car(30, spot)];
    expect(where(parkCars([lot], cars)).get("N-30")).toBe(spot);
  });

  it("không xếp xe vào ô người chơi đang đứng; bãi đầy thì thôi, không chồng xe", () => {
    const cars = Array.from({ length: slots.length + 4 }, (_, i) => car(i + 1));
    const list = parkCars([lot], cars, [slots[2]]);
    expect(list.some((c) => c.slot === slots[2])).toBe(false);
    expect(list).toHaveLength(slots.length - 1);
    expect(new Set(list.map((c) => c.slot)).size).toBe(list.length);
  });

  it("bớt một xe thì phần lớn xe khác giữ nguyên ô", () => {
    const cars = Array.from({ length: 7 }, (_, i) => car(i + 1));
    const before = where(parkCars([lot], cars));
    const after = parkCars([lot], cars.slice(1));
    expect(after.filter((c) => before.get(c.code) !== c.slot).length).toBeLessThanOrEqual(2);
  });
});
