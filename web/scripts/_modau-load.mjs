// Đo tải trang mở đầu (story 14.11) trên bản build: thời gian tới khung đầu, và mỗi chương đã tải xong trước khi máy
// quay tới chưa. Dùng: node scripts/_modau-load.mjs [base]  · NET=fast|slow|none  SCROLL=60 (giây kéo hết trang, 0 =
// kéo một phát xuống cuối)  PORTRAIT=1
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://127.0.0.1:5180";
const NETS = {
  // Cấu hình mạng như DevTools: 4G nhanh 9 Mbps, 60 ms; 4G chậm (Lighthouse di động) 1,6 Mbps, 150 ms.
  fast: { latency: 60, downloadThroughput: (9e6 / 8) | 0, uploadThroughput: (1.5e6 / 8) | 0 },
  slow: { latency: 150, downloadThroughput: (1.6e6 / 8) | 0, uploadThroughput: (750e3 / 8) | 0 },
};
const net = process.env.NET ?? "fast";
const scrollS = Number(process.env.SCROLL ?? 60);
const portrait = !!process.env.PORTRAIT;
const browser = await chromium.launch({ args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({
  viewport: portrait ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  deviceScaleFactor: portrait ? 2 : 1,
  serviceWorkers: "block",
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
if (NETS[net]) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NETS[net] });

const t0 = Date.now();
await page.goto(`${base}/mo-dau`, { waitUntil: "domcontentloaded" });
const tDom = Date.now() - t0;
await page.waitForFunction(() => (window.__modau?.frames ?? 0) > 0, null, {
  timeout: 300000,
  polling: 100,
});
const tFirst = Date.now() - t0;
await page.waitForFunction(
  () => Number(document.documentElement.dataset.modauReady ?? -1) >= 0,
  null,
  {
    timeout: 300000,
    polling: 100,
  },
);
const tReady0 = Date.now() - t0;
const kb0 = await page.evaluate(() => window.__modau?.kb);

// Kéo trang: đều trong `scrollS` giây, hoặc một phát xuống cuối.
const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const cam = new Map();
const got = new Map();
const tS = Date.now();
const steps = scrollS > 0 ? Math.round(scrollS * 5) : 1;
let i = 0;
for (;;) {
  const el = (Date.now() - tS) / 1000;
  if (i < steps) {
    i++;
    await page.evaluate((y) => window.scrollTo(0, y), Math.round((H * i) / steps));
  }
  const s = await page.evaluate(() => ({
    u: window.__modau?.u ?? 0,
    c: window.__modau?.chapter ?? 0,
    r: window.__modau?.ready ?? -1,
  }));
  for (let c = 0; c <= s.c; c++) if (!cam.has(c)) cam.set(c, el);
  for (let c = 0; c <= s.r; c++) if (!got.has(c)) got.set(c, el);
  if (s.u > 0.995 && got.has(7)) break;
  if (el > scrollS + 120) break;
  await page.waitForTimeout(200);
}
const kb = await page.evaluate(() => window.__modau?.kb);
const fps = await page.evaluate(() => window.__modau?.fps);
console.log(
  `mạng ${net}${portrait ? " · dọc 390" : " · ngang 1440"} · kéo ${scrollS ? `${scrollS} s` : "một phát"}\n` +
    `DOM ${tDom} ms · khung đầu ${tFirst} ms · chương 0 đủ mô hình ${tReady0} ms · tải lúc đó ${JSON.stringify(kb0)}`,
);
for (let c = 0; c < 8; c++) {
  const a = cam.get(c);
  const b = got.get(c);
  const late = a !== undefined && (b === undefined || b > a + 0.2);
  console.log(
    `  chương ${c}: máy tới ${a?.toFixed(1) ?? "—"} s · tải xong ${b?.toFixed(1) ?? "chưa"} s${late ? "  ← TẢI MUỘN" : ""}`,
  );
}
console.log(`cả lượt: ${JSON.stringify(kb)} · FPS cuối ${fps}`);
await browser.close();
