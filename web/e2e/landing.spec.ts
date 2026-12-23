import { expect, type Page, test } from "@playwright/test";

// Trang mở đầu điện ảnh (Epic 14 lần năm, story 14.16): đường lùi về bản tĩnh, thanh trên, mốc chương trên URL,
// hạ cánh vào bản đồ, phần cuộn thường, giảm chuyển động. Các test cần cảnh chạy thật chờ chương 0 vẽ xong
// (`<html data-modau-ready>` ≥ 0: đã tải mô hình chương 0 và biên dịch shader).

const HEADLINE = /Mở khóa từ 500đ/i;
const READY = 90_000;

async function ready(page: Page, chapter = 0) {
  await expect
    .poll(() => page.evaluate(() => Number(document.documentElement.dataset.modauReady ?? -1)), {
      timeout: READY,
    })
    .toBeGreaterThanOrEqual(chapter);
}
const isPortrait = (page: Page) => {
  const v = page.viewportSize();
  return (v?.height ?? 0) > (v?.width ?? 0);
};
const mapOpacity = (page: Page) =>
  page.evaluate(() => {
    const el = document.querySelector<HTMLElement>("[data-modau-map]");
    return el ? Number(el.style.opacity || 0) : 0;
  });
const nav = (page: Page) => page.locator(".md-head");

test.describe("trang mở đầu: đường lùi", () => {
  test("không có WebGL thì hiện bản tĩnh: đủ chương, bảng giá, không tải mô hình", async ({
    page,
  }) => {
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
    const glb: string[] = [];
    page.on("request", (r) => r.url().endsWith(".glb") && glb.push(r.url()));
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
    await expect(page.getByRole("link", { name: "Xem bản đồ xe" }).first()).toBeVisible();
    await expect(page.locator("#cach-thue > li")).toHaveCount(6);
    await expect(page.locator("#bang-gia")).toBeAttached();
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(glb).toEqual([]);
  });

  test("mốc chương trên URL của bản tĩnh cuộn tới đúng bước, không chui dưới thanh trên", async ({
    page,
  }) => {
    await page.goto("/?tinh=1#qua-cau");
    await expect(page.locator("#qua-cau")).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          Math.round(document.getElementById("qua-cau")?.getBoundingClientRect().top ?? -1),
        ),
      )
      // Thanh trên khổ dọc cao tới 68 px; vị trí cuộn làm tròn nên mép bước có thể lệch dưới 1 px.
      .toBeGreaterThanOrEqual(70);
  });

  test("mô hình chương 0 tải hỏng thì lùi về bản tĩnh", async ({ page }) => {
    await page.route("**/models/ktx.glb*", (r) => r.fulfill({ status: 404, body: "" }));
    await page.goto("/");
    await expect(page.locator(".md-static")).toHaveCount(1, { timeout: 60_000 });
    await expect(page.getByRole("heading", { level: 1, name: HEADLINE })).toBeVisible();
  });

  test("API công khai lỗi thì cảnh vẫn vẽ, trang không lỗi", async ({ page }) => {
    test.setTimeout(READY + 30_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/api/v1/public/**", (r) => r.fulfill({ status: 503, body: "" }));
    await page.goto("/");
    await ready(page);
    await expect(page.locator(".md-static")).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});

test.describe("trang mở đầu: điều hướng", () => {
  test.setTimeout(READY + 30_000);

  test("thanh trên đứng đầu thứ tự tab", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    const first = await page.evaluate(
      () => document.querySelector("a[href], button")?.closest(".md-head") !== null,
    );
    expect(first).toBe(true);
  });

  test("Cách thuê bay tới chương 1 và ghi mốc lên URL", async ({ page }) => {
    test.skip(isPortrait(page), "khổ dọc không có viên thuốc");
    await page.goto("/");
    await ready(page);
    await nav(page).getByRole("button", { name: "Cách thuê" }).click();
    await expect(page).toHaveURL(/#bai-ky-tuc-xa$/, { timeout: 8000 });
  });

  test("Bản đồ xe hạ cánh vào bản đồ thật, bấm được", async ({ page }) => {
    test.skip(isPortrait(page), "khổ dọc không có viên thuốc");
    await page.goto("/");
    await ready(page);
    await nav(page).getByRole("button", { name: "Bản đồ xe" }).click();
    await expect.poll(() => mapOpacity(page), { timeout: 12_000 }).toBeGreaterThan(0.95);
    const layer = page.locator("[data-modau-map]");
    await expect(layer).toHaveCSS("pointer-events", "auto");
    await expect(layer.locator(".maplibregl-canvas")).toBeVisible();
    await expect(page).toHaveURL(/#ban-do-xe$/);
  });

  test("Bảng giá từ chương 0: nhảy xuống phần cuộn thường, thanh trên đánh dấu, có nền", async ({
    page,
  }) => {
    test.skip(isPortrait(page), "khổ dọc không có viên thuốc");
    await page.goto("/");
    await ready(page);
    await nav(page).getByRole("button", { name: "Bảng giá" }).click();
    await expect(nav(page).locator("[aria-current]")).toHaveText("Bảng giá");
    await expect(nav(page)).toHaveAttribute("data-solid", "1");
    await expect(page.locator("#bang-gia")).toBeInViewport();
  });

  test("khổ dọc: nút Xem bản đồ xe trên thanh từ chương 1, không có ở chương 0", async ({
    page,
  }) => {
    test.skip(!isPortrait(page), "chỉ khổ dọc");
    await page.goto("/");
    await ready(page);
    await expect(nav(page).getByRole("button", { name: "Xem bản đồ xe" })).toHaveCount(0);
    await page.goto("/#qua-cau");
    await ready(page, 3);
    await expect(nav(page).getByRole("button", { name: "Xem bản đồ xe" })).toBeVisible();
  });
});

test.describe("trang mở đầu: giảm chuyển động", () => {
  test.use({ reducedMotion: "reduce" });
  test.setTimeout(READY + 30_000);

  test("Xem bản đồ xe nhảy thẳng tới bản đồ, không có cú bay", async ({ page }) => {
    await page.goto("/");
    await ready(page);
    await page.getByRole("button", { name: "Xem bản đồ xe" }).first().click();
    // Cú bay thường mất vài giây; giảm chuyển động thì bản đồ phủ đủ ngay khi chương 7 sẵn sàng.
    await expect.poll(() => mapOpacity(page), { timeout: 3000 }).toBeGreaterThan(0.99);
  });
});
