import type { Page } from "@playwright/test";
import { campusBounds } from "../src/map/campuses";

// Giả lập API của Người thuê cho các kiểm thử luồng mở khóa (bản preview không có backend).

const [[w, s], [e, n]] = campusBounds("N");
export const CENTRE: [number, number] = [(w + e) / 2, (s + n) / 2];

export const vehicle = (code: string, vehicle_type: string) => ({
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

export async function stubRenter(page: Page, v: ReturnType<typeof vehicle>) {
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
  await page.route(`**/api/v1/public/vehicles/${v.code}`, (r) => r.fulfill(json(v)));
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

export async function tapCentre(page: Page) {
  const box = await page.locator(".maplibregl-canvas").boundingBox();
  if (!box) throw new Error("chưa có canvas bản đồ");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Laptop từ 1024px (story 4.18): thẻ xe mở khóa bằng ô nhập mã in trên xe thay cho nút "Mở khóa N-05". */
export const isLaptop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Một lần chạm mở khóa trên thẻ xe: điện thoại bấm "Mở khóa <mã>", laptop gõ mã rồi bấm "Mở khóa". */
export async function unlockFromCard(page: Page, code: string) {
  const card = page.getByRole("region", { name: `Thẻ xe ${code}` });
  if (isLaptop(page)) {
    await card.getByRole("textbox", { name: "Mã in trên xe" }).fill(code);
    await card.getByRole("button", { name: "Mở khóa", exact: true }).click();
  } else {
    await card.getByRole("button", { name: `Mở khóa ${code}` }).click();
  }
}
