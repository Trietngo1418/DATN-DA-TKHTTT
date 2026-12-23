import { describe, expect, it } from "vitest";
import { helmetPath, homePath, pickPath, scanPath, unlockingPath } from "./paths";

describe("đường dẫn của luồng thuê xe", () => {
  it("bước 1 nhớ bãi lấy xe và xe đã quét", () => {
    expect(homePath()).toBe("/app");
    expect(homePath({ from: "bai-ktx", xe: "N-02" })).toBe("/app?tu=bai-ktx&xe=N-02");
  });
  it("bước 2 mang nơi đến", () => {
    expect(pickPath("bai-n1")).toBe("/app/di/bai-n1");
    expect(pickPath("bai-n1", { from: "bai-ktx" })).toBe("/app/di/bai-n1?tu=bai-ktx");
  });
  it("màn quét mang xe, nơi đến và đánh dấu xe đang giữ", () => {
    expect(scanPath("N-02", "bai-n1")).toBe("/app/quet?xe=N-02&den=bai-n1");
    expect(scanPath("N-02", "bai-n1", { from: "bai-ktx", held: true })).toBe(
      "/app/quet?xe=N-02&den=bai-n1&tu=bai-ktx&giu=1",
    );
  });
  it("mã hóa ký tự lạ trong mã bãi", () => {
    expect(scanPath("N-02", "a b&c")).toBe("/app/quet?xe=N-02&den=a%20b%26c");
  });
  it("chụp mũ và chờ mở khóa giữ nơi đến", () => {
    expect(helmetPath("A-01", "bai-b")).toBe("/app/mu/A-01?den=bai-b");
    expect(unlockingPath("c1", "bai-b")).toBe("/app/mo-khoa/c1?den=bai-b");
  });
});
