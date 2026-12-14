import { describe, expect, it } from "vitest";
import {
  amountProblem,
  debtSplit,
  nextPollMs,
  parseAmount,
  TOPUP_POLL_LIMIT_MS,
  TOPUP_POLL_MS,
} from "./topup";

describe("parseAmount", () => {
  it("bỏ dấu chấm, phẩy, khoảng trắng và chữ đ", () => {
    expect(parseAmount("50.000")).toBe(50_000);
    expect(parseAmount("50 000đ")).toBe(50_000);
    expect(parseAmount("1,250,000")).toBe(1_250_000);
    expect(parseAmount("75000")).toBe(75_000);
  });

  it("chữ lạ, số âm, số thập phân kiểu 50k thì null", () => {
    expect(parseAmount("50k")).toBeNull();
    expect(parseAmount("-20000")).toBeNull();
    expect(parseAmount("")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });
});

describe("amountProblem", () => {
  it("báo trống, sai dạng, dưới mức, quá mức", () => {
    expect(amountProblem("  ")).toBe("empty");
    expect(amountProblem("5 chục")).toBe("format");
    expect(amountProblem("9.999")).toBe("min");
    expect(amountProblem("5.000.001")).toBe("max");
  });

  it("hai đầu khoảng đều hợp lệ", () => {
    expect(amountProblem("10.000")).toBeNull();
    expect(amountProblem("5000000")).toBeNull();
  });
});

describe("debtSplit", () => {
  it("không nợ thì toàn bộ vào số dư", () => {
    expect(debtSplit(50_000, 0)).toEqual({ toDebt: 0, toBalance: 50_000 });
  });

  it("trả nợ trước, phần còn lại vào số dư", () => {
    expect(debtSplit(50_000, 6_000)).toEqual({ toDebt: 6_000, toBalance: 44_000 });
  });

  it("nợ lớn hơn tiền nạp thì số dư không tăng", () => {
    expect(debtSplit(20_000, 35_000)).toEqual({ toDebt: 20_000, toBalance: 0 });
  });
});

describe("nextPollMs", () => {
  it("đơn còn chờ thì hỏi lại theo nhịp", () => {
    expect(nextPollMs("pending", 0, 1_000)).toBe(TOPUP_POLL_MS);
  });

  it("đơn đã xong hoặc chưa có dữ liệu thì thôi hỏi", () => {
    expect(nextPollMs("paid", 0, 1_000)).toBe(false);
    expect(nextPollMs("failed", 0, 1_000)).toBe(false);
    expect(nextPollMs(undefined, 0, 1_000)).toBe(false);
  });

  it("quá giới hạn thì dừng, để người dùng tự hỏi lại", () => {
    expect(nextPollMs("pending", 0, TOPUP_POLL_LIMIT_MS)).toBe(false);
  });
});
