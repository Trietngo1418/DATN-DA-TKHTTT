import { expect, type Page, test } from "@playwright/test";
import { campusBounds } from "../src/map/campuses";

// Bản đồ xe cho Khách (`/app`, phần Khách của story 4.4) và lớp bản đồ hạ cánh ở nhịp 6 (story 14.7).
// API công khai được giả lập: bản dựng preview không có proxy tới backend.

const [[w, s], [e, n]] = campusBounds("N");
/** Tâm khung Cơ sở N: bản đồ mở bằng fitBounds lề đều nên điểm này nằm giữa khung. */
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

async function clickCentre(page: Page) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  if (!box) throw new Error("chưa có canvas bản đồ");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
async function clickEmpty(page: Page) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  if (!box) throw new Error("chưa có canvas bản đồ");
  await page.mouse.click(box.x + 30, box.y + box.height * 0.38);
}

async function stubApi(page: Page) {
  await page.route("**/api/v1/public/map", (r) => r.fulfill({ json: MAP }));
  await page.route("**/api/v1/public/tariffs", (r) => r.fulfill({ json: TARIFFS }));
}

test.describe("FR-06, FR-07 bản đồ xe cho Khách", () => {
  test.beforeEach(async ({ page }) => {
    await stubApi(page);
    await page.goto("/app");
    await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
  });

  test("bộ lọc có số xe từng Loại xe và lọc chấm thật", async ({ page }) => {
    await expect(page.getByRole("radio", { name: /Tất cả\s*3/ })).toBeChecked();
    await expect(page.getByRole("radio", { name: /Scooter điện\s*1/ })).toBeVisible();
    await page.getByRole("radio", { name: /Xe đạp\s*1$/ }).click();
    await expect(page.getByRole("radio", { name: /Xe đạp\s*1$/ })).toBeChecked();
    // Chỗ chấm N-05 (scooter) giờ trống: bấm vào không mở thẻ nào.
    await clickCentre(page);
    await expect(page.getByRole("region", { name: /Thẻ xe/ })).toHaveCount(0);
    await page.getByRole("radio", { name: /Scooter điện\s*1/ }).click();
    // Lớp chấm cập nhật bất đồng bộ (worker của MapLibre): bấm lại tới khi chấm đã vẽ.
    await expect(async () => {
      await clickCentre(page);
      await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toBeVisible({ timeout: 800 });
    }).toPass({ timeout: 10_000 });
  });

  test("ghim bãi có số xe sẵn sàng", async ({ page }) => {
    await expect(page.getByRole("img", { name: "Bãi tòa N1, 2 xe sẵn sàng" })).toBeVisible();
    await expect(page.getByRole("img", { name: "Bãi giảng đường, 1 xe sẵn sàng" })).toBeVisible();
  });

  test("chạm chấm xe mở thẻ xe, nút chính dẫn tới đăng nhập", async ({ page }) => {
    const canvas = page.locator(".maplibregl-canvas");
    const box = await canvas.boundingBox();
    if (!box) throw new Error("chưa có canvas bản đồ");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const card = page.getByRole("region", { name: "Thẻ xe N-05" });
    await expect(card).toBeVisible();
    await expect(card).toContainText("82% · còn khoảng 24 km");
    await expect(card).toContainText("2.000đ mở khóa");
    await expect(card).toContainText("500đ/phút · 1.000đ/km");
    await card.getByRole("link", { name: "Đăng nhập để thuê xe" }).click();
    await expect(page).toHaveURL(/\/app\/dang-nhap$/);
    await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  });

  test("chọn Loại xe khác thì thẻ xe đang mở đóng lại", async ({ page }) => {
    const box = await page.locator(".maplibregl-canvas").boundingBox();
    if (!box) throw new Error("chưa có canvas bản đồ");
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toBeVisible();
    await page.getByRole("radio", { name: /Xe đạp\s*1$/ }).click();
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toHaveCount(0);
  });

  test("chạm nền bản đồ thì đóng thẻ xe, vẫn ở bản đồ", async ({ page }) => {
    await clickCentre(page);
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toBeVisible();
    await clickEmpty(page);
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toHaveCount(0);
    await expect(page).toHaveURL(/\/app$/);
  });

  test("nút đóng thẻ xe", async ({ page }) => {
    await clickCentre(page);
    const card = page.getByRole("region", { name: "Thẻ xe N-05" });
    await card.getByRole("button", { name: "Đóng thẻ xe" }).click();
    await expect(card).toHaveCount(0);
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
    await expect(page.getByRole("radio", { name: /Tất cả\s*3/ })).toBeVisible();
  });
});

test.describe("trang mở đầu: hạ cánh vào bản đồ thật", () => {
  test("cuối nhịp 6 lớp bản đồ hiện đủ và bấm được", async ({ page }) => {
    await stubApi(page);
    await page.goto("/");
    await expect(page.locator(".landing")).toHaveAttribute("data-ready", "1", { timeout: 90_000 });
    await page.getByRole("button", { name: "Bản đồ xe" }).first().click();
    const layer = page.locator("[data-landing-map]");
    await expect
      .poll(() => layer.evaluate((el) => Number((el as HTMLElement).style.opacity || 0)), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0.95);
    await expect(layer).toHaveCSS("pointer-events", "auto");
    await expect(layer.locator(".maplibregl-canvas")).toBeVisible();
    // Khổ dọc: Cơ sở N nằm dưới bảng trượt "Bãi nào còn xe", không bấm tới chấm được (thẻ xe kiểm ở /app).
    if ((page.viewportSize()?.width ?? 0) < 640) return;
    // Bấm đúng chấm N-05 (chiếu tọa độ qua bản đồ của lớp hạ cánh) thì mở thẻ xe.
    await expect
      .poll(() => layer.evaluate((el) => Boolean((el as { mapForTest?: unknown }).mapForTest)))
      .toBe(true);
    const pt = await layer.evaluate((el, ll) => {
      const m = (
        el as unknown as { mapForTest: { project: (p: number[]) => { x: number; y: number } } }
      ).mapForTest;
      return m.project(ll);
    }, CENTRE);
    const box = await layer.boundingBox();
    if (!box) throw new Error("chưa có lớp bản đồ");
    await page.mouse.click(box.x + pt.x, box.y + pt.y);
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toBeVisible();
    // Lăn chuột ngược trên lớp bản đồ: trang cuộn lên (bản đồ không giữ sự kiện để phóng), lớp mờ đi, thẻ đóng.
    const before = await page.evaluate(() => window.scrollY);
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -900);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(before);
    // Lớp mờ đi, rồi được gỡ hẳn khi phim lùi khỏi nhịp 5 (không còn phần tử thì coi là độ hiện 0).
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const el = document.querySelector<HTMLElement>("[data-landing-map]");
            return el ? Number(el.style.opacity || 0) : 0;
          }),
        { timeout: 10_000 },
      )
      .toBeLessThan(0.5);
    await expect(page.getByRole("region", { name: "Thẻ xe N-05" })).toHaveCount(0);
  });
});
