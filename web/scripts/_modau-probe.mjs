// Dò va chạm đường bay máy quay trang mở đầu mới (story 14.12): báo các tiến độ máy cách vật dưới ngưỡng.
// Dùng: node scripts/_modau-probe.mjs [base]  · FROM=0 TO=1 STEP=0.001 MIN=0.6 PORTRAIT=1
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5175";
const from = Number(process.env.FROM ?? 0);
const to = Number(process.env.TO ?? 1);
const step = Number(process.env.STEP ?? 0.001);
const min = Number(process.env.MIN ?? 0.6);
const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
await page.goto(`${base}/mo-dau?dung=1&u=${to}`, { waitUntil: "load" });
// Chờ mọi chương đã tải (tiến độ cuối kéo tải đủ tám chương).
await page.waitForFunction(
  (r) => Number(document.documentElement.dataset.modauReady ?? -1) >= r,
  Number(process.env.READY ?? 7),
  { timeout: 180000 },
);
await page.waitForTimeout(1500);
const us = [];
for (let u = from; u <= to + 1e-9; u += step) us.push(Number(u.toFixed(4)));
const res = await page.evaluate(
  ([list, p]) => window.__modauProbe?.(list, p) ?? [],
  [us, !!process.env.PORTRAIT],
);
let run = null;
for (const r of res) {
  if (r.d < min) {
    if (!run) run = { a: r.u, b: r.u, d: r.d, hit: r.hit };
    else {
      run.b = r.u;
      if (r.d < run.d) Object.assign(run, { d: r.d, hit: r.hit });
    }
  } else if (run) {
    console.log(`va ${run.a}–${run.b}  gần nhất ${run.d.toFixed(2)} m  ${run.hit}`);
    run = null;
  }
}
if (run) console.log(`va ${run.a}–${run.b}  gần nhất ${run.d.toFixed(2)} m  ${run.hit}`);
console.log(`đã dò ${res.length} điểm`);
await browser.close();
