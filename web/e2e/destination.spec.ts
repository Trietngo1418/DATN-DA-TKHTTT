import { expect, test } from "@playwright/test";
import { CENTRE, stubRenter, vehicle } from "./renterStubs";

// Story 10.1 phần 10.2 (NT-05): chọn Bãi điểm đến thì thấy Cước ước tính, mở khóa gửi kèm Bãi đó;
// "Bỏ qua, chọn sau" mở khóa không kèm.

const N1 = {
  id: "st-2",
  campus: "N",
  name: "Bãi tòa N1",
  lon: CENTRE[0],
  lat: CENTRE[1] - 0.0005,
  radius_m: 20,
  capacity: 16,
  available: 3,
};

async function setup(page: import("@playwright/test").Page) {
  const v = vehicle("N-05", "e_scooter");
  await stubRenter(page, v);
  await page.route("**/api/v1/public/map", (r) =>
    r.fulfill({
      json: {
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
          N1,
        ],
      },
    }),
  );
  await page.route("**/api/v1/me/route-estimates", (r) =>
    r.fulfill({
      json: {
        station_id: N1.id,
        station_name: N1.name,
        route: { line: [CENTRE, [N1.lon, N1.lat]], length_m: 500, duration_s: 110 },
        fare: {
          unlock_fee: 2000,
          minutes: 2,
          minute_fee: 1000,
          billed_m: 500,
          distance_fee: 500,
          total: 3500,
        },
      },
    }),
  );
  // Bọc trong đối tượng: trả thẳng promise thì `await setup()` sẽ chờ luôn yêu cầu mở khóa.
  return {
    sent: page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
    ),
  };
}

test("chọn Bãi tòa N1 thì thấy Cước ước tính và lệnh mở khóa mang điểm đến", async ({ page }) => {
  const { sent } = await setup(page);
  await page.goto("/app/diem-den/N-05");
  // Bãi xe đang đỗ không nằm trong danh sách điểm đến.
  await expect(page.getByRole("radio", { name: "Bãi tòa N1" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Bãi giảng đường" })).toHaveCount(0);
  await page.getByText("Bãi tòa N1", { exact: true }).click();
  await expect(page.getByText("Ước tính tới Bãi tòa N1")).toBeVisible();
  await expect(page.getByText("0,5 km · khoảng 2 phút")).toBeVisible();
  await page.getByRole("button", { name: "Mở khóa N-05" }).click();
  expect((await sent).postDataJSON()).toEqual({
    vehicle_code: "N-05",
    destination_station_id: N1.id,
  });
  await expect(page).toHaveURL(/\/app\/mo-khoa\/[^?]+\?den=st-2$/);
});

test("bỏ qua chọn sau thì mở khóa không kèm điểm đến", async ({ page }) => {
  const { sent } = await setup(page);
  await page.goto("/app/diem-den/N-05");
  await page.getByRole("button", { name: "Bỏ qua, chọn sau" }).click();
  expect((await sent).postDataJSON()).toEqual({ vehicle_code: "N-05" });
});
