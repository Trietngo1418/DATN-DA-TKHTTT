import { describe, expect, it } from "vitest";
import {
  adjustIssuesOf,
  checkAdjust,
  displayName,
  newAdjustKey,
  pageCount,
  readSearch,
  renterState,
  signedAmount,
  tripMinutes,
  writeSearch,
} from "./renterData";

describe("người thuê", () => {
  it("khóa đè lên trạng thái tài khoản", () => {
    expect(renterState({ status: "active", account_locked: true })).toBe("locked");
    expect(renterState({ status: "active", account_locked: false })).toBe("active");
    expect(renterState({ status: "pending", account_locked: false })).toBe("pending");
  });

  it("tên để gọi: họ tên, chưa có thì phần trước @", () => {
    expect(displayName({ full_name: " Nguyễn Lan Anh ", email: "a@st.ueh.edu.vn" })).toBe(
      "Nguyễn Lan Anh",
    );
    expect(displayName({ full_name: null, email: "ha.pham@ueh.edu.vn" })).toBe("ha.pham");
  });

  it("tìm kiếm trên URL: trang lạ về 1, từ khóa rỗng không ghi", () => {
    expect(readSearch(new URLSearchParams("q=lan&page=3"))).toEqual({ q: "lan", page: 3 });
    expect(readSearch(new URLSearchParams("page=-2"))).toEqual({ q: "", page: 1 });
    expect(readSearch(new URLSearchParams("page=abc"))).toEqual({ q: "", page: 1 });
    expect(writeSearch("  lan ", 1).toString()).toBe("q=lan");
    expect(writeSearch(" ", 2).toString()).toBe("page=2");
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(41, 20)).toBe(3);
  });

  it("thời lượng Chuyến làm tròn phút lên; đang chạy là null", () => {
    expect(
      tripMinutes({ started_at: "2026-12-01T07:00:00Z", ended_at: "2026-12-01T07:12:01Z" }),
    ).toBe(13);
    expect(tripMinutes({ started_at: "2026-12-01T07:00:00Z", ended_at: null })).toBeNull();
  });

  it("số tiền giao dịch có dấu: trừ cước âm, còn lại dương", () => {
    expect(signedAmount({ kind: "trip_charge", amount: 3_500 })).toBe("−3.500đ");
    expect(signedAmount({ kind: "manual_topup", amount: 50_000 })).toBe("+50.000đ");
    expect(signedAmount({ kind: "refund", amount: 1_600 })).toBe("+1.600đ");
  });
});

describe("điều chỉnh số dư thủ công", () => {
  it("thiếu lý do thì báo tại ô lý do; số tiền trống, 0, vượt trần", () => {
    expect(checkAdjust({ kind: "manual_topup", amount: "50.000", reason: "  " })).toEqual({
      reason: "empty",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "", reason: "x" })).toEqual({
      amount: "empty",
    });
    expect(checkAdjust({ kind: "manual_refund", amount: "0", reason: "x" })).toEqual({
      amount: "zero",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "50000001", reason: "x" })).toEqual({
      amount: "over",
    });
    expect(checkAdjust({ kind: "manual_topup", amount: "50000", reason: "VNPay lỗi" })).toEqual({});
  });

  it("lỗi 422 của backend về đúng ô", () => {
    expect(adjustIssuesOf({ reason: "string_too_short" })).toEqual({ reason: "empty" });
    expect(adjustIssuesOf({ amount: "less_than_equal" })).toEqual({ amount: "over" });
    expect(adjustIssuesOf({ amount: "greater_than" })).toEqual({ amount: "zero" });
    expect(adjustIssuesOf({})).toEqual({});
  });

  it("khóa chống gửi trùng đúng dạng backend nhận", () => {
    const k = newAdjustKey();
    expect(k).toMatch(/^manual:[0-9a-f-]{36}$/);
    expect(newAdjustKey()).not.toBe(k);
  });
});
