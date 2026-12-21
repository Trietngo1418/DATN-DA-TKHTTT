import { Button } from "@/components/Button";
import { ROUTE_ERROR_TEXT as T } from "@/copy/areas";

// Màn lỗi chung của mọi route: gói tải lười hỏng (tab cũ mở qua một lần triển khai mới)
// hay trang ném lỗi khi dựng. Thay màn lỗi tiếng Anh mặc định của React Router;
// không hiện chuỗi lỗi kỹ thuật lên màn. Tên màn là chữ thường 22px như mọi màn làm việc;
// lối về là bản đồ của khu đang mở (người đang thuê cần bản đồ xe, không cần trang giới thiệu).

/** Lối về theo khu: /app về bản đồ xe, /admin về bản đồ đội xe, chỗ khác về trang mở đầu. */
function homeOf(pathname: string): { href: string; label: string } {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return { href: "/admin", label: T.homeAdmin };
  }
  if (pathname === "/app" || pathname.startsWith("/app/")) {
    return { href: "/app", label: T.homeApp };
  }
  return { href: "/", label: T.home };
}

export function RouteError() {
  const home = homeOf(window.location.pathname);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col justify-center px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      <h1 className="m-0 text-balance font-semibold text-ink text-title-page">{T.headline}</h1>
      <p className="mt-2 text-pretty text-body-lg text-ink-secondary">{T.note}</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => window.location.reload()}>{T.reload}</Button>
        <Button asChild variant="ghost">
          <a href={home.href}>{home.label}</a>
        </Button>
      </div>
    </main>
  );
}
