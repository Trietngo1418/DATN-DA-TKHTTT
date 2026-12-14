import { describe, expect, it } from "vitest";
import { balanceState, debtPart, pageCount, pageFromParam, signedAmount } from "./wallet";

describe("signedAmount", () => {
  it("cước chuyến là tiền ra, còn lại là tiền vào", () => {
    expect(signedAmount({ kind: "trip_charge", amount: 3500 })).toBe("−3.500đ");
    expect(signedAmount({ kind: "topup", amount: 50_000 })).toBe("+50.000đ");
    expect(signedAmount({ kind: "refund", amount: 1600 })).toBe("+1.600đ");
    expect(signedAmount({ kind: "manual_refund", amount: 2000 })).toBe("+2.000đ");
  });
});

describe("debtPart", () => {
  it("cước thiếu tiền thành nợ, tiền nạp trả nợ", () => {
    expect(debtPart({ debt_delta: 2000 })).toEqual({ added: 2000, paid: 0 });
    expect(debtPart({ debt_delta: -6000 })).toEqual({ added: 0, paid: 6000 });
    expect(debtPart({ debt_delta: 0 })).toEqual({ added: 0, paid: 0 });
  });
});

describe("balanceState", () => {
  it("có nợ, dưới mức mở khóa, đủ", () => {
    expect(balanceState(0, 2000)).toBe("debt");
    expect(balanceState(9_999, 0)).toBe("low");
    expect(balanceState(10_000, 0)).toBe("ok");
  });
});

describe("phân trang", () => {
  it("ít nhất một trang, làm tròn lên", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(20)).toBe(1);
    expect(pageCount(21)).toBe(2);
  });

  it("tham số trang lạ thì về trang 1", () => {
    expect(pageFromParam(null)).toBe(1);
    expect(pageFromParam("3")).toBe(3);
    expect(pageFromParam("0")).toBe(1);
    expect(pageFromParam("abc")).toBe(1);
    expect(pageFromParam("1.5")).toBe(1);
  });
});
