import { describe, expect, it } from "vitest";
import { qrPath, qrTokenOf } from "./qr";

describe("link QR trên xe", () => {
  it("lấy mã QR từ phần đường dẫn sau /app/", () => {
    expect(qrTokenOf("x/AbC123")).toBe("AbC123");
    expect(qrTokenOf("x/AbC123/")).toBe("AbC123");
    expect(qrTokenOf("x/a%20b")).toBe("a b");
  });
  it("đường dẫn khác hoặc hỏng thì không phải link QR", () => {
    expect(qrTokenOf(undefined)).toBeNull();
    expect(qrTokenOf("")).toBeNull();
    expect(qrTokenOf("x/")).toBeNull();
    expect(qrTokenOf("x/a/b")).toBeNull();
    expect(qrTokenOf("trips/1")).toBeNull();
    expect(qrTokenOf("x/%E0%A4%A")).toBeNull();
  });
  it("đường dẫn quay lại sau đăng nhập", () => {
    expect(qrPath("AbC 1")).toBe("/app/x/AbC%201");
    expect(qrTokenOf(qrPath("AbC 1").slice("/app/".length))).toBe("AbC 1");
  });
});
