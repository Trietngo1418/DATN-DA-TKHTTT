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

const lot = (id: string, name: string, dLat: number, available: number) => ({
  id,
  campus: "N",
  name,
  lon: CENTRE[0],
  lat: CENTRE[1] + dLat,
  radius_m: 20,
  capacity: 20,
  available,
});
/** Bãi lấy xe và bãi đến của mọi kiểm thử. */
export const LECTURE_HALL = lot("st-1", "Bãi giảng đường", 0.0004, 1);
export const N1 = lot("st-2", "Bãi tòa N1", -0.0005, 0);
const WAY = { line: [CENTRE, [N1.lon, N1.lat]], length_m: 500, duration_s: 110 };
export const FARE = {
  unlock_fee: 2000,
  minutes: 2,
  minute_fee: 1000,
  billed_m: 500,
  distance_fee: 500,
  total: 3500,
};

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
        stations: [LECTURE_HALL, N1],
      }),
    ),
  );
  await page.route(`**/api/v1/public/vehicles/${v.code}`, (r) => r.fulfill(json(v)));
  await page.route("**/api/v1/public/qr/*", (r) => r.fulfill(json(v)));
  await page.route("**/api/v1/public/stations/*/ways", (r) =>
    r.fulfill(json({ items: [{ station_id: N1.id, ...WAY }] })),
  );
  await page.route("**/api/v1/me/route-estimates", (r) =>
    r.fulfill(json({ station_id: N1.id, station_name: N1.name, route: WAY, fare: FARE })),
  );
  await page.route("**/api/v1/me/trips?*", (r) =>
    r.fulfill(json({ items: [], total: 0, page: 1, page_size: 20 })),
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

/** Laptop từ 1024px (story 4.18): không quét được nên gõ mã in trên xe. */
export const isLaptop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;

/** Bước 1: chọn "Tòa N1" làm nơi đến, một lần chạm. */
export async function goToN1(page: Page) {
  await page.getByRole("link", { name: /Tòa N1/ }).click();
  await page.getByRole("heading", { name: "Tới tòa N1" }).waitFor();
}

/** Lời gọi mở khóa mà app gửi đi. */
export const unlockRequest = (page: Page) =>
  page.waitForRequest(
    (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
  );
