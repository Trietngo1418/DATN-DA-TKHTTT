/// <reference types="vite-plugin-pwa/client" />
// Đăng ký service worker của app người thuê (phạm vi /app/). Gọi khi vào khu /app; trang mở đầu
// không đăng ký để khách chỉ xem trang không phải tải vỏ app. Bản dev không có service worker.
let started = false;

/** Hỏi bản mới bao lâu một lần khi app đang mở. */
const CHECK_MS = 2 * 60_000;

export function registerAppShell() {
  if (started || import.meta.env.DEV || !("serviceWorker" in navigator)) return;
  started = true;
  void import("virtual:pwa-register").then(({ registerSW }) =>
    registerSW({
      immediate: true,
      // Trình duyệt chỉ tự hỏi bản mới khi tải lại trang: app mở sẵn cả ngày thì vẫn chạy bản cũ.
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        const check = () => {
          // Có bản mới thì trang tự tải lại, nên không hỏi lúc đang lái.
          if (document.visibilityState !== "visible" || location.pathname.endsWith("/lai")) return;
          void registration.update().catch(() => {});
        };
        document.addEventListener("visibilitychange", check);
        window.setInterval(check, CHECK_MS);
      },
    }),
  );
}
