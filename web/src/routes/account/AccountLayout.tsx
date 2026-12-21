// Khung chung của các màn tài khoản (đăng nhập, đăng ký, kích hoạt, quên và đặt mật khẩu,
// điều khoản): viên thuốc tên dịch vụ ở trên, một thẻ trắng giữa nền xám, rộng tối đa 480px.
// Form đặt thẳng trong thẻ, không lồng khối nền thứ hai; thẻ cao vừa nội dung. Khoảng cách trên
// điện thoại giữ gọn để nút chính nằm trong khung đầu ở khổ 360x740 (audit 21/12).
import type { ReactNode } from "react";
import { Link } from "react-router";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/Button";
import { ACCOUNT_BRAND, ACCOUNT_LAYOUT_TEXT as T } from "@/copy/account";
import { cn } from "@/lib/utils";

type AccountLayoutProps = {
  documentTitle: string;
  headline: string;
  lede?: ReactNode;
  children: ReactNode;
  /** Lối phụ dưới thẻ, ví dụ lối sang màn đăng nhập. */
  footer?: ReactNode;
  /** Tắt tên dịch vụ trên viên thuốc khi tiêu đề màn đã là tên dịch vụ (màn Đăng nhập). */
  brandInPill?: boolean;
  /** Nút "Bản đồ xe" góc trên. Tắt khi màn mở từ web quản trị (nhân viên không thuê xe). */
  mapLink?: boolean;
};

export function AccountLayout({
  documentTitle,
  headline,
  lede,
  children,
  footer,
  brandInPill = true,
  mapLink = true,
}: AccountLayoutProps) {
  return (
    <main className="min-h-dvh px-gutter-mobile pt-4 pb-12 md:px-gutter-desktop md:pt-6">
      <title>{documentTitle}</title>
      <header className="flex items-center justify-between gap-3">
        <Link
          to="/"
          aria-label={T.home}
          className={cn(
            "inline-flex items-center gap-3 rounded-nav bg-card py-1.5 pr-1.5 pl-1.5 font-display-type text-[22px] uppercase leading-none text-ink no-underline",
            brandInPill && "sm:pr-5",
          )}
        >
          <BrandMark />
          {brandInPill ? <span className="hidden sm:inline">{ACCOUNT_BRAND}</span> : null}
        </Link>
        {mapLink ? (
          <Button asChild variant="ghost" size="md" className="bg-card">
            <Link to="/app">{T.map}</Link>
          </Button>
        ) : null}
      </header>
      <section className="mx-auto mt-5 w-full max-w-[480px] rounded-3xl bg-card p-card md:mt-16 md:p-10">
        <h1 className="m-0 text-balance font-semibold text-ink text-title-page">{headline}</h1>
        {lede ? (
          <div className="mt-2 text-pretty text-body-lg text-ink-secondary">{lede}</div>
        ) : null}
        <div className="mt-6 md:mt-8">{children}</div>
      </section>
      {footer ? (
        <div className="mx-auto mt-6 flex w-full max-w-[480px] flex-wrap items-center justify-center gap-x-2 text-body-md text-ink-secondary">
          {footer}
        </div>
      ) : null}
    </main>
  );
}

/** Thông báo lỗi của cả biểu mẫu (lỗi từ máy chủ). Đọc ngay nhờ role="alert". */
export function FormAlert({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-md bg-danger-surface px-4 py-3 text-body-md text-danger-strong",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Ghi chú trạng thái (đã gửi thư, đã lưu): chấm xanh và câu, không khối nền lồng trong thẻ. */
export function FormNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("flex items-start gap-2.5 text-body-md text-ink", className)}>
      <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-status-available" />
      <span className="min-w-0 text-pretty">{children}</span>
    </div>
  );
}
