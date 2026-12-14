import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

// Gói riêng của từng khu, đọc từ manifest của bản build.
type Chunk = { file: string };
const manifest: Record<string, Chunk> = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "dist", ".vite", "manifest.json"), "utf8"),
);
const chunkOf = (src: string) => {
  const entry = manifest[src];
  if (!entry) throw new Error(`Không có ${src} trong manifest`);
  return entry.file;
};
const CHUNKS = {
  landing: chunkOf("src/routes/landing/index.tsx"),
  app: chunkOf("src/routes/app/index.tsx"),
  admin: chunkOf("src/routes/admin/index.tsx"),
};

async function loadedScripts(page: Page, path: string): Promise<string[]> {
  const urls: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "script") urls.push(new URL(r.url()).pathname.slice(1));
  });
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return urls;
}

test.describe("ba cây route tải lười", () => {
  for (const [area, path] of [
    ["landing", "/"],
    ["app", "/app"],
    ["admin", "/admin/xe"],
  ] as const) {
    test(`${path} chỉ tải gói của khu ${area}`, async ({ page }) => {
      // Khu quản trị cần đăng nhập vai trò nhân viên (loader chặn ở routes/guards.ts).
      await page.route("**/api/v1/me/profile", (r) =>
        r.fulfill({
          json: {
            id: "00000000-0000-0000-0000-000000000001",
            email: "vanhanh@ueh.edu.vn",
            role: "operator",
            renter_kind: null,
            full_name: null,
            phone: null,
          },
        }),
      );
      const scripts = await loadedScripts(page, path);
      expect(scripts).toContain(CHUNKS[area]);
      for (const [other, file] of Object.entries(CHUNKS)) {
        if (other !== area)
          expect(scripts, `${path} không được tải gói ${other}`).not.toContain(file);
      }
    });
  }

  // Bản điện ảnh: "Xem bản đồ xe" là nút bay máy tới nhịp 6; trang tĩnh (không WebGL) là liên kết.
  const primary = (page: Page) =>
    page
      .getByRole("button", { name: "Xem bản đồ xe" })
      .or(page.getByRole("link", { name: "Xem bản đồ xe" }))
      .first();

  test("đường dẫn lạ về trang mở đầu, html lang vi", async ({ page }) => {
    await page.goto("/apple");
    await expect(page.locator("html")).toHaveAttribute("lang", "vi");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("500");
    await expect(primary(page)).toBeVisible();
  });

  test("trang dev không có trong bản build", async ({ page }) => {
    // Không có mô-đun nào của src/routes/dev trong manifest, và route không được đăng ký.
    expect(Object.keys(manifest).filter((k) => k.startsWith("src/routes/dev/"))).toEqual([]);
    await page.goto("/dev/linh-kien");
    await expect(primary(page)).toBeVisible();
  });

  test("nút chính cao ít nhất 44px", async ({ page }) => {
    await page.goto("/");
    const box = await primary(page).boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});
