import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDistance,
  formatDuration,
  formatFareBreakdown,
  formatMoney,
  formatMoneyShort,
  formatNumber,
  formatPercent,
  formatPercentFromRatio,
  formatRatio,
  formatTime,
  formatWait,
  formatWalkDistance,
} from "./format";

describe("format", () => {
  it("tiền là số nguyên đồng, chấm ngăn nghìn, đ thường, dấu trừ thật", () => {
    expect(formatMoney(3500)).toBe("3.500đ");
    expect(formatMoney(0)).toBe("0đ");
    expect(formatMoney(-2000)).toBe("−2.000đ");
    expect(formatMoney(1234.6)).toBe("1.235đ");
  });

  it("quãng đường theo km, một chữ số lẻ, dấu phẩy", () => {
    expect(formatDistance(500)).toBe("0,5 km");
    expect(formatDistance(1250)).toBe("1,3 km");
    expect(formatDistance(12000)).toBe("12 km");
    expect(() => formatDistance(-1)).toThrow(RangeError);
  });

  it("tiền lớn rút gọn, dưới một triệu giữ đồng", () => {
    expect(formatMoneyShort(9_200_000)).toBe("9,2 triệu");
    expect(formatMoneyShort(950_000)).toBe("950.000đ");
    expect(formatMoneyShort(1_500_000_000)).toBe("1,5 tỷ");
  });

  it("tỉ lệ và giờ theo Asia/Ho_Chi_Minh", () => {
    expect(formatRatio(33, 37)).toBe("33/37");
    expect(formatTime(new Date("2026-01-01T07:05:00Z"))).toBe("14:05");
    expect(formatTime("2026-01-01T17:30:00Z")).toBe("00:30");
  });

  it("thời lượng và tuổi việc chờ", () => {
    expect(formatDuration(45)).toBe("45 phút");
    expect(formatDuration(120)).toBe("2 giờ");
    expect(formatWait(130)).toBe("chờ 2 giờ 10");
  });

  it("dòng cách tính Cước bằng tiền", () => {
    expect(
      formatFareBreakdown({
        unlockFee: 2000,
        minuteFee: 1000,
        minutes: 2,
        distanceFee: 500,
        meters: 500,
      }),
    ).toBe("2.000đ mở khóa + 1.000đ (2 phút) + 500đ (0,5 km)");
  });

  it("không bao giờ ra kiểu sai của DESIGN.md", () => {
    for (const s of [formatMoney(2900), formatMoneyShort(9_200_000), formatMoneyShort(12_000)]) {
      expect(s).not.toMatch(/Đ|k$|TR/);
    }
  });

  it("biên: âm làm tròn về 0, ngưỡng tỷ sau khi làm tròn, phút qua formatNumber", () => {
    expect(formatNumber(-0.4)).toBe("0");
    expect(formatMoney(-0.4)).toBe("0đ");
    expect(formatMoneyShort(999_950_000)).toBe("1 tỷ");
    expect(formatMoneyShort(999_940)).toBe("999.940đ");
    expect(formatMoneyShort(999_960)).toBe("999.960đ");
    expect(formatMoneyShort(999_960_000)).toBe("1 tỷ");
    expect(
      formatFareBreakdown({ unlockFee: 0, minuteFee: 0, minutes: 1500, distanceFee: 0, meters: 0 }),
    ).toContain("(1.500 phút)");
  });

  it("số và ngày hỏng ném RangeError thay vì in NaN", () => {
    expect(() => formatMoney(Number.NaN)).toThrow(RangeError);
    expect(() => formatMoneyShort(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => formatDuration(Number.NaN)).toThrow(RangeError);
    expect(() => formatTime("không phải ngày")).toThrow(RangeError);
    expect(formatDate("2026-01-01T17:30:00Z")).toBe("02/01/2026");
  });

  it("phần trăm: thang 0–100 và thang 0–1 tách hai hàm", () => {
    expect(formatPercent(1)).toBe("1%");
    expect(formatPercent(0.28)).toBe("0,3%");
    expect(formatPercent(0.01)).toBe("0,1%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(82)).toBe("82%");
    expect(formatPercentFromRatio(0.82)).toBe("82%");
  });

  it("khoảng cách đi bộ theo mét dưới 1 km", () => {
    expect(formatWalkDistance(120)).toBe("120 m");
    expect(formatWalkDistance(23)).toBe("20 m");
    expect(formatWalkDistance(1250)).toBe("1,3 km");
    expect(() => formatWalkDistance(-5)).toThrow(RangeError);
  });
});
