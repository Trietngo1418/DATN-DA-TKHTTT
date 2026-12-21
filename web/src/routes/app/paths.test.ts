import { describe, expect, it } from "vitest";
import { scanPath } from "./paths";

describe("đường dẫn màn quét theo xe", () => {
  it("từ Chọn điểm đến: mang xe và bãi", () => {
    expect(scanPath("N-02", "bai-n1")).toBe("/app/quet?xe=N-02&den=bai-n1");
    expect(scanPath("N-02", null)).toBe("/app/quet?xe=N-02");
  });
  it("xe đang giữ từ bản đồ: đánh dấu để đóng màn thì về bản đồ", () => {
    expect(scanPath("N-05", null, "map")).toBe("/app/quet?xe=N-05&tu=ban-do");
  });
  it("mã hóa ký tự lạ trong mã bãi", () => {
    expect(scanPath("N-02", "a b&c")).toBe("/app/quet?xe=N-02&den=a%20b%26c");
  });
});
