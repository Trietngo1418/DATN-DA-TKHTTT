import { describe, expect, it } from "vitest";
import {
  balanceState,
  debtPart,
  groupByDay,
  pageCount,
  pageFromParam,
  shortOfUnlock,
  signedAmount,
  topupAgainAfterPaid,
  topupToRent,
} from "./wallet";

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

describe("topupToRent", () => {
  it("đang nợ: trả hết nợ rồi đủ 10.000đ để mở khóa", () => {
    expect(topupToRent(0, 4_200)).toBe(14_200);
  });
  it("thiếu tiền mà không nợ: ít nhất mức nạp 10.000đ", () => {
    expect(topupToRent(4_000, 0)).toBe(10_000);
    expect(shortOfUnlock(4_000)).toBe(6_000);
  });
  it("đủ tiền thì không gợi ý số", () => {
    expect(topupToRent(40_674, 0)).toBeNull();
    expect(shortOfUnlock(40_674)).toBe(0);
  });
});

describe("groupByDay", () => {
  it("gom theo ngày giờ Việt Nam, giữ thứ tự mới nhất trước", () => {
    const rows = [
      { id: "a", created_at: "2026-12-21T09:35:55Z" },
      { id: "b", created_at: "2026-12-21T01:00:00Z" },
      { id: "c", created_at: "2026-12-20T18:00:00Z" },
      { id: "d", created_at: "2026-12-14T10:27:55Z" },
    ];
    // 20/12 18:00 UTC là 21/12 01:00 giờ Việt Nam.
    expect(groupByDay(rows).map((g) => [g.day, g.items.map((r) => r.id)])).toEqual([
      ["2026-12-21", ["a", "b", "c"]],
      ["2026-12-14", ["d"]],
    ]);
  });
});

describe("topupAgainAfterPaid", () => {
  it("hết nợ thì không nạp tiếp, màn báo thành công", () => {
    expect(topupAgainAfterPaid(60_000, 0)).toBeNull();
    expect(topupAgainAfterPaid(60_000, null)).toBeNull();
  });

  it("còn nợ thì mang số đủ trả nợ và đạt mức mở khóa", () => {
    expect(topupAgainAfterPaid(0, 4_200)).toBe(14_200);
    // Số dư đã đủ mở khóa: chỉ cần trả nợ, nhưng không dưới mức nạp nhỏ nhất.
    expect(topupAgainAfterPaid(20_000, 2_000)).toBe(10_000);
    expect(topupAgainAfterPaid(null, 4_200)).toBe(14_200);
  });
});
