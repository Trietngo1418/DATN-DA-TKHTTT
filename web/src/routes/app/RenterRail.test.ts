import { describe, expect, it } from "vitest";
import { railActive } from "./RenterRail";

describe("railActive", () => {
  it("bản đồ xe sáng ở /app và link QR, không sáng ở màn khác", () => {
    expect(railActive("/app", "/app")).toBe(true);
    expect(railActive("/app/x/abc123", "/app")).toBe(true);
    expect(railActive("/app/vi", "/app")).toBe(false);
  });

  it("mục menu sáng ở màn của nó và các màn con", () => {
    expect(railActive("/app/vi/nap-tien", "/app/vi")).toBe(true);
    expect(railActive("/app/lich-su/abc", "/app/lich-su")).toBe(true);
    expect(railActive("/app/vinh", "/app/vi")).toBe(false);
  });
});
