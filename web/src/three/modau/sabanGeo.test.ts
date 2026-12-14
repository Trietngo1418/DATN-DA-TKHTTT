import { describe, expect, it } from "vitest";
import { frameAt } from "./rig";
import {
  along,
  BIKE_PATH,
  EBIKE_PATH,
  EXIT_DRAWN,
  exitDrawn,
  plinthHeight,
  riderT,
  routeDrawn,
  U_SWAP,
} from "./sabanGeo";
import { STOPS, stopIndex } from "./story";

const S = (id: Parameters<typeof stopIndex>[0]) => STOPS[stopIndex(id)];

describe("nhịp sa bàn", () => {
  it("đổi mặt nổi sang sa bàn trong cú máy 5c → 6", () => {
    expect(U_SWAP).toBeGreaterThan(S("5c").b);
    expect(U_SWAP).toBeLessThan(S("6").a);
  });

  it("đoạn tuyến ra đường lớn chỉ vẽ ở 5c, tắt khi sa bàn thay chỗ", () => {
    expect(exitDrawn(S("5").b)).toBe(0);
    expect(exitDrawn(S("5c").a)).toBeCloseTo(EXIT_DRAWN, 6);
    expect(exitDrawn(U_SWAP)).toBe(0);
  });

  it("tuyến vẽ xong khi tới đoạn dừng 6, bệ đã nâng đủ", () => {
    expect(routeDrawn(S("6").a)).toBe(1);
    expect(routeDrawn(S("5c").b)).toBe(0);
    expect(plinthHeight(S("6").a)).toBeGreaterThan(0);
  });

  it("xe đạp điện đứng ở N tới hết đoạn 6, tới B ở đoạn 6b", () => {
    expect(riderT(S("6").b)).toBe(0);
    expect(riderT(S("6b").a)).toBeCloseTo(1, 6);
  });

  it("đường đi có chiều dài thật, điểm đầu cuối trùng đầu cuối tuyến", () => {
    expect(EBIKE_PATH.total).toBeGreaterThan(7000);
    expect(BIKE_PATH.total).toBeGreaterThan(1000);
    expect(along(EBIKE_PATH, 0).p).toEqual(EBIKE_PATH.pts[0]);
    expect(along(EBIKE_PATH, 1).p).toEqual(EBIKE_PATH.pts[EBIKE_PATH.pts.length - 1]);
  });
});

describe("cú máy 5c → 6", () => {
  it("máy chỉ lên cao, không sà lại gần khuôn viên (soát 14.15)", () => {
    for (const portrait of [false, true]) {
      let prev = -Infinity;
      for (let i = 0; i <= 40; i++) {
        const u = S("5c").b + ((S("6").a - S("5c").b) * i) / 40;
        const y = frameAt(u, portrait).pos[1];
        expect(y).toBeGreaterThanOrEqual(prev - 1e-6);
        prev = y;
      }
    }
  });
});
