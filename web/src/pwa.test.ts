import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// `injectRegister: false` khiến vite-plugin-pwa không tự bật hai cờ này dù registerType là autoUpdate:
// thiếu chúng thì bản mới tải xong vẫn nằm chờ, người thuê tải lại trang bao nhiêu lần cũng ra bản cũ.
describe("bản mới của app thay bản cũ ngay", () => {
  const config = readFileSync("vite.config.ts", "utf8");
  it.each(["skipWaiting: true", "clientsClaim: true"])("service worker bật %s", (flag) => {
    expect(config).toContain(flag);
  });
});
