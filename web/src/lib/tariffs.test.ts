import { describe, expect, it } from "vitest";
import { kindOrder } from "./tariffs";

describe("thứ tự nhóm giá", () => {
  it("loại của Người thuê đang đăng nhập lên trước", () => {
    expect(kindOrder("staff")).toEqual(["staff", "student"]);
    expect(kindOrder("student")).toEqual(["student", "staff"]);
  });
  it("Khách và nhân viên thấy thứ tự mặc định", () => {
    expect(kindOrder(null)).toEqual(["student", "staff"]);
    expect(kindOrder(undefined)).toEqual(["student", "staff"]);
  });
});
