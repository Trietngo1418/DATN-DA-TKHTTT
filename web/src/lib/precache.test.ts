import { describe, expect, it } from "vitest";
import { keepForRenter, renterFiles, type ViteManifest } from "./precache";

// Đồ thị thu nhỏ theo build thật: gói three.js dùng chung mang tên "Fleet", màn app import tĩnh
// một gói tên "landing" (chữ thương hiệu), web quản trị và trang mở đầu chỉ tới bằng import động.
const manifest: ViteManifest = {
  "index.html": {
    file: "assets/index-a.js",
    isEntry: true,
    css: ["assets/index-a.css"],
    imports: ["_Icon-a.js"],
    dynamicImports: [
      "src/routes/app/index.tsx",
      "src/routes/account/Login.tsx",
      "src/routes/admin/index.tsx",
      "src/routes/landing/index.tsx",
      "virtual:pwa-register",
    ],
  },
  "_Icon-a.js": { file: "assets/Icon-a.js" },
  "_landing-a.js": { file: "assets/landing-a.js" },
  "_Fleet-a.js": { file: "assets/Fleet-a.js" },
  "_MapView-a.js": {
    file: "assets/MapView-a.js",
    css: ["assets/MapView-a.css"],
    imports: ["_maplibre-a.js"],
  },
  "_maplibre-a.js": { file: "assets/maplibre-a.js" },
  "virtual:pwa-register": { file: "assets/pwa-register-a.js" },
  "src/routes/app/index.tsx": {
    file: "assets/app-a.js",
    imports: ["_MapView-a.js", "_landing-a.js"],
    dynamicImports: ["src/routes/app/Scan.tsx"],
  },
  "src/routes/app/Scan.tsx": {
    file: "assets/Scan-a.js",
    dynamicImports: ["node_modules/qr-scanner/qr-scanner-worker.min.js"],
  },
  "node_modules/qr-scanner/qr-scanner-worker.min.js": { file: "assets/qr-worker-a.js" },
  "src/routes/account/Login.tsx": { file: "assets/Login-a.js" },
  "src/routes/admin/index.tsx": {
    file: "assets/admin-a.js",
    imports: ["_MapView-a.js"],
    dynamicImports: ["src/routes/admin/fleet/FleetScene.tsx"],
  },
  "src/routes/admin/fleet/FleetScene.tsx": {
    file: "assets/FleetScene-a.js",
    imports: ["_Fleet-a.js"],
  },
  "src/routes/landing/index.tsx": { file: "assets/landing-b.js", imports: ["_Fleet-a.js"] },
};

describe("Danh sách lưu sẵn của app người thuê", () => {
  const files = renterFiles(manifest);

  it("giữ mọi gói app nạp, kể cả gói dùng chung mang tên khu khác", () => {
    for (const f of [
      "assets/index-a.js",
      "assets/index-a.css",
      "assets/Icon-a.js",
      "assets/app-a.js",
      "assets/MapView-a.css",
      "assets/maplibre-a.js",
      "assets/landing-a.js",
      "assets/Scan-a.js",
      "assets/qr-worker-a.js",
      "assets/Login-a.js",
      "assets/pwa-register-a.js",
    ])
      expect(files.has(f), f).toBe(true);
  });

  it("bỏ web quản trị, trang mở đầu và gói three.js", () => {
    for (const f of [
      "assets/admin-a.js",
      "assets/FleetScene-a.js",
      "assets/Fleet-a.js",
      "assets/landing-b.js",
    ])
      expect(files.has(f), f).toBe(false);
  });

  it("chỉ lọc JS, CSS; index.html, phông, biểu tượng luôn giữ", () => {
    expect(keepForRenter("assets/admin-a.js", files)).toBe(false);
    expect(keepForRenter("assets/app-a.js", files)).toBe(true);
    expect(keepForRenter("index.html", files)).toBe(true);
    expect(keepForRenter("assets/be-vietnam-pro-400.woff2", files)).toBe(true);
    expect(keepForRenter("pwa/apple-touch-icon.png", files)).toBe(true);
  });
});
