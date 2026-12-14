import { expect, test } from "@playwright/test";
import { isLaptop, stubRenter, tapCentre, unlockFromCard, vehicle } from "./renterStubs";

// Story 4.8: từ bản đồ tới lúc gửi lệnh mở khóa không quá 3 lần chạm, với scooter điện và xe đạp.
// Đếm mọi cú chạm tới khi app gửi `POST /me/unlocks`. Xe đạp qua màn Ảnh đội mũ (story 9.4) và
// chạm "Bỏ qua" ở đó; máy ảnh không có trong kiểm thử này, nút bỏ qua vẫn phải dùng được.

const MAX_TAPS = 3;

test.describe("NFR-02 mở khóa scooter điện, xe đạp trong tối đa 3 lần chạm", () => {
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
      // Chạm 2: nút mở khóa trên thẻ xe (laptop gõ mã in trên xe trước, gõ phím không tính là chạm).
      taps += 1;
      await unlockFromCard(page, code);
      if (type === "bike") {
        await expect(page).toHaveURL(new RegExp(`/app/mu/${code}$`));
        taps += 1;
        await page.getByRole("button", { name: "Bỏ qua, mở khóa luôn" }).click();
      }
      const req = await sent;
      expect(req.postDataJSON()).toMatchObject({ vehicle_code: code });
      expect(taps).toBeLessThanOrEqual(MAX_TAPS);
      await expect(page).toHaveURL(/\/app\/mo-khoa\//);
      await expect(page.getByRole("heading", { name: `Đang mở khóa ${code}` })).toBeVisible();
    });
  }

  test(`nhập mã xe từ nút quét cũng trong tối đa ${MAX_TAPS} lần chạm`, async ({ page }) => {
    await stubRenter(page, vehicle("N-05", "e_scooter"));
    await page.goto("/app");
    await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
    const sent = page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
    );
    let taps = 0;
    if (isLaptop(page)) {
      // Laptop: ô nhập mã nằm sẵn ở đáy danh sách xe bên trái bản đồ.
      const list = page.getByRole("region", { name: "Danh sách xe sẵn sàng" });
      await list.getByRole("textbox", { name: "Mã in trên xe" }).fill("n05");
      taps += 1;
      await list.getByRole("button", { name: "Mở khóa", exact: true }).click();
    } else {
      taps += 1;
      await page.getByRole("button", { name: "Quét để mở khóa" }).click();
      await expect(page).toHaveURL(/\/app\/quet$/);
      taps += 1;
      await page.getByRole("button", { name: "Nhập mã xe" }).click();
      await page.getByRole("dialog").getByRole("textbox").fill("n05");
      taps += 1;
      await page.getByRole("dialog").getByRole("button", { name: "Mở khóa", exact: true }).click();
    }
    const req = await sent;
    expect(req.postDataJSON()).toMatchObject({ vehicle_code: "N-05" });
    expect(taps).toBeLessThanOrEqual(MAX_TAPS);
  });
});
