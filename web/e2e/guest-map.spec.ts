import { expect, type Page, test } from "@playwright/test";
import { campusBounds } from "../src/map/campuses";

// Màn đầu cho Khách (`/app`, làm lại 23/12) và lớp bản đồ hạ cánh ở nhịp 6 (story 14.7).
// API công khai được giả lập: bản dựng preview không có proxy tới backend.

const [[w, s], [e, n]] = campusBounds("N");
/** Tâm khung Cơ sở N: chỗ đặt các bãi và xe giả lập. */
const CENTRE: [number, number] = [(w + e) / 2, (s + n) / 2];

const MAP = {
  vehicles: [
    {
      code: "N-05",
      vehicle_type: "e_scooter",
      status: "available",
      battery_pct: 82,
      range_m: 24_000,
      lon: CENTRE[0],
      lat: CENTRE[1],
      station_id: "st-1",
      station_name: "Bãi giảng đường",
    },
    {
      code: "N-07",
      vehicle_type: "e_bike",
      status: "available",
      battery_pct: 70,
      range_m: 30_000,
      lon: CENTRE[0] + 0.0012,
      lat: CENTRE[1] + 0.0008,
      station_id: "st-2",
      station_name: "Bãi tòa N1",
    },
    {
      code: "N-11",
      vehicle_type: "bike",
      status: "available",
      battery_pct: 100,
      range_m: null,
      lon: CENTRE[0] - 0.0012,
      lat: CENTRE[1] - 0.0008,
      station_id: "st-2",
      station_name: "Bãi tòa N1",
    },
  ],
  stations: [
    {
      id: "st-1",
      campus: "N",
      name: "Bãi giảng đường",
      lon: CENTRE[0],
      lat: CENTRE[1] + 0.0004,
      radius_m: 20,
      capacity: 20,
      available: 1,
    },
    {
      id: "st-2",
      campus: "N",
      name: "Bãi tòa N1",
      lon: CENTRE[0] + 0.0015,
      lat: CENTRE[1],
      radius_m: 20,
      capacity: 20,
      available: 2,
    },
  ],
};
const TARIFFS = {
  items: [
    ["e_scooter", 2000, 500, 1000],
    ["e_bike", 1000, 250, 500],
    ["bike", 500, 100, 200],
  ].map(([vehicle_type, unlock_fee, per_minute, per_km]) => ({
    renter_kind: "student",
    vehicle_type,
    unlock_fee,
    per_minute,
    per_km,
    effective_from: "2026-01-01T00:00:00Z",
  })),
};

async function stubApi(page: Page) {
  await page.route("**/api/v1/public/map", (r) => r.fulfill({ json: MAP }));
  await page.route("**/api/v1/public/tariffs", (r) => r.fulfill({ json: TARIFFS }));
  await page.route("**/api/v1/public/stations/*/ways", (r) =>
    r.fulfill({
      json: {
        items: [
          {
            station_id: "st-1",
            length_m: 500,
            duration_s: 110,
            line: [CENTRE, [CENTRE[0] + 0.0015, CENTRE[1]]],
          },
        ],
      },
    }),
  );
}

test.describe("FR-06, FR-07 màn đầu cho Khách", () => {
  test.beforeEach(async ({ page }) => {
    await stubApi(page);
    await page.goto("/app");
    await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
  });

  test("hỏi nơi đến, thấy bãi lấy xe và từng xe ở đó", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Bạn muốn đi đâu?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Bãi tòa N1" })).toBeVisible();
    await expect(page.getByRole("button", { name: /N-07.*70%/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /N-11/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Giảng đường/ })).toContainText("500 m");
  });

  test("đổi bãi lấy xe thì danh sách nơi đến đổi theo", async ({ page }) => {
    await page.getByRole("button", { name: "Đổi bãi" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Giảng đường/ })
      .click();
    await expect(page.getByRole("heading", { name: "Bãi giảng đường" })).toBeVisible();
    await expect(page.getByRole("button", { name: /N-05.*82%/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Tòa N1/ })).toBeVisible();
  });

  test("Khách thấy giá theo Bảng giá, nút chính dẫn tới đăng nhập", async ({ page }) => {
    await page.getByRole("link", { name: /Giảng đường/ }).click();
    await expect(page.getByRole("heading", { name: "Tới giảng đường" })).toBeVisible();
    // Xe đạp điện: 1.000 + 2 phút x 250 + 0,5 km x 500.
    await expect(page.getByText("1.750đ", { exact: true })).toBeVisible();
    await expect(page.getByText("Bãi này hết xe")).toHaveCount(1);
    await page.getByRole("link", { name: "Đăng nhập để thuê xe" }).click();
    await expect(page).toHaveURL(/\/app\/dang-nhap/);
    await expect(page.getByRole("button", { name: "Đăng nhập" })).toBeVisible();
  });

  test("làm mới vị trí xe trong tối đa 10 giây", async ({ page }) => {
    const at: number[] = [];
    await page.route("**/api/v1/public/map", (r) => {
      at.push(Date.now());
      return r.fulfill({ json: MAP });
    });
    await expect.poll(() => at.length, { timeout: 25_000, intervals: [500] }).toBeGreaterThan(1);
    expect(at[1] - at[0]).toBeLessThan(10_800);
  });

  test("API lỗi thì báo và cho thử lại", async ({ page }) => {
    await page.route("**/api/v1/public/map", (r) => r.fulfill({ status: 503, body: "" }));
    await page.reload();
    await expect(page.getByRole("alert")).toContainText("Chưa tải được bản đồ xe", {
      timeout: 30_000,
    });
    await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
    await page.route("**/api/v1/public/map", (r) => r.fulfill({ json: MAP }));
    await page.getByRole("button", { name: "Thử lại" }).click();
    await expect(page.getByRole("alert")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByRole("link", { name: /Giảng đường/ })).toBeVisible();
  });
});

test.describe("trang mở đầu: hạ cánh vào bản đồ thật", () => {
  test("chương 7 lớp bản đồ hiện đủ, bấm được; cuộn ngược thì lớp mờ đi", async ({ page }) => {
    test.setTimeout(120_000);
    await stubApi(page);
    await page.goto("/");
    await expect
      .poll(() => page.evaluate(() => Number(document.documentElement.dataset.modauReady ?? -1)), {
        timeout: 90_000,
      })
      .toBeGreaterThanOrEqual(0);
    await page.getByRole("button", { name: "Xem bản đồ xe" }).first().click();
    const opacity = () =>
      page.evaluate(() => {
        const el = document.querySelector<HTMLElement>("[data-modau-map]");
        return el ? Number(el.style.opacity || 0) : 0;
      });
    await expect.poll(opacity, { timeout: 15_000 }).toBeGreaterThan(0.95);
    const layer = page.locator("[data-modau-map]");
    await expect(layer).toHaveCSS("pointer-events", "auto");
    await expect(layer.locator(".maplibregl-canvas")).toBeVisible();
    // Lăn chuột ngược trên lớp bản đồ: trang cuộn lên (bản đồ không giữ sự kiện để phóng), lớp mờ đi.
    const before = await page.evaluate(() => window.scrollY);
    const box = await layer.boundingBox();
    if (!box) throw new Error("chưa có lớp bản đồ");
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -900);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
    await expect.poll(opacity, { timeout: 10_000 }).toBeLessThan(0.5);
  });
});
