import { describe, expect, it } from "vitest";
import { sceneToGeo } from "@/three/geo";
import { Crowd, DELAY_MS } from "./crowd";
import type { OtherDriver } from "./link";
import { compassHeading } from "./physics";

const other = (x: number, over: Partial<OtherDriver> = {}): OtherDriver => ({
  vehicle_code: "N-30",
  ...sceneToGeo(x, 5),
  heading: compassHeading(0),
  speed_kmh: 14.4,
  tilt_deg: 0,
  walker: null,
  waves: 0,
  age_ms: 0,
  ...over,
});

describe("Crowd", () => {
  it("vẽ trễ rồi nội suy giữa hai khung, giữ hướng và tốc độ", () => {
    const c = new Crowd();
    c.take([other(0)], 1000);
    c.take([other(1)], 1250);
    const p = c.at("N-30", 1125 + DELAY_MS);
    expect(p?.x).toBeCloseTo(0.5, 2);
    expect(p?.z).toBeCloseTo(5, 2);
    expect(p?.yaw).toBeCloseTo(0, 2);
    expect(p?.v).toBeCloseTo(4, 2);
  });

  it("khung kế chưa tới thì trôi tiếp một đoạn ngắn rồi dừng", () => {
    const c = new Crowd();
    c.take([other(0)], 1000);
    expect(c.at("N-30", 1200 + DELAY_MS)?.x).toBeCloseTo(0.8, 2);
    expect(c.at("N-30", 9000)?.x).toBeCloseTo(1.6, 2);
  });

  it("đi đường ngắn qua mốc 180 độ, không xoay ngược một vòng", () => {
    const c = new Crowd();
    c.take([other(0, { heading: 275 })], 1000);
    c.take([other(0, { heading: 265 })], 1250);
    const yaw = c.at("N-30", 1125 + DELAY_MS)?.yaw ?? 0;
    expect(Math.abs(Math.cos(yaw))).toBeCloseTo(1, 2);
  });

  it("báo khi có người vào, người ra và người vẫy tay; vẫy trước lúc mình vào thì không báo", () => {
    const c = new Crowd();
    let seen = 0;
    const waved: string[] = [];
    c.watch(() => {
      seen += 1;
    });
    c.onWave = (code) => waved.push(code);
    c.take([other(0, { waves: 3 })], 1000);
    c.take([other(0, { waves: 3 })], 1250);
    c.take([other(0, { waves: 4 })], 1500);
    expect(c.codes()).toEqual(["N-30"]);
    expect(waved).toEqual(["N-30"]);
    c.take([], 1750);
    expect(c.codes()).toEqual([]);
    expect(c.at("N-30", 1750)).toBeNull();
    expect(seen).toBe(2);
  });

  it("xuống xe thì có chỗ người đứng và tốc độ đi bộ", () => {
    const c = new Crowd();
    const at = (x: number) => ({ ...sceneToGeo(x, 7), heading: 0 });
    c.take([other(0, { speed_kmh: 0, walker: at(0) })], 1000);
    c.take([other(0, { speed_kmh: 0, walker: at(0.5) })], 1500);
    const p = c.at("N-30", 1250 + DELAY_MS);
    expect(p?.walker?.x).toBeCloseTo(0.25, 2);
    expect(p?.walker?.v).toBeCloseTo(1, 1);
  });
});
