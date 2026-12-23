import { expect, test } from "@playwright/test";
import { goToN1, isLaptop, stubRenter, unlockRequest, vehicle } from "./renterStubs";

// Story 4.8: từ lúc mở app tới lúc gửi lệnh mở khóa không quá 3 lần chạm, với scooter điện và xe đạp
// (đưa mã QR vào khung không phải một lần chạm). Xe đạp qua màn Ảnh đội mũ (story 9.4) và chạm "Bỏ
// qua" ở đó; máy ảnh không có trong kiểm thử này, nút bỏ qua vẫn phải dùng được.

const MAX_TAPS = 3;

test.describe("NFR-02 mở khóa scooter điện, xe đạp trong tối đa 3 lần chạm", () => {
  for (const [code, type] of [
    ["N-05", "e_scooter"],
    ["N-11", "bike"],
  ] as const) {
    test(`quét QR trên ${code} (${type}) rồi mở khóa trong tối đa ${MAX_TAPS} lần chạm`, async ({
      page,
    }) => {
      await stubRenter(page, vehicle(code, type));
      await page.goto("/app/x/ma-qr-tren-xe");
      await expect(page.getByText(`Đi bằng ${code}`)).toBeVisible();
      const sent = unlockRequest(page);
      let taps = 1;
      await goToN1(page);
      taps += 1;
      await page.getByRole("button", { name: `Mở khóa ${code}` }).click();
      if (type === "bike") {
        await expect(page).toHaveURL(new RegExp(`/app/mu/${code}\\?den=st-2$`));
        taps += 1;
        await page.getByRole("button", { name: "Bỏ qua, mở khóa luôn" }).click();
      }
      expect((await sent).postDataJSON()).toMatchObject({
        vehicle_code: code,
        destination_station_id: "st-2",
      });
      expect(taps).toBeLessThanOrEqual(MAX_TAPS);
      await expect(page).toHaveURL(/\/app\/mo-khoa\//);
      await expect(page.getByRole("heading", { name: `Đang mở khóa ${code}` })).toBeVisible();
    });
  }

  test("từ màn đầu tới khung quét chỉ 2 lần chạm", async ({ page }) => {
    test.skip(isLaptop(page), "laptop gõ mã in trên xe");
    await stubRenter(page, vehicle("N-05", "e_scooter"));
    await page.goto("/app");
    await goToN1(page);
    await page.getByRole("button", { name: "Quét để mở khóa" }).click();
    await expect(page).toHaveURL(/\/app\/quet\?/);
  });
});
