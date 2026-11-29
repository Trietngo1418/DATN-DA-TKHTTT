// Chụp nền bản đồ thật cho màn điện thoại khổng lồ của trang mở đầu: mở `/dev/ban-do-man-dien-thoai` (MapLibre,
// kiểu bản đồ của app, đúng khung ô mặt bằng mà màn phủ), chờ vẽ xong, chụp ở hệ số 3 (1080 × 2346, bằng canvas
// màn) rồi nén WebP vào `public/landing/phone-map.webp`. Chạy lại khi đổi kiểu bản đồ, token màu hay tệp nền.
// Dùng: node scripts/phone-map.mjs [baseURL] (mặc định http://127.0.0.1:5173, cần `npm run dev`)
import { mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const out = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "landing",
  "phone-map.webp",
);
mkdirSync(dirname(out), { recursive: true });

const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({
    viewport: { width: 400, height: 820 },
    deviceScaleFactor: 3,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${base}/dev/ban-do-man-dien-thoai`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForSelector("html[data-map-idle]", { timeout: 30_000 });
  const png = await page.locator("[data-phone-map]").screenshot();
  if (errors.length) throw new Error(`Trang lỗi: ${errors.join(" | ")}`);
  await sharp(png).webp({ quality: 86, effort: 6 }).toFile(out);
  const meta = await sharp(out).metadata();
  console.log(
    `Đã ghi ${out}: ${meta.width} × ${meta.height}, ${Math.round(statSync(out).size / 1024)} KB`,
  );
} finally {
  await browser.close();
}
