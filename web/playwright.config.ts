import { defineConfig, devices } from "@playwright/test";

// Chạy trên bản build (vite preview), vì chỉ bản build mới tách gói theo khu.
// Hai khổ của dự án: điện thoại 360 px và laptop 1366 px.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  reporter: "list",
  // GPU của máy (nếu có): trang mở đầu dựng cảnh 3D thật, vẽ bằng CPU thì rất chậm.
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: { args: ["--enable-gpu", "--ignore-gpu-blocklist"] },
  },
  projects: [
    {
      name: "laptop-1366",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 860 } },
    },
    {
      name: "phone-360",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 780 }, hasTouch: true },
    },
  ],
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
});
