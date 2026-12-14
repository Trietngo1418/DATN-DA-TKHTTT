import { describe, expect, it } from "vitest";
import { drivingSummary, eventClock, formatAverage } from "./driving";

const TEXT = {
  hard_brake: "phanh gấp",
  hard_accel: "tăng tốc gấp",
  fall: "đổ xe",
  overspeed: "quá tốc độ",
} as const;

describe("drivingSummary", () => {
  it("chuyến 79 điểm: 2 phanh gấp, 1 tăng tốc gấp", () => {
    expect(drivingSummary({ hard_brake: 2, hard_accel: 1, fall: 0, overspeed: 0 }, TEXT)).toBe(
      "2 phanh gấp, 1 tăng tốc gấp",
    );
  });
  it("đổ xe và quá tốc độ lên trước", () => {
    expect(drivingSummary({ hard_brake: 1, overspeed: 1, fall: 1 }, TEXT)).toBe(
      "1 đổ xe, 1 quá tốc độ, 1 phanh gấp",
    );
  });
  it("chuyến sạch thì null", () => {
    expect(drivingSummary({ hard_brake: 0 }, TEXT)).toBeNull();
    expect(drivingSummary({}, TEXT)).toBeNull();
  });
});

describe("eventClock", () => {
  it("giờ Việt Nam có giây", () => {
    expect(eventClock("2026-11-27T01:12:05Z")).toBe("08:12:05");
  });
});

describe("formatAverage", () => {
  it("một chữ số lẻ kiểu Việt", () => {
    expect(formatAverage(88.7)).toBe("88,7");
    expect(formatAverage(90)).toBe("90");
  });
});
