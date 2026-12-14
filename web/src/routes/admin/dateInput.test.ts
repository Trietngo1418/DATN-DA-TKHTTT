import { describe, expect, it } from "vitest";
import { isoFromVn, typedVnDate, vnFromIso } from "./dateInput";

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
