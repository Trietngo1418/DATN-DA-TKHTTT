import { describe, expect, it } from "vitest";
import { isoFromVn, timeOf, typedTime, typedVnDate, vnFromIso } from "./dateInput";

describe("ô ngày dd/mm/yyyy", () => {
  it("chèn dấu / khi gõ và bỏ ký tự lạ", () => {
    expect(typedVnDate("1")).toBe("1");
    expect(typedVnDate("141")).toBe("14/1");
    expect(typedVnDate("14122026")).toBe("14/12/2026");
    expect(typedVnDate("14/12/20269")).toBe("14/12/2026");
    expect(typedVnDate("ab")).toBe("");
  });

  it("đổi qua lại với ISO, ngày không có thật thì null", () => {
    expect(isoFromVn("14/12/2026")).toBe("2026-12-14");
    expect(isoFromVn("29/02/2028")).toBe("2028-02-29");
    expect(isoFromVn("31/02/2026")).toBeNull();
    expect(isoFromVn("14/13/2026")).toBeNull();
    expect(isoFromVn("14/12/20")).toBeNull();
    expect(vnFromIso("2026-12-01")).toBe("01/12/2026");
    expect(vnFromIso("")).toBe("");
  });
});

describe("ô giờ hh:mm 24 giờ", () => {
  it("chèn dấu : khi gõ, kiểm giờ có thật", () => {
    expect(typedTime("0730")).toBe("07:30");
    expect(typedTime("7")).toBe("7");
    expect(typedTime("23:5x9")).toBe("23:59");
    expect(timeOf("7:05")).toBe("07:05");
    expect(timeOf("23:59")).toBe("23:59");
    expect(timeOf("24:00")).toBeNull();
    expect(timeOf("07:6")).toBeNull();
  });
});
