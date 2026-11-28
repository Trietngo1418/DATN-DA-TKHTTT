// Chụp các trang để giám đốc thẩm mỹ review: mỗi trang ở 360 và 1366 px, cả trang,
// kèm một ảnh sau khi Tab tới linh kiện thứ N để xem vòng tập trung.
// Dùng: node scripts/shoot.mjs <thư mục ra> [baseURL] (mặc định http://127.0.0.1:5173, cần `npm run dev`)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const out = process.argv[2];
const base = process.argv[3] ?? "http://127.0.0.1:5173";
if (!out) {
  console.error("Dùng: node scripts/shoot.mjs <thư mục ra> [baseURL]");
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const pages = process.env.SHOOT_PAGES?.split(",") ?? ["/dev/chu", "/dev/linh-kien", "/"];
const widths = [360, 1366];
const browser = await chromium.launch();
try {
  for (const w of widths) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await ctx.newPage();
    for (const p of pages) {
      await page.goto(base + p);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      const name = p === "/" ? "landing" : p.replaceAll("/", "_").replace(/^_/, "");
      await page.screenshot({ path: join(out, `${name}-${w}.png`), fullPage: true });
      if (p === "/dev/linh-kien") {
        for (const n of [2, 5, 8]) {
          await page.keyboard.press("Tab");
          for (let i = 1; i < n; i++) await page.keyboard.press("Tab");
          await page.screenshot({ path: join(out, `${name}-${w}-tab${n}.png`) });
          await page.reload();
          await page.waitForLoadState("networkidle");
        }
      }
    }
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(`Đã chụp vào ${out}`);
