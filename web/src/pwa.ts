/// <reference types="vite-plugin-pwa/client" />
// Đăng ký service worker của app người thuê (phạm vi /app/). Gọi khi vào khu /app; trang mở đầu
// không đăng ký để khách chỉ xem trang không phải tải vỏ app. Bản dev không có service worker.
let started = false;

/** Hỏi bản mới bao lâu một lần khi app đang mở. */
const CHECK_MS = 2 * 60_000;

/** Đang lái hoặc đang chụp ảnh trả xe: tải lại trang lúc này là mất việc đang làm. */
const busy = () => /\/(lai|tra-xe)$/.test(location.pathname);

/** Bản mới đã sẵn sàng: tải lại ngay, đang bận thì chờ người thuê rời màn đó. */
function reloadWhenFree() {
  if (!busy()) return window.location.reload();
  window.setTimeout(reloadWhenFree, 2_000);
}

export function registerAppShell() {
  if (started || import.meta.env.DEV || !("serviceWorker" in navigator)) return;
  started = true;
  void import("virtual:pwa-register").then(({ registerSW }) =>
    registerSW({
      immediate: true,
      onNeedReload: reloadWhenFree,
      // Trình duyệt chỉ tự hỏi bản mới khi tải lại trang: app mở sẵn cả ngày thì vẫn chạy bản cũ.
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        const check = () => {
          if (document.visibilityState !== "visible" || busy()) return;
          void registration.update().catch(() => {});
        };
        document.addEventListener("visibilitychange", check);
        window.setInterval(check, CHECK_MS);
      },
    }),
  );
}
