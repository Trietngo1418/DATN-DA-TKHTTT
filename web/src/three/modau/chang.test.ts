import { describe, expect, it } from "vitest";
import {
  at,
  CLOUD_MID,
  campusHidden,
  cloud,
  dusk,
  EXIT_DRAWN,
  exitDrawn,
  KERB,
  RIDE_LEN,
  riderAt,
  riderQ,
  roadY,
  S_B,
  SET_FROM,
  setVisible,
  toRoad,
} from "./chang";
import { frameAt, unshift } from "./rig";
import { EBIKE_PATH } from "./sabanGeo";
import { STOPS, stopIndex } from "./story";

const S = (id: Parameters<typeof stopIndex>[0]) => STOPS[stopIndex(id)];
const sweep = (a: number, b: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

describe("chặng xe đạp điện N → B", () => {
  it("đổi tọa độ dọc đường ra cảnh rồi ngược lại", () => {
    const [x, z] = at(430, -7);
    const [s, d] = toRoad(x, z);
    expect(s).toBeCloseTo(430, 1);
    expect(d).toBeCloseTo(-7, 1);
  });

  it("xe đứng chờ tới khi bấm mở, đỗ trong sân Cơ sở B khi thẻ chốt hiện, không lùi", () => {
    expect(riderQ(S("6").a)).toBe(0);
    expect(riderQ(S("6b").a)).toBeCloseTo(RIDE_LEN, 6);
    let prev = 0;
    for (const u of sweep(S("6").a, S("6b").b, 200)) {
      expect(riderQ(u)).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = riderQ(u);
    }
    const end = riderAt(RIDE_LEN);
    expect(end.s).toBeGreaterThan(S_B);
    expect(end.turn).toBeCloseTo(Math.PI / 2, 6);
    expect(end.y).toBeCloseTo(roadY(end.s) + KERB, 6);
  });

  it("xe đi liền, không nhảy chỗ giữa hai bước nhỏ", () => {
    for (const q of sweep(0, RIDE_LEN - 0.5, 1600)) {
      const a = riderAt(q);
      const b = riderAt(q + 0.5);
      expect(Math.hypot(a.s - b.s, a.d - b.d)).toBeLessThan(0.6);
    }
  });

  it("chập tối tăng dần rồi về ban ngày sau mây; mây kín đúng lúc đổi cảnh", () => {
    expect(dusk(S("6").b)).toBe(0);
    expect(dusk(S("6b").a)).toBe(1);
    expect(dusk(CLOUD_MID)).toBe(0);
    expect(cloud(CLOUD_MID)).toBeCloseTo(1, 6);
    expect(cloud(S("6b").b)).toBe(0);
    expect(cloud(S("7").a)).toBe(0);
  });

  it("phim trường chỉ hiện từ cú sà xuống tới giữa lớp mây; khuôn viên trở lại sau mây", () => {
    expect(setVisible(S("5c").a)).toBe(false);
    expect(setVisible(S("6").a)).toBe(true);
    expect(setVisible(CLOUD_MID)).toBe(false);
    expect(campusHidden(S("6").b)).toBe(false);
    expect(campusHidden(S("6b").a)).toBe(true);
    expect(campusHidden(S("7").a)).toBe(false);
  });

  it("đoạn tuyến ra đường lớn chỉ vẽ ở 5c", () => {
    expect(exitDrawn(S("5").b)).toBe(0);
    expect(exitDrawn(S("5c").a)).toBeCloseTo(EXIT_DRAWN, 6);
    expect(exitDrawn(SET_FROM)).toBe(0);
    expect(EBIKE_PATH.total).toBeGreaterThan(7000);
  });
});

describe("cú máy của nửa sau", () => {
  it("máy không chìm xuống mặt đường, không giật ở mốc", () => {
    for (const portrait of [false, true]) {
      const us = sweep(S("5c").a, 0.999, 1500);
      let prev = unshift(frameAt(us[0], portrait).pos);
      for (const u of us) {
        const pos = unshift(frameAt(u, portrait).pos);
        expect(pos[1]).toBeGreaterThan(0.6);
        // Đổi cảnh trong mây là chỗ duy nhất máy được nhảy.
        if (Math.abs(u - CLOUD_MID) > 0.002)
          expect(Math.hypot(...pos.map((v, i) => v - prev[i]))).toBeLessThan(20);
        prev = pos;
      }
    }
  });
});
