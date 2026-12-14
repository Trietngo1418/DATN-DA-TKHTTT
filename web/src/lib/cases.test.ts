import { describe, expect, it } from "vitest";
import {
  caseKindOf,
  caseOpen,
  caseSlug,
  caseState,
  complaintProblems,
  resultAmount,
} from "./cases";

describe("complaintProblems", () => {
  it("nội dung đủ dài và số tiền trong khoảng thì gửi được", () => {
    expect(complaintProblems("Xe báo sai quãng đường", "3.500", 6265)).toEqual({});
    expect(complaintProblems("Xe báo sai quãng đường", "0", 6265)).toEqual({});
    expect(complaintProblems("Xe báo sai quãng đường", "6265", 6265)).toEqual({});
  });

  it("nội dung dưới 10 ký tự (bỏ khoảng trắng hai đầu) hay quá 2000 ký tự thì báo", () => {
    expect(complaintProblems("   tính sai cước  ", "1000", 6265).content).toBeUndefined();
    expect(complaintProblems("  sai   ", "1000", 6265).content).toBe("short");
    expect(complaintProblems("a".repeat(2001), "1000", 6265).content).toBe("long");
  });

  it("số tiền trống, sai dạng hay vượt Cước thì báo", () => {
    expect(complaintProblems("Xe báo sai quãng đường", " ", 6265).amount).toBe("empty");
    expect(complaintProblems("Xe báo sai quãng đường", "ba nghìn", 6265).amount).toBe("format");
    expect(complaintProblems("Xe báo sai quãng đường", "6.266", 6265).amount).toBe("max");
  });
});

describe("caseState", () => {
  it("mã của khiếu nại và Báo hỏng giữ nguyên, mã lạ thành other", () => {
    expect(caseState("complaint", "accepted")).toBe("accepted");
    expect(caseState("damage", "in_progress")).toBe("in_progress");
    expect(caseState("damage", "resolved")).toBe("resolved");
    expect(caseState("damage", "done")).toBe("other");
    expect(caseState("damage", "accepted")).toBe("other");
    expect(caseState("complaint", "archived")).toBe("other");
  });

  it("chờ xử lý, mới, đang xử lý là còn mở", () => {
    expect(caseOpen("pending")).toBe(true);
    expect(caseOpen("in_progress")).toBe(true);
    expect(caseOpen("accepted")).toBe(false);
    expect(caseOpen("resolved")).toBe(false);
  });
});

describe("đường dẫn mục", () => {
  it("loại thành đoạn tiếng Việt và ngược lại", () => {
    expect(caseSlug("complaint")).toBe("khieu-nai");
    expect(caseKindOf("bao-hong")).toBe("damage");
    expect(caseKindOf("khac")).toBeNull();
  });
});

describe("resultAmount", () => {
  it("chỉ nhận số", () => {
    expect(resultAmount({ refund_amount: 1600 }, "refund_amount")).toBe(1600);
    expect(resultAmount({ refund_amount: "1600" }, "refund_amount")).toBeNull();
    expect(resultAmount({}, "refund_amount")).toBeNull();
  });
});
