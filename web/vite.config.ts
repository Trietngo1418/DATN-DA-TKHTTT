import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { keepForRenter, renterFiles } from "./src/lib/precache";

// Luật proxy dùng chung với test (proxy.test.ts) để chắc /api, /docs, /redoc, /openapi.json
// đi tới backend như Caddy làm khi chạy compose.
// API_PROXY đổi đích khi cổng 8000 của máy bận: ví dụ API_PROXY=http://127.0.0.1:8080 đi qua Caddy của compose.
const API_TARGET = process.env.API_PROXY || "http://127.0.0.1:8000";
export const PROXY_RULES = {
  // Cùng origin khi phát triển: /api đi thẳng tới backend chạy ở máy.
  "^/api(/|\\?|$)": { target: API_TARGET, changeOrigin: false },
  // Swagger và OpenAPI của backend (NFR-17). Dấu chấm phải thoát: chỉ đúng "/openapi.json".
  "^/(docs|redoc|openapi\\.json)(/|\\?|$)": {
    target: API_TARGET,
    changeOrigin: false,
  },
} as const;

// PWA của app người thuê (AD-25, UX-DR29): phạm vi /app/, service worker chỉ lưu vỏ ứng dụng
// (index.html, JS, CSS, biểu tượng). Dữ liệu API, ô bản đồ, mô hình 3D không lưu đệm: mất mạng thì
// vỏ vẫn mở và hiện dải báo. App tự đăng ký service worker (src/pwa.ts), trang mở đầu thì không.
const pwa = VitePWA({
  injectRegister: false,
  registerType: "autoUpdate",
  // Manifest tải kèm cookie: qua tunnel ngrok miễn phí, cookie "đã qua trang cảnh báo" mới tới
  // được, không thì trình duyệt nhận trang HTML thay cho manifest (story 1.11).
  useCredentials: true,
  scope: "/app/",
  manifest: {
    id: "/app/",
    name: "Xe hai bánh UEH",
    short_name: "Xe UEH",
    description: "Thuê xe đạp, xe đạp điện và scooter điện ở Cơ sở N.",
    lang: "vi",
    scope: "/app/",
    start_url: "/app/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#e5e5e5",
    theme_color: "#0d0d0c",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/pwa/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  },
  workbox: {
    // Biểu tượng trong manifest được plugin tự thêm vào danh sách lưu sẵn.
    globPatterns: ["index.html", "assets/*.{js,css,woff2}", "pwa/apple-touch-icon.png"],
    // Chỉ giữ gói JS, CSS mà app người thuê nạp, lần theo manifest build (src/lib/precache.ts):
    // gói three.js (1,4 MB), web quản trị, trang mở đầu không thuộc vỏ app (story 15.1).
    manifestTransforms: [
      async (entries) => {
        const path = fileURLToPath(new URL("./dist/.vite/manifest.json", import.meta.url));
        if (!existsSync(path)) return { manifest: entries, warnings: [`thiếu ${path}`] };
        const files = renterFiles(JSON.parse(readFileSync(path, "utf8")));
        return { manifest: entries.filter((e) => keepForRenter(e.url, files)) };
      },
    ],
    maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    navigateFallback: "/index.html",
    navigateFallbackAllowlist: [/^\/app\//],
    runtimeCaching: [],
    cleanupOutdatedCaches: true,
    // Phải ghi rõ: `injectRegister: false` khiến plugin không tự bật hai cờ này dù là autoUpdate, bản mới
    // tải xong sẽ nằm chờ tới khi đóng hết tab app, tải lại trang vẫn ra bản cũ (22/12).
    skipWaiting: true,
    clientsClaim: true,
  },
});

/** Mã băm nội dung của từng GLB trong `public/models`, gắn vào URL lúc build (`src/three/models.ts`): Caddy cho trình duyệt
 * giữ tệp này một ngày, thiếu mã thì người đã vào trang vẫn thấy mô hình cũ sau khi dựng lại. */
function modelVersions(): Record<string, string> {
  const dir = fileURLToPath(new URL("./public/models/", import.meta.url));
  const out: Record<string, string> = {};
  for (const f of readdirSync(dir, { recursive: true }) as string[])
    if (f.endsWith(".glb"))
      out[f.replaceAll("\\", "/")] = createHash("md5")
        .update(readFileSync(dir + f))
        .digest("hex")
        .slice(0, 8);
  return out;
}

export default defineConfig(({ command }) => ({
  define: { __MODEL_VERSIONS__: JSON.stringify(command === "build" ? modelVersions() : {}) },
  plugins: [react(), tailwindcss(), pwa],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { proxy: PROXY_RULES },
  build: { manifest: true },
  // Vitest chỉ chạy test đơn vị trong src/; e2e/ là của Playwright.
  test: { include: ["src/**/*.test.ts"] },
}));
