import { describe, expect, it } from "vitest";
import { formatWhen } from "./when";

// 14/12/2026 10:00 giờ Việt Nam.
const NOW = Date.parse("2026-12-14T03:00:00Z");

describe("formatWhen", () => {
  it("cùng ngày theo giờ Việt Nam thì ghi Hôm nay", () => {
    expect(formatWhen("2026-12-14T00:55:00Z", NOW)).toBe("Hôm nay · 07:55");
    // 17:30 UTC ngày 13 là 00:30 ngày 14 ở Việt Nam.
    expect(formatWhen("2026-12-13T17:30:00Z", NOW)).toBe("Hôm nay · 00:30");
  });

  it("ngày trước đó ghi Hôm qua", () => {
    expect(formatWhen("2026-12-13T14:10:00Z", NOW)).toBe("Hôm qua · 21:10");
  });

  it("cũ hơn thì ghi ngày tháng, khác năm thì thêm năm", () => {
    expect(formatWhen("2026-11-26T14:10:00Z", NOW)).toBe("26/11 · 21:10");
    expect(formatWhen("2025-11-26T14:10:00Z", NOW)).toBe("26/11/2025 · 21:10");
  });
});
