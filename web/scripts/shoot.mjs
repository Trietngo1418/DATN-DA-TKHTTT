// Chụp các trang để giám đốc thẩm mỹ review: mỗi trang ở 360 và 1366 px, cả trang,
// kèm một ảnh sau khi Tab tới linh kiện thứ N để xem vòng tập trung.
// Ghi lại request ra ngoài origin và lỗi console; có thì thoát mã 1 (bản đồ phải chạy không cần mạng ngoài).
// Dùng: node scripts/shoot.mjs <thư mục ra> [baseURL] (mặc định http://127.0.0.1:5173, cần `npm run dev`)
// SHOOT_LANDING=1: chụp trang mở đầu điện ảnh ở các mốc tiến độ (đoạn đứng yên và giữa đoạn chuyển của bảy
// nhịp), khổ 1440 × 900 và 390 × 844, chỉ khung nhìn (trang dài 1500vh). SHOOT_U="0,0.16" chọn mốc riêng.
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

const LANDING_U = (
  process.env.SHOOT_U ??
  "0,0.09,0.16,0.27,0.33,0.38,0.47,0.56,0.655,0.72,0.8,0.835,0.865,0.9,0.945,1"
)
  .split(",")
  .filter(Boolean);
const landingMode = process.env.SHOOT_LANDING === "1";
const pages = (
  landingMode
    ? LANDING_U.map((u) => `/?u=${u}`)
    : (process.env.SHOOT_PAGES?.split(",") ?? [
        "/dev/chu",
        "/dev/linh-kien",
        "/dev/ban-do",
        "/dev/ban-do?che-do=quan-tri",
        "/dev/ban-do?chon=N-02",
        "/dev/mo-hinh",
        "/dev/mo-hinh?m=ba-xe",
        "/dev/co-so-n",
        "/dev/co-so-n?dan-xe=50",
        "/",
      ])
).filter(Boolean);
const origin = new URL(base).origin;
const problems = [];
// Chờ dấu hiệu vẽ xong của trang có canvas.
const READY = {
  "/dev/ban-do": "data-map-idle",
  "/dev/mo-hinh": "data-model-ready",
  "/dev/co-so-n": "data-model-ready",
  "/dev/dien-thoai": "data-model-ready",
};
const isLanding = (p) => p === "/" || p.startsWith("/?");
// SHOOT_ONLY=390 hoặc 1440: chỉ chụp một khổ của trang mở đầu.
const sizes = landingMode
  ? [
      [1440, 900, 1],
      [390, 844, 2],
    ].filter(([w]) => !process.env.SHOOT_ONLY || String(w) === process.env.SHOOT_ONLY)
  : [
      [360, 900, 2],
      [1366, 900, 2],
    ];
// Dùng GPU của máy (nếu có): cảnh Cơ sở N có hậu kỳ và bóng 4096 px, vẽ bằng CPU thì quá 20 giây mới xong.
const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  for (const [w, h, dpr] of sizes) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      deviceScaleFactor: dpr,
    });
    const page = await ctx.newPage();
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.protocol.startsWith("http") && u.origin !== origin)
        problems.push(`request ra ngoài: ${r.url()}`);
    });
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`lỗi console (${w}px): ${m.text()}`);
    });
    page.on("pageerror", (e) => problems.push(`lỗi trang (${w}px): ${e.message}`));
    for (const p of pages) {
      await page.goto(base + p);
      const ready = isLanding(p) ? "data-landing-ready" : READY[p.split("?")[0]];
      if (!ready) await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);
      if (ready) {
        try {
          await page.waitForSelector(`html[${ready}]`, { timeout: isLanding(p) ? 60_000 : 20_000 });
        } catch {
          problems.push(`${p} (${w}px) không báo vẽ xong sau ${isLanding(p) ? 60 : 20} giây`);
          continue;
        }
      }
      const name =
        p === "/"
          ? "landing"
          : isLanding(p)
            ? `landing-u${p.slice(4)}`
            : p.replace(/[^\w.-]/g, "_").replace(/^_/, "");
      await page.screenshot({ path: join(out, `${name}-${w}.png`), fullPage: !isLanding(p) });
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
if (problems.length) {
  for (const p of new Set(problems)) console.error(p);
  process.exit(1);
}
