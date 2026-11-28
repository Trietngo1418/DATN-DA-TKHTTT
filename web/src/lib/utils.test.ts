import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("giữ cả màu chữ lẫn cỡ chữ riêng của DESIGN.md", () => {
    expect(cn("bg-ink text-card", "text-button-lg")).toBe("bg-ink text-card text-button-lg");
    expect(cn("text-label-mono-sm text-ink")).toBe("text-label-mono-sm text-ink");
  });

  it("vẫn gộp hai lớp cùng loại", () => {
    expect(cn("text-body-sm", "text-body-lg")).toBe("text-body-lg");
    expect(cn("text-ink", "text-card")).toBe("text-card");
    expect(cn("rounded-xs", "rounded-pill")).toBe("rounded-pill");
  });
});
