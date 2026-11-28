import { describe, expect, it } from "vitest";
import { ApiError } from "@/api/client";
import { ERROR_TEXT, errorText, FALLBACK_ERROR_TEXT } from "./errors";

describe("errorText", () => {
  it("mã đã biết ra chữ tiếng Việt riêng", () => {
    expect(errorText("SETTING_OUT_OF_RANGE")).toBe(ERROR_TEXT.SETTING_OUT_OF_RANGE);
    expect(errorText("FORBIDDEN")).not.toBe(FALLBACK_ERROR_TEXT);
  });

  it("mã lạ, rỗng, hay tên thuộc tính của Object đều ra câu chung", () => {
    for (const code of ["KHONG_CO", "", undefined, null, "toString", "__proto__"]) {
      expect(errorText(code)).toBe(FALLBACK_ERROR_TEXT);
    }
  });

  it("ApiError giữ code của backend, không dùng message của backend làm chữ", () => {
    const body = {
      error: { code: "SETTING_OUT_OF_RANGE", message: "out of range", details: { min: 0 } },
    };
    const err = new ApiError(422, body);
    expect(err.code).toBe("SETTING_OUT_OF_RANGE");
    expect(err.details).toEqual({ min: 0 });
    expect(err.message).not.toContain("out of range");
    expect(errorText(err.code)).not.toContain("out of range");
    expect(new ApiError(502, "<html>").code).toBe("INTERNAL_ERROR");
  });
});
