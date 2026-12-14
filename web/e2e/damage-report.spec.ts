import { expect, test } from "@playwright/test";
import { isLaptop, stubRenter, tapCentre, vehicle } from "./renterStubs";

// Story 7.1, 7.3 (NT-22, thẻ xe): thiếu loại lỗi hay ảnh thì báo tại chỗ, không gửi; đủ thì gửi form
// multipart và sang mục vừa gửi. Xe có Báo hỏng nhẹ vẫn thuê được, thẻ xe hiện ghi chú.

const REPORT_ID = "0b6f7c1e-0000-4000-8000-0000000000d1";
// Ảnh PNG 1×1 để chọn qua "Chọn ảnh có sẵn" (máy chạy kiểm thử không có máy ảnh).
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function setup(page: import("@playwright/test").Page) {
  const v = { ...vehicle("N-05", "e_scooter"), damage_notes: ["brake"] };
  await stubRenter(page, v);
  const created = {
    id: REPORT_ID,
    vehicle_code: "N-05",
    trip_id: null,
    category: "tire",
    description: "Lốp sau xẹp hẳn.",
    photos: ["/api/v1/media/anh-1"],
    status: "new",
    created_at: new Date().toISOString(),
    closed_at: null,
  };
  await page.route("**/api/v1/me/damage-reports", (r) => r.fulfill({ status: 201, json: created }));
  await page.route(`**/api/v1/me/cases/damage/${REPORT_ID}`, (r) =>
    r.fulfill({
      json: {
        kind: "damage",
        id: REPORT_ID,
        created_at: created.created_at,
        status: "new",
        vehicle_code: "N-05",
        content: created.description,
        result: { category: "tire", photos: created.photos },
        trip_id: null,
      },
    }),
  );
  await page.route("**/api/v1/media/*", (r) =>
    r.fulfill({ status: 200, body: PNG, contentType: "image/png" }),
  );
}

test("thiếu loại lỗi và ảnh thì báo tại chỗ, đủ thì gửi multipart và sang mục vừa gửi", async ({
  page,
}) => {
  await setup(page);
  const posts: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/v1/me/damage-reports")) posts.push(r.url());
  });
  await page.goto("/app/bao-hong/N-05");
  await page.getByRole("button", { name: "Gửi báo hỏng" }).click();
  await expect(page.getByText("Chọn một loại lỗi.")).toBeVisible();
  await expect(page.getByText("Cần ít nhất một ảnh chỗ hỏng.")).toBeVisible();
  expect(posts).toHaveLength(0);

  await page.getByText("Lốp", { exact: true }).click();
  await page.getByRole("button", { name: "Chụp ảnh" }).click();
  // Màn chụp có lối quay lại form.
  await expect(page.getByRole("button", { name: "Quay lại form báo hỏng" })).toBeVisible();
  await page.locator("input[type=file]").setInputFiles({
    name: "lop.png",
    mimeType: "image/png",
    buffer: PNG,
  });
  await expect(page.getByText("1/3 ảnh")).toBeVisible();
  await page.getByLabel("Mô tả thêm").fill("Lốp sau xẹp hẳn.");

  const sent = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/v1/me/damage-reports"),
  );
  await page.getByRole("button", { name: "Gửi báo hỏng" }).click();
  const body = (await sent).postDataBuffer()?.toString("latin1") ?? "";
  expect(body).toMatch(/name="vehicle_code"\r\n\r\nN-05\r\n/);
  expect(body).toMatch(/name="category"\r\n\r\ntire\r\n/);
  expect(body).toMatch(/name="photos"; filename="lop.png"/);
  await expect(page).toHaveURL(new RegExp(`/app/ho-tro/bao-hong/${REPORT_ID}$`));
  await expect(page.getByText("Báo hỏng đã gửi, app sẽ báo bạn khi xe sửa xong.")).toBeVisible();
});

test("xe có Báo hỏng nhẹ vẫn mở khóa được, thẻ xe hiện ghi chú và lối báo hỏng", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/app");
  await page.waitForSelector("html[data-map-idle]");
  await tapCentre(page);
  await expect(page.getByText("Xe có lỗi nhẹ đang chờ sửa: phanh. Xe vẫn đi được.")).toBeVisible();
  const card = page.getByRole("region", { name: "Thẻ xe N-05" });
  await expect(
    isLaptop(page)
      ? card.getByRole("button", { name: "Mở khóa", exact: true })
      : card.getByRole("button", { name: "Mở khóa N-05" }),
  ).toBeEnabled();
  await page.getByRole("link", { name: "Báo hỏng xe này" }).click();
  await expect(page).toHaveURL(/\/app\/bao-hong\/N-05$/);
  await expect(page.getByRole("heading", { name: "Báo hỏng xe N-05" })).toBeVisible();
});
