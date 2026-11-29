import { expect, type Page, test } from "@playwright/test";

// Trang mở đầu điện ảnh (đợt E): đường lùi, nút "Xem bản đồ xe", bộ đếm nhịp, thanh trên, giảm chuyển động.
// Các test cần cảnh chạy thật chờ `data-ready="1"` (đã tải GLB, biên dịch shader, vẽ thử xong).

const HEADLINE = /Mở khóa từ 500đ/i;
const READY = 90_000;

async function ready(page: Page) {
  await expect(page.locator(".landing")).toHaveAttribute("data-ready", "1", { timeout: READY });
}
async function maxScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
}
async function scrollY(page: Page) {
  return page.evaluate(() => window.scrollY);
}
async function holdOpacity(page: Page, id: string) {
  return page
    .locator(`[data-hold='${id}']`)
    .evaluate((el) => Number((el as HTMLElement).style.opacity || 0));
}

test.describe("trang mở đầu: đường lùi", () => {
  test("không có WebGL thì hiện trang tĩnh đủ tiêu đề, câu phụ và hai nút", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      // Giả máy không có WebGL: mọi ngữ cảnh webgl trả null.
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (/webgl/i.test(type)) return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof orig;
    });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(
      page.getByText("Thuê scooter điện, xe đạp điện hay xe đạp ngay trong trường."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Xem bản đồ xe" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
  });

  test("tải mô hình hỏng thì lùi về trang tĩnh", async ({ page }) => {
    await page.route("**/models/phone.glb", (r) => r.fulfill({ status: 404, body: "" }));
    await page.goto("/");
    await expect(page.locator(".landing")).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
  });

  test("API công khai lỗi thì cảnh vẫn chạy tới khi sẵn sàng, ẩn nhãn số xe", async ({ page }) => {
    test.setTimeout(READY + 30_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/v1/public/map", (r) => r.fulfill({ status: 503, body: "" }));
    await page.goto("/");
    await ready(page);
    await expect(page.locator(".landing")).toHaveCount(1);
    await expect(page.getByText(/Còn \d+ xe ở Cơ sở N/)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("trang mở đầu: điều hướng", () => {
  test.setTimeout(READY + 30_000);

  test("bấm Xem bản đồ xe: thanh cuộn tới đáy ngay, máy bay liền tới nhịp 6 trong 4,5 giây", async ({
    page,
  }) => {
    await page.goto("/");
    await ready(page);
    await page.locator("[data-hold='0']").getByRole("button", { name: "Xem bản đồ xe" }).click();
    const max = await maxScroll(page);
    expect(max).toBeGreaterThan(0);
    expect(Math.abs((await scrollY(page)) - max)).toBeLessThanOrEqual(2);
    await expect.poll(() => holdOpacity(page, "6"), { timeout: 4500 }).toBeGreaterThan(0.95);
  });

  test("bộ đếm nhịp đổi theo vị trí cuộn", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const count = page.locator("[data-count]");
    await expect(count).toHaveText("01 / 07 · Cuộn để bắt đầu chuyến");
    const max = await maxScroll(page);
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), 0.72 * max);
    await expect(count).toHaveText("05 / 07 · Trả xe");
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), max);
    await expect(count).toHaveText("07 / 07 · Bản đồ xe");
  });

  test("thanh trên: Cách thuê tới nhịp 1, Bản đồ xe tới nhịp 6", async ({ page, viewport }) => {
    // Khổ dọc ẩn viên thuốc (menu cho điện thoại làm ở story 14.8).
    test.skip(
      (viewport?.width ?? 0) < (viewport?.height ?? 0) * 0.8,
      "khổ dọc không có viên thuốc",
    );
    await page.goto("/");
    await ready(page);
    const max = await maxScroll(page);
    await page.getByRole("button", { name: "Cách thuê" }).click();
    await expect.poll(() => scrollY(page), { timeout: 5000 }).toBeGreaterThan(0.155 * max);
    await expect.poll(() => scrollY(page), { timeout: 5000 }).toBeLessThan(0.165 * max);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.locator("[data-bar='pill']").getByRole("button", { name: "Bản đồ xe" }).click();
    expect(Math.abs((await scrollY(page)) - max)).toBeLessThanOrEqual(2);
  });
});

test.describe("trang mở đầu: giảm chuyển động", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(READY + 30_000);

  test("Xem bản đồ xe nhảy thẳng tới nhịp 6, không có cú bay", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await page.locator("[data-hold='0']").getByRole("button", { name: "Xem bản đồ xe" }).click();
    // Cú bay thường mất 2,5–3,5 giây; giảm chuyển động thì chữ nhịp 6 hiện đủ trong 1 giây.
    await expect.poll(() => holdOpacity(page, "6"), { timeout: 1000 }).toBeGreaterThan(0.99);
  });
});
