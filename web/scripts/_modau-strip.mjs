// Chụp dải khung dọc đường bay máy quay trang mở đầu mới (story 14.12) để soát máy xuyên nhà, cây.
// Dùng: node scripts/_modau-strip.mjs <thư mục ra> [base]  · U="0,0.05,…" SIZE=1440x900 PORTRAIT=1
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const out = process.argv[2];
const base = process.argv[3] ?? "http://127.0.0.1:5175";
mkdirSync(out, { recursive: true });
const [w, h] = (process.env.SIZE ?? "1440x900").split("x").map(Number);
const us = (process.env.U ?? Array.from({ length: 41 }, (_, i) => (i / 40).toFixed(3)).join(","))
  .split(",")
  .map(Number);
const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(`${base}/mo-dau?dung=1${process.env.Q ?? ""}`, { waitUntil: "load" });
await page.waitForFunction(
  () => Number(document.documentElement.dataset.modauReady ?? -1) >= 0,
  null,
  { timeout: 120000 },
);
await page.waitForTimeout(2500);
for (const u of us) {
  await page.evaluate((x) => window.__modauGo?.(x), u);
  await page
    .waitForFunction(
      () =>
        Number(document.documentElement.dataset.modauReady ?? -1) >= (window.__modau?.chapter ?? 0),
      null,
      { timeout: 120000 },
    )
    .catch(() => {});
  await page.waitForTimeout(Number(process.env.SETTLE ?? 700));
  await page.screenshot({ path: join(out, `u${u.toFixed(3)}.png`) });
  console.log(u);
}
await browser.close();
