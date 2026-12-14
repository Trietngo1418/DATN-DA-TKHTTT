/// <reference types="vite-plugin-pwa/client" />
// Đăng ký service worker của app người thuê (phạm vi /app/). Gọi khi vào khu /app; trang mở đầu
// không đăng ký để khách chỉ xem trang không phải tải vỏ app. Bản dev không có service worker.
let started = false;

export function registerAppShell() {
  if (started || import.meta.env.DEV || !("serviceWorker" in navigator)) return;
  started = true;
  void import("virtual:pwa-register").then(({ registerSW }) => registerSW({ immediate: true }));
}
