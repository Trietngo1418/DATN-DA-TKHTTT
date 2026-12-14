import { describe, expect, it } from "vitest";
import { HOTLINE_DEMO, hotlineOf } from "./hotline";

describe("hotlineOf", () => {
  it("nhóm số máy bàn, di động và tổng đài kiểu Việt Nam", () => {
    expect(hotlineOf("028 3829 1234")).toEqual({ tel: "02838291234", label: "028 3829 1234" });
    expect(hotlineOf("0912.345.678")).toEqual({ tel: "0912345678", label: "0912 345 678" });
    expect(hotlineOf("1900-1234")).toEqual({ tel: "19001234", label: "1900 1234" });
  });

  it("chưa đặt hay số hỏng thì dùng số mẫu", () => {
    expect(hotlineOf(undefined).tel).toBe(HOTLINE_DEMO);
    expect(hotlineOf("").label).toBe("028 0000 0000");
    expect(hotlineOf("12345").tel).toBe(HOTLINE_DEMO);
  });
});
