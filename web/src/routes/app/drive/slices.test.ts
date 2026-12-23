import { describe, expect, it } from "vitest";
import { findPath, searchPath } from "./path";
import { finish, slice } from "./slices";

function* count(n: number) {
  for (let i = 0; i < n; i++) yield;
  return n;
}

describe("chia lát việc nặng", () => {
  it("mỗi lát dừng khi hết giờ, làm nhiều lát thì xong", () => {
    let t = 0;
    const clock = () => t++;
    const work = count(100);
    expect(slice(work, 5, clock)).toBeNull();
    let turns = 1;
    let done = null;
    while (!done) {
      done = slice(work, 5, clock);
      turns++;
    }
    expect(done.value).toBe(100);
    expect(turns).toBeGreaterThan(10);
  });

  it("tìm đường từng lát ra đúng đường như tìm một mạch", () => {
    // Bức tường dài chắn giữa, chừa lối ở đầu bắc.
    const cell = (x: number, z: number) =>
      Math.abs(x) < 1.5 && z > -20 ? null : { y: 0, cost: 1 };
    const from = { x: -15, z: 0 };
    const to = { x: 15, z: 0 };
    const whole = findPath(from, to, cell);
    const work = searchPath(from, to, cell);
    let part = slice(work, 0);
    let n = 0;
    while (!part) {
      part = slice(work, 0);
      n++;
    }
    expect(n).toBeGreaterThan(50);
    expect(part.value).toEqual(whole);
    expect(finish(searchPath(from, to, cell))).toEqual(whole);
  });
});
