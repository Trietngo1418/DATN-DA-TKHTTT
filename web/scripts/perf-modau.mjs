// Đo trang mở đầu mới `/mo-dau` (story 14.11): thời gian tới khi chương vẽ được, dung lượng mô hình đã tải, FPS
// trung bình 5 giây khi cảnh đứng ở điểm đặt máy của chương (chuyển động nền vẫn chạy). Hai cấu hình:
// - laptop: 1440 × 900, tỉ lệ điểm ảnh 1, không giới hạn;
// - điện thoại tầm trung (giả lập): 390 × 844, tỉ lệ điểm ảnh 2, CPU chậm 4 lần, mạng 4G (9 Mbit/s, trễ 150 ms).
//   GPU không giả lập được: FPS khổ dọc là cận trên, phải đối chiếu máy thật.
// Cần máy có GPU và một máy chủ web đang chạy. Dùng: node scripts/perf-modau.mjs [baseURL] [thư mục ảnh]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5173";
const out = process.argv[3];
if (out) mkdirSync(out, { recursive: true });
const CHAPTERS = (process.env.CHAPTERS ?? "sang-nay,bai-ky-tuc-xa,mo-khoa,qua-cau").split(",");
const IDS = [
  "sang-nay",
  "bai-ky-tuc-xa",
  "mo-khoa",
  "qua-cau",
  "toi-lop",
  "ra-duong-lon",
  "sang-co-so-b-a",
  "ban-do-xe",
];
const CONFIGS = [
  { name: "laptop", width: 1440, height: 900, dpr: 1, cpu: 1, net: null },
  {
    name: "dien-thoai",
    width: 390,
    height: 844,
    dpr: 2,
    cpu: 4,
    net: { latency: 150, downloadThroughput: (9e6 / 8) | 0, uploadThroughput: (2e6 / 8) | 0 },
  },
];

const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const rows = [];
try {
  for (const cfg of CONFIGS) {
    for (const id of CHAPTERS) {
      // Mỗi chương một ngữ cảnh mới: bộ nhớ đệm trống, như lượt xem đầu mở thẳng `/mo-dau#<chương>`.
      const ctx = await browser.newContext({
        viewport: { width: cfg.width, height: cfg.height },
        deviceScaleFactor: cfg.dpr,
        isMobile: cfg.dpr > 1,
        hasTouch: cfg.dpr > 1,
      });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      if (cfg.net) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...cfg.net });
      if (cfg.cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cfg.cpu });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const idx = IDS.indexOf(id);
      const t0 = Date.now();
      await page.goto(`${base}/mo-dau?c=${id}&do=1`, { waitUntil: "load" });
      let readyS = null;
      try {
        await page.waitForFunction(
          (i) => Number(document.documentElement.dataset.modauReady ?? -1) >= i && (window.__modau?.frames ?? 0) > 5,
          idx,
          { timeout: 180_000, polling: 100 },
        );
        readyS = (Date.now() - t0) / 1000;
      } catch {
        errors.push("chưa vẽ được sau 180 s");
      }
      // Chờ tải nền và biên dịch shader xong rồi mới đếm khung.
      await page.waitForTimeout(4000);
      const f0 = await page.evaluate(() => ({ n: window.__modau?.frames ?? 0, t: performance.now() }));
      await page.waitForTimeout(5000);
      const f1 = await page.evaluate(() => ({ n: window.__modau?.frames ?? 0, t: performance.now() }));
      const fps = Math.round(((f1.n - f0.n) * 1000) / (f1.t - f0.t));
      const kb = await page.evaluate(() => window.__modau?.kb);
      if (out) await page.screenshot({ path: join(out, `${id}-${cfg.width}.png`) });
      rows.push({ cau_hinh: cfg.name, chuong: id, ve_duoc_s: readyS, fps, glb_kb: kb?.body, tep: kb?.files, loi: errors.join(" | ") });
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
console.table(rows);
if (out) writeFileSync(join(out, "perf.json"), JSON.stringify(rows, null, 2));
