import { expect, type Page, test } from "@playwright/test";
import { campusBounds } from "../src/map/campuses";

// Story 4.8: từ bản đồ tới lúc gửi lệnh mở khóa không quá 3 lần chạm, với scooter điện và xe đạp.
// API giả lập (bản preview không có backend); đếm mọi cú chạm tới khi app gửi `POST /me/unlocks`.

const [[w, s], [e, n]] = campusBounds("N");
const CENTRE: [number, number] = [(w + e) / 2, (s + n) / 2];
const MAX_TAPS = 3;

const vehicle = (code: string, vehicle_type: string) => ({
  code,
  vehicle_type,
  status: "available",
  battery_pct: 82,
  range_m: vehicle_type === "bike" ? null : 24_000,
  lon: CENTRE[0],
  lat: CENTRE[1],
  station_id: "st-1",
  station_name: "Bãi giảng đường",
});

async function stubRenter(page: Page, v: ReturnType<typeof vehicle>) {
  const json = (body: unknown, status = 200) => ({ status, json: body });
  await page.route("**/api/v1/stream", (r) => r.abort());
  await page.route("**/api/v1/me/profile", (r) =>
    r.fulfill(
      json({
        id: "00000000-0000-0000-0000-000000000002",
        email: "lananh.nguyen@st.ueh.edu.vn",
        role: "renter",
        renter_kind: "student",
        full_name: "Nguyễn Lan Anh",
        phone: null,
      }),
    ),
  );
  await page.route("**/api/v1/public/map", (r) =>
    r.fulfill(
      json({
        vehicles: [v],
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
        ],
      }),
    ),
  );
  await page.route("**/api/v1/public/tariffs", (r) => r.fulfill(json({ items: [] })));
  await page.route("**/api/v1/me/wallet", (r) => r.fulfill(json({ balance: 50_000, debt: 0 })));
  await page.route("**/api/v1/me/notifications", (r) => r.fulfill(json({ items: [], unread: 0 })));
  const notFound = (code: string) => ({
    status: 404,
    json: { error: { code, message: "", details: {} } },
  });
  await page.route("**/api/v1/me/reservations/current", (r) =>
    r.fulfill(notFound("RESERVATION_NOT_FOUND")),
  );
  await page.route("**/api/v1/me/trips/current", (r) => r.fulfill(notFound("TRIP_NOT_FOUND")));
  await page.route("**/api/v1/me/unlock-checks", (r) =>
    r.fulfill(json({ vehicle_code: v.code, vehicle_type: v.vehicle_type, helmet_required: false })),
  );
  const command = {
    command_id: "6f1b7a3e-0000-4000-8000-000000000001",
    vehicle_code: v.code,
    status: "pending",
    deadline_at: new Date(Date.now() + 30_000).toISOString(),
    trip_id: null,
  };
  await page.route("**/api/v1/me/unlocks", (r) => r.fulfill(json(command, 202)));
  await page.route("**/api/v1/me/unlocks/*", (r) => r.fulfill(json(command)));
}

async function tapCentre(page: Page) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  if (!box) throw new Error("chưa có canvas bản đồ");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

for (const [code, type] of [
  ["N-05", "e_scooter"],
  ["N-11", "bike"],
] as const) {
  test(`mở khóa ${code} (${type}) từ bản đồ trong tối đa ${MAX_TAPS} lần chạm`, async ({
    page,
  }) => {
    await stubRenter(page, vehicle(code, type));
    await page.goto("/app");
    await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
    const sent = page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
    );
    let taps = 0;
    // Chạm 1: chấm xe. Lớp chấm vẽ bất đồng bộ nên chạm lại tới khi thẻ xe hiện (chỉ tính một lần).
    taps += 1;
    await expect(async () => {
      await tapCentre(page);
      await expect(page.getByRole("region", { name: `Thẻ xe ${code}` })).toBeVisible({
        timeout: 800,
      });
    }).toPass({ timeout: 10_000 });
    // Chạm 2: nút mở khóa trên thẻ xe.
    taps += 1;
    await page
      .getByRole("region", { name: `Thẻ xe ${code}` })
      .getByRole("button", { name: `Mở khóa ${code}` })
      .click();
    const req = await sent;
    expect(req.postDataJSON()).toMatchObject({ vehicle_code: code });
    expect(taps).toBeLessThanOrEqual(MAX_TAPS);
    await expect(page).toHaveURL(/\/app\/mo-khoa\//);
    await expect(page.getByRole("heading", { name: `Đang mở khóa ${code}` })).toBeVisible();
  });
}

test(`nhập mã xe từ nút quét cũng trong tối đa ${MAX_TAPS} lần chạm`, async ({ page }) => {
  await stubRenter(page, vehicle("N-11", "bike"));
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
  const sent = page.waitForRequest(
    (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
  );
  let taps = 0;
  taps += 1;
  await page.getByRole("button", { name: "Quét để mở khóa" }).click();
  await expect(page).toHaveURL(/\/app\/quet$/);
  taps += 1;
  await page.getByRole("button", { name: "Nhập mã xe" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("n11");
  taps += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Mở khóa", exact: true }).click();
  const req = await sent;
  expect(req.postDataJSON()).toMatchObject({ vehicle_code: "N-11" });
  expect(taps).toBeLessThanOrEqual(MAX_TAPS);
});
