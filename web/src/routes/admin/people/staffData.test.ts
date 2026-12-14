import { describe, expect, it } from "vitest";
import { checkDraft, hasIssues, issuesOf, nameOf, patchOf, staffState } from "./staffData";

describe("trạng thái tài khoản nhân viên", () => {
  it("chờ đặt mật khẩu mà link đã hết hạn thì tách riêng", () => {
    expect(staffState({ status: "active", invite_expires_at: null })).toBe("active");
    expect(staffState({ status: "pending", invite_expires_at: "2026-12-17T03:00:00Z" })).toBe(
      "pending",
    );
    expect(staffState({ status: "pending", invite_expires_at: null })).toBe("expired");
    expect(staffState({ status: "disabled", invite_expires_at: null })).toBe("disabled");
  });

  it("tên để gọi: họ tên, chưa có thì email", () => {
    expect(nameOf({ full_name: " Lê Hùng ", email: "hung@ueh.edu.vn" })).toBe("Lê Hùng");
    expect(nameOf({ full_name: null, email: "hung@ueh.edu.vn" })).toBe("hung@ueh.edu.vn");
  });
});

describe("form thêm, sửa", () => {
  const draft = { email: "", full_name: "", role: "operator" as const };

  it("kiểm email khi thêm, độ dài họ tên cả khi sửa", () => {
    expect(checkDraft(draft, { withEmail: true })).toEqual({ email: "empty" });
    expect(checkDraft({ ...draft, email: "hung@ueh" }, { withEmail: true })).toEqual({
      email: "invalid",
    });
    expect(checkDraft({ ...draft, email: " hung@ueh.edu.vn " }, { withEmail: true })).toEqual({});
    expect(checkDraft({ ...draft, full_name: "a".repeat(101) }, { withEmail: false })).toEqual({
      name: true,
    });
    // Khoảng trắng thừa được gộp trước khi đếm.
    expect(
      hasIssues(checkDraft({ ...draft, full_name: `${"a".repeat(99)}   b` }, { withEmail: false })),
    ).toBe(true);
    expect(
      hasIssues(checkDraft({ ...draft, full_name: ` ${"a".repeat(100)} ` }, { withEmail: false })),
    ).toBe(false);
  });

  it("lỗi tại ô từ API", () => {
    expect(issuesOf({ email: "taken" })).toEqual({ email: "taken" });
    expect(issuesOf({ email: "email_invalid", full_name: "too_long" })).toEqual({
      email: "invalid",
      name: true,
    });
    expect(hasIssues(issuesOf({ role: "self" }))).toBe(false);
  });

  it("chỉ gửi phần đã đổi", () => {
    const a = { full_name: "Lê Hùng", role: "operator" as const };
    expect(patchOf(a, { full_name: " Lê  Hùng ", role: "operator" })).toEqual({});
    expect(patchOf(a, { full_name: "", role: "admin" })).toEqual({
      full_name: null,
      role: "admin",
    });
    expect(
      patchOf({ full_name: null, role: "admin" }, { full_name: "Mới", role: "admin" }),
    ).toEqual({ full_name: "Mới" });
  });
});
