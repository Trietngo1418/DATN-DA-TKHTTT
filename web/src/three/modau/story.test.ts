import { describe, expect, it } from "vitest";
import { CHAPTER_IDS } from "./assets";
import {
  blockOpacity,
  CARD_AT,
  chapterAt,
  chapterEntry,
  chapterHash,
  craneMix,
  nearestStop,
  RIDE_COPY_FROM,
  ROW_AT,
  rowAt,
  SLOW_ZONES,
  STOPS,
  scrollFor,
  scrollProgress,
  segmentAt,
  stepProgress,
  stopEntry,
  stopIndex,
  stopOpacity,
  sunMix,
} from "./story";

describe("thước cuộn", () => {
  it("các đoạn dừng tăng dần, không chồng nhau, phủ đủ tám chương theo thứ tự", () => {
    for (let i = 0; i < STOPS.length; i++) {
      expect(STOPS[i].b).toBeGreaterThanOrEqual(STOPS[i].a);
      if (i > 0) {
        expect(STOPS[i].a).toBeGreaterThan(STOPS[i - 1].b);
        expect(STOPS[i].ch).toBeGreaterThanOrEqual(STOPS[i - 1].ch);
      }
    }
    expect(STOPS[0].a).toBe(0);
    expect(STOPS[STOPS.length - 1].b).toBe(1);
    expect([...new Set(STOPS.map((s) => s.ch))]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("chương 4 đứng lâu nhất trong các chương đứng yên", () => {
    const len = (id: string) => {
      const s = STOPS.find((x) => x.id === id);
      return s ? s.b - s.a : 0;
    };
    for (const id of ["1", "2", "5", "5c", "6", "6b"]) expect(len("4")).toBeGreaterThan(len(id));
  });

  it("đoạn dừng và đoạn chuyển", () => {
    expect(segmentAt(0)).toEqual({ kind: "stop", i: 0, k: 0 });
    expect(segmentAt(0.05)).toMatchObject({ kind: "move", i: 0 });
    expect(segmentAt((STOPS[0].b + STOPS[1].a) / 2).k).toBeCloseTo(0.5);
    expect(segmentAt(0.28)).toMatchObject({ kind: "stop", i: 3 });
    expect(segmentAt(1)).toMatchObject({ kind: "stop", i: STOPS.length - 1, k: 1 });
  });

  it("chương theo tiến độ và mốc vào thẳng chương", () => {
    expect(chapterAt(0)).toBe(0);
    expect(chapterAt(0.4)).toBe(4);
    expect(chapterAt(0.595)).toBe(5);
    expect(chapterAt(0.99)).toBe(7);
    expect(chapterEntry(0)).toBe(0);
    expect(chapterEntry(3)).toBe(STOPS[3].a);
    expect(chapterEntry(7)).toBe(1);
    for (let ch = 0; ch < 8; ch++) expect(chapterAt(chapterEntry(ch))).toBe(ch);
    expect(chapterHash(5)).toBe("ra-duong-lon");
    expect(chapterHash(99)).toBe(CHAPTER_IDS[7]);
  });

  it("chữ hiện trong đoạn dừng, tắt ở giữa đoạn chuyển", () => {
    expect(stopOpacity("0", 0)).toBe(1);
    expect(stopOpacity("0", 0.05)).toBe(0);
    expect(stopOpacity("4", 0.41)).toBe(1);
    expect(stopOpacity("4", 0.468)).toBe(0);
    expect(stopOpacity("7", 1)).toBe(1);
  });

  it("nắng xoay trong cú lướt 4 → 5, cú cẩu lên sau đoạn mặt đất chương 5", () => {
    expect(sunMix(0.4)).toBe(0);
    expect(sunMix(0.488)).toBe(1);
    expect(sunMix(0.468)).toBeGreaterThan(0);
    expect(craneMix(0.507)).toBe(0);
    expect(craneMix(0.595)).toBe(1);
  });

  it("vị trí cuộn và tiến độ đổi qua lại", () => {
    expect(scrollProgress(0, 10000, 900)).toBe(0);
    expect(scrollProgress(9100, 10000, 900)).toBe(1);
    expect(scrollProgress(5, 800, 900)).toBe(0);
    expect(scrollProgress(scrollFor(0.3, 10000, 900), 10000, 900)).toBeCloseTo(0.3, 3);
  });
});

describe("làm mượt", () => {
  it("bám tới đích, xuôi hay ngược như nhau", () => {
    let u = 0.1;
    for (let i = 0; i < 300; i++) u = stepProgress(u, 0.2, 1 / 60, false);
    expect(u).toBeCloseTo(0.2, 4);
    for (let i = 0; i < 300; i++) u = stepProgress(u, 0.12, 1 / 60, false);
    expect(u).toBeCloseTo(0.12, 4);
  });

  it("đoạn chạy theo trần khi đích ở gần, phần trước quãng không bị kéo chậm", () => {
    const zone = SLOW_ZONES[0];
    // Trần giả: cả quãng mất 10 giây.
    const rate = () => (zone.b - zone.a) / 10;
    let u = zone.a - 0.03;
    let t = 0;
    while (u < zone.a - 1e-6 && t < 10) {
      u = stepProgress(u, zone.b, 1 / 60, false, rate);
      t += 1 / 60;
    }
    expect(u).toBeCloseTo(zone.a, 6);
    expect(t).toBeLessThan(0.3);
    t = 0;
    while (u < zone.b - 1e-4 && t < 30) {
      u = stepProgress(u, zone.b, 1 / 60, false, rate);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThanOrEqual(9.9);
  });

  it("kéo một phát đi xa hay cuộn ngược thì bay qua quãng có trần", () => {
    const zone = SLOW_ZONES[0];
    const rate = () => (zone.b - zone.a) / 10;
    let u = zone.a - 0.01;
    let t = 0;
    while (u < zone.b && t < 10) {
      u = stepProgress(u, 1, 1 / 60, false, rate);
      t += 1 / 60;
    }
    expect(t).toBeLessThan(1);
    u = zone.b;
    t = 0;
    while (u > zone.a && t < 10) {
      u = stepProgress(u, 0, 1 / 60, false, rate);
      t += 1 / 60;
    }
    expect(t).toBeLessThan(1);
  });

  it("cú cẩu kéo ít nhất 1,5 giây dù cuộn một phát qua hẳn", () => {
    const zone = SLOW_ZONES[1];
    let u = zone.a;
    let t = 0;
    while (u < zone.b - 1e-4 && t < 20) {
      u = stepProgress(u, zone.b + 0.02, 1 / 60, false);
      t += 1 / 60;
    }
    expect(t).toBeGreaterThanOrEqual(1.5);
  });

  it("giảm chuyển động thì nhảy thẳng tới đoạn dừng gần đích", () => {
    expect(stepProgress(0.1, 0.5, 1 / 60, true)).toBe(stopEntry(nearestStop(0.5)));
    expect(stepProgress(0.5, 0.99, 1 / 60, true)).toBe(1);
  });

  it("chữ chương 3 hiện từ lúc xe lăn bánh, liền tới đầu cầu", () => {
    expect(blockOpacity("3", RIDE_COPY_FROM - 0.001)).toBe(0);
    expect(blockOpacity("3", RIDE_COPY_FROM + 0.01)).toBe(1);
    expect(blockOpacity("3", STOPS[stopIndex("3")].a)).toBe(1);
    expect(blockOpacity("3", STOPS[stopIndex("3")].a + 0.01)).toBe(1);
  });

  it("chương 1 soi pin từng xe, giữa đoạn dừng đã xong cả hàng và vẫn còn ở danh sách", () => {
    const s = STOPS[stopIndex("1")];
    expect(rowAt(s.a)).toBe(0);
    expect(rowAt(ROW_AT[1] - 1e-6)).toBe(1);
    expect(rowAt(ROW_AT[1] + 1e-6)).toBe(2);
    const mid = stopEntry(stopIndex("1"));
    expect(rowAt(mid)).toBe(ROW_AT.length);
    expect(CARD_AT).toBeGreaterThan(mid);
    expect(CARD_AT).toBeLessThan(s.b);
  });
});
