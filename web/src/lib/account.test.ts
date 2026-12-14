import { describe, expect, it } from "vitest";
import {
  countdown,
  homeFor,
  initials,
  nextPathFor,
  otpDigits,
  passwordProblem,
  registerIssues,
  renterKindOf,
  signInPath,
} from "./account";

describe("passwordProblem", () => {
  it("từ 8 ký tự, tối đa 72 byte UTF-8 như backend", () => {
    expect(passwordProblem("")).toBe("empty");
    expect(passwordProblem("1234567")).toBe("short");
    expect(passwordProblem("12345678")).toBeNull();
    // "đ" là 2 byte: 36 chữ = 72 byte được, 37 chữ thì quá.
    expect(passwordProblem("đ".repeat(36))).toBeNull();
    expect(passwordProblem("đ".repeat(37))).toBe("long");
    expect(passwordProblem("x".repeat(73))).toBe("long");
  });
});

describe("renterKindOf", () => {
  it("đuôi email quyết định loại tài khoản", () => {
    expect(renterKindOf(" LanAnh@ST.ueh.edu.vn ")).toBe("student");
    expect(renterKindOf("ha@ueh.edu.vn")).toBe("staff");
    expect(renterKindOf("ban@gmail.com")).toBeNull();
    expect(renterKindOf("x@fake-ueh.edu.vn")).toBeNull();
  });
});

describe("homeFor và nextPathFor", () => {
  it("người thuê vào /app, nhân viên vào /admin", () => {
    expect(homeFor("renter")).toBe("/app");
    expect(homeFor("operator")).toBe("/admin");
    expect(homeFor("admin")).toBe("/admin");
  });

  it("chỉ quay lại đường dẫn nội bộ đúng khu, không về màn tài khoản", () => {
    expect(nextPathFor("renter", "/app/profile")).toBe("/app/profile");
    expect(nextPathFor("renter", "/admin/xe")).toBe("/app");
    expect(nextPathFor("operator", "/admin/xe")).toBe("/admin/xe");
    expect(nextPathFor("operator", "/app/profile")).toBe("/admin");
    expect(nextPathFor("renter", "//evil.example/app")).toBe("/app");
    expect(nextPathFor("renter", "https://evil.example")).toBe("/app");
    expect(nextPathFor("renter", "/app/dang-nhap")).toBe("/app");
    expect(nextPathFor("renter", "/apple")).toBe("/app");
    expect(nextPathFor("admin", null)).toBe("/admin");
  });
});

describe("registerIssues", () => {
  const ok = {
    email: "sv@st.ueh.edu.vn",
    password: "mat-khau-1",
    confirm: "mat-khau-1",
    terms: true,
    location: "granted" as const,
  };

  it("đủ điều kiện thì không có lỗi", () => {
    expect(registerIssues(ok)).toEqual({});
  });

  it("chưa đồng ý điều khoản hoặc chưa cho vị trí thì không gửi", () => {
    expect(registerIssues({ ...ok, terms: false })).toEqual({ terms: "required" });
    expect(registerIssues({ ...ok, location: "denied" })).toEqual({ location: "required" });
    expect(registerIssues({ ...ok, location: "idle" })).toEqual({ location: "required" });
  });

  it("email trống, mật khẩu ngắn, nhập lại không khớp", () => {
    expect(registerIssues({ ...ok, email: "  " }).email).toBe("empty");
    expect(registerIssues({ ...ok, password: "ngan", confirm: "ngan" }).password).toBe("short");
    expect(registerIssues({ ...ok, confirm: "khac-han" }).confirm).toBe("mismatch");
  });
});

describe("otpDigits và initials", () => {
  it("ô mã OTP chỉ giữ 6 chữ số", () => {
    expect(otpDigits(" 48 29-13 9")).toBe("482913");
    expect(otpDigits("abc")).toBe("");
  });

  it("chữ cái đầu cho ảnh đại diện", () => {
    expect(initials("Nguyễn Lan Anh", "x@st.ueh.edu.vn")).toBe("LA");
    expect(initials("Hùng", "x@ueh.edu.vn")).toBe("HÙ");
    expect(initials(null, "lananh@st.ueh.edu.vn")).toBe("L");
  });
});

describe("countdown và signInPath", () => {
  it("đếm ngược phút:giây, làm tròn lên, không âm", () => {
    expect(countdown(872)).toBe("14:32");
    expect(countdown(900)).toBe("15:00");
    expect(countdown(4.2)).toBe("0:05");
    expect(countdown(-3)).toBe("0:00");
  });

  it("màn Đăng nhập kèm đường dẫn quay lại đã mã hóa", () => {
    expect(signInPath("/admin/xe?loai=bike")).toBe(
      "/app/dang-nhap?next=%2Fadmin%2Fxe%3Floai%3Dbike",
    );
  });
});
