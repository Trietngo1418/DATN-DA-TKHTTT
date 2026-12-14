import { expect, test } from "@playwright/test";

// Mẫu kiểm thử giao diện của khung AD-32: tên describe bắt đầu bằng mã yêu cầu để
// scripts/trace.py nhận ra. Phần tự động của NFR-01: ở khổ 360 px không có thanh cuộn ngang,
// trang khai báo tiếng Việt. Phần trên điện thoại thật nằm ở docs/demo/checklist.md.

const PAGES = ["/app/dang-nhap"];

test.describe("NFR-01 khổ 360 px không cuộn ngang", () => {
  for (const path of PAGES) {
    test(path, async ({ page }) => {
      test.skip(test.info().project.name !== "phone-360", "chỉ kiểm ở khổ điện thoại");
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("lang", "vi");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
