import { expect, test } from "@playwright/test";
import {
  goToN1,
  isLaptop,
  LECTURE_HALL,
  N1,
  stubRenter,
  unlockRequest,
  vehicle,
} from "./renterStubs";

// Luồng thuê xe một đường (23/12, NT-05): nơi đến, xe và giá, mở khóa. Không có đường nào mở khóa mà
// chưa chọn nơi đến.

test("chọn nơi đến thì thấy giá trước, lệnh mở khóa mang nơi đến", async ({ page }) => {
  await stubRenter(page, vehicle("N-05", "e_scooter"));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Bạn muốn đi đâu?" })).toBeVisible();
  // Bãi đang đứng không phải nơi đến.
  await expect(page.getByRole("link", { name: /^Giảng đường/ })).toHaveCount(0);
  await goToN1(page);
  await expect(page.getByText("500 m · khoảng 2 phút")).toBeVisible();
  const scooter = page.getByRole("radio", { name: /Scooter điện/ });
  await expect(scooter).toBeChecked();
  await expect(page.getByText("3.500đ", { exact: true })).toBeVisible();
  await expect(page.getByText("Đi xong còn 46.500đ")).toBeVisible();
  // Loại không có xe ở bãi thì mờ, ghi lý do.
  await expect(page.getByRole("radio", { name: /Xe đạp điện.*Bãi này hết xe/ })).toBeDisabled();
  const sent = unlockRequest(page);
  // Laptop không quét được: đã chọn N-05 trên màn thì mở khóa đúng chiếc đó.
  if (isLaptop(page)) await page.getByRole("button", { name: "Mở khóa N-05" }).click();
  else {
    await page.getByRole("button", { name: "Quét để mở khóa" }).click();
    await expect(page).toHaveURL(/\/app\/quet\?xe=N-05&den=st-2/);
    await page.getByRole("button", { name: "Nhập mã xe" }).click();
    await page.getByRole("dialog").getByRole("textbox").fill("n05");
    await page.getByRole("dialog").getByRole("button", { name: "Mở khóa", exact: true }).click();
  }
  expect((await sent).postDataJSON()).toEqual({
    vehicle_code: "N-05",
    destination_station_id: N1.id,
  });
  await expect(page).toHaveURL(/\/app\/mo-khoa\/[^?]+\?den=st-2$/);
});

test("quét xe trước thì app vẫn hỏi nơi đến, chưa gửi lệnh mở khóa", async ({ page }) => {
  await stubRenter(page, vehicle("N-05", "e_scooter"));
  let unlocks = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/v1/me/unlocks") unlocks += 1;
  });
  if (isLaptop(page)) await page.goto("/app/quet");
  else {
    await page.goto("/app");
    await page.getByRole("link", { name: "Quét mã xe" }).click();
  }
  await page.getByRole("button", { name: "Nhập mã xe" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("n05");
  await page.getByRole("dialog").getByRole("button", { name: "Đi tiếp" }).click();
  await expect(page).toHaveURL(/\/app\?xe=N-05$/);
  await expect(page.getByText("Đi bằng N-05")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bạn muốn đi đâu?" })).toBeVisible();
  expect(unlocks).toBe(0);
});

test("thấy từng xe của bãi, bấm xe nào thì bước sau chọn sẵn đúng xe đó", async ({ page }) => {
  await stubRenter(page, vehicle("N-05", "e_scooter"));
  const cars = [vehicle("N-05", "e_scooter"), { ...vehicle("N-22", "e_scooter"), battery_pct: 41 }];
  await page.route("**/api/v1/public/map", (r) =>
    r.fulfill({ json: { vehicles: cars, stations: [{ ...LECTURE_HALL, available: 2 }, N1] } }),
  );
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Bãi giảng đường" })).toBeVisible();
  await expect(page.getByRole("button", { name: /N-05.*82%/ })).toBeVisible();
  await page.getByRole("button", { name: /N-22.*41%/ }).click();
  await goToN1(page);
  await expect(page.getByRole("radio", { name: /N-22/ })).toBeChecked();
});

test("ví thiếu tiền thì nút chính là nạp đúng số còn thiếu", async ({ page }) => {
  await stubRenter(page, vehicle("N-05", "e_scooter"));
  await page.route("**/api/v1/me/wallet", (r) => r.fulfill({ json: { balance: 2_000, debt: 0 } }));
  await page.goto("/app/di/st-2");
  await expect(page.getByText("Cần có 10.000đ")).toBeVisible();
  await expect(page.getByRole("link", { name: "Nạp 10.000đ" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Quét để mở khóa" })).toHaveCount(0);
});

test("link cũ của màn Chọn điểm đến về bước hỏi nơi đến", async ({ page }) => {
  await stubRenter(page, vehicle("N-05", "e_scooter"));
  await page.goto("/app/diem-den/N-05");
  await expect(page).toHaveURL(/\/app\?xe=N-05$/);
});
