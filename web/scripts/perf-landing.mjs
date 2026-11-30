// Đo độ mượt của trang mở đầu khi cuộn qua một đoạn: cuộn đều từ u0 tới u1 trong `secs` giây, ghi thời gian từng
// khung (rAF). In trung bình, p95, khung tệ nhất và số khung quá 33 ms. Cần `npm run dev` và máy có GPU.
// Dùng: node scripts/perf-landing.mjs [u0] [u1] [secs] [baseURL]
import { chromium } from "@playwright/test";

const u0 = Number(process.argv[2] ?? 0.42);
const u1 = Number(process.argv[3] ?? 0.62);
const secs = Number(process.argv[4] ?? 6);
const base = process.argv[5] ?? "http://127.0.0.1:5173";

const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({
    viewport: {
      width: Number(process.env.PERF_W ?? 1440),
      height: Number(process.env.PERF_H ?? 900),
    },
    deviceScaleFactor: Number(process.env.PERF_DPR ?? 1),
  });
  await page.goto(`${base}/?u=${u0}`);
  await page.waitForSelector("html[data-landing-ready]", { timeout: 60_000 });
  await page.waitForTimeout(800);
  const frames = await page.evaluate(
    ({ u0, u1, secs }) =>
      new Promise((resolve) => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const out = [];
        const t0 = performance.now();
        let last = t0;
        const tick = (t) => {
          out.push(t - last);
          last = t;
          const k = Math.min(1, (t - t0) / (secs * 1000));
          window.scrollTo({ top: (u0 + (u1 - u0) * k) * max, behavior: "instant" });
          if (k < 1) requestAnimationFrame(tick);
          else resolve(out.slice(2));
        };
        requestAnimationFrame(tick);
      }),
    { u0, u1, secs },
  );
  const sorted = [...frames].sort((a, b) => a - b);
  const avg = frames.reduce((a, b) => a + b, 0) / frames.length;
  const p95 = sorted[Math.floor(sorted.length * 0.95)];
  const slow = frames.filter((f) => f > 33).length;
  console.log(
    `u ${u0}→${u1}: ${frames.length} khung, trung bình ${avg.toFixed(1)} ms (${(1000 / avg).toFixed(0)} fps), p95 ${p95.toFixed(1)} ms, tệ nhất ${sorted[sorted.length - 1].toFixed(1)} ms, ${slow} khung quá 33 ms`,
  );
} finally {
  await browser.close();
}
