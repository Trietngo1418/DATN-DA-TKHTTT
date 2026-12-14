import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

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

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { proxy: PROXY_RULES },
  build: { manifest: true },
  // Vitest chỉ chạy test đơn vị trong src/; e2e/ là của Playwright.
  test: { include: ["src/**/*.test.ts"] },
});
