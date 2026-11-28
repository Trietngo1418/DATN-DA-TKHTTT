import { Button } from "@/components/Button";
import { ROUTE_ERROR_TEXT as T } from "@/copy/areas";

// Màn lỗi chung của mọi route: gói tải lười hỏng (tab cũ mở qua một lần triển khai mới)
// hay trang ném lỗi khi dựng. Thay màn lỗi tiếng Anh mặc định của React Router;
// không hiện chuỗi lỗi kỹ thuật lên màn.
export function RouteError() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1440px] flex-col justify-center px-gutter-mobile py-section md:px-gutter-desktop">
      <title>{T.documentTitle}</title>
      <h1 className="m-0 text-balance font-display-type text-display-sm uppercase text-ink">
        {T.headline}
      </h1>
      <p className="mt-4 max-w-[34rem] text-pretty text-body-lg text-ink-secondary">{T.note}</p>
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Button onClick={() => window.location.reload()}>{T.reload}</Button>
        <Button asChild variant="ghost">
          <a href="/">{T.home}</a>
        </Button>
      </div>
    </main>
  );
}
