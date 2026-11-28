import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { routes } from "./router";

function areaOf(path: string): string | undefined {
  const m = matchRoutes(routes, path);
  return m?.at(-1)?.route.path;
}

describe("ba cây route", () => {
  it("mỗi đường dẫn về đúng khu", () => {
    expect(areaOf("/")).toBe("/");
    expect(areaOf("/app")).toBe("/app/*");
    expect(areaOf("/app/trips/1")).toBe("/app/*");
    expect(areaOf("/admin")).toBe("/admin/*");
    expect(areaOf("/ADMIN/xe")).toBe("/admin/*");
  });

  it("đường dẫn lạ và gần giống về trang mở đầu", () => {
    expect(areaOf("/apple")).toBe("*");
    expect(areaOf("/administrator")).toBe("*");
  });

  it("mọi khu đều tải lười và có màn lỗi tiếng Việt", () => {
    for (const r of routes) {
      expect(typeof r.lazy, String(r.path)).toBe("function");
      expect(r.ErrorBoundary, String(r.path)).toBeDefined();
    }
  });
});
