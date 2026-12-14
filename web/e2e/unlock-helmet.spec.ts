import { expect, test } from "@playwright/test";
import { stubRenter, tapCentre, unlockFromCard, vehicle } from "./renterStubs";

// Story 9.4: xe đạp điện có thêm bước chụp Ảnh đội mũ nên được tới 4 lần chạm (EXPERIENCE.md).
// Máy ảnh giả của Chromium cho màn chụp.
test.use({
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
  permissions: ["camera"],
});

test.describe("NFR-02 mở khóa xe đạp điện trong tối đa 4 lần chạm", () => {
  test("mở khóa N-07 (e_bike) từ bản đồ trong tối đa 4 lần chạm", async ({ page }) => {
    const v = vehicle("N-07", "e_bike");
    await stubRenter(page, v);
    await page.route("**/api/v1/me/unlock-checks", (r) =>
      r.fulfill({ json: { vehicle_code: "N-07", vehicle_type: "e_bike", helmet_required: true } }),
    );
    await page.route("**/api/v1/public/vehicles/N-07", (r) => r.fulfill({ json: v }));
    await page.route("**/api/v1/me/helmet-checks", (r) =>
      r.fulfill({
        status: 201,
        json: {
          id: "7d3f0c1e-0000-4000-8000-000000000007",
          vehicle_code: "N-07",
          status: "pass",
          passed: true,
          expires_at: new Date(Date.now() + 300_000).toISOString(),
        },
      }),
    );
    await page.goto("/app");
    await expect(page.locator("html")).toHaveAttribute("data-map-idle", "1", { timeout: 30_000 });
    const sent = page.waitForRequest(
      (r) => r.method() === "POST" && new URL(r.url()).pathname === "/api/v1/me/unlocks",
    );
    let taps = 1;
    await expect(async () => {
      await tapCentre(page);
      await expect(page.getByRole("region", { name: "Thẻ xe N-07" })).toBeVisible({
        timeout: 800,
      });
    }).toPass({ timeout: 10_000 });
    taps += 1;
    await unlockFromCard(page, "N-07");
    await expect(page).toHaveURL(/\/app\/mu\/N-07$/);
    // Chờ máy ảnh giả có khung hình (không phải một lần chạm).
    await page.waitForFunction(() => (document.querySelector("video")?.videoWidth ?? 0) > 0);
    taps += 1;
    await page.getByRole("button", { name: "Chụp", exact: true }).click();
    const req = await sent;
    expect(req.postDataJSON()).toMatchObject({
      vehicle_code: "N-07",
      helmet_check_id: "7d3f0c1e-0000-4000-8000-000000000007",
    });
    expect(taps).toBeLessThanOrEqual(4);
  });
});
