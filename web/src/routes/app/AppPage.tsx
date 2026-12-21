// Khung các màn phụ của app người thuê (hồ sơ, đổi mật khẩu, mục menu chưa có màn): nút quay lại
// ở trái, chuông và ảnh đại diện ở phải, nội dung trong một thẻ trắng rộng tối đa 560px.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";
import { AccountBar, OfflineBanner } from "./AccountBar";
import { RAIL_GUTTER, RenterRail, useHasRail } from "./RenterRail";

type AppPageProps = {
  documentTitle: string;
  headline: string;
  lede?: ReactNode;
  back: { to: string; label: string };
  /** Chuông và ảnh đại diện; màn dùng chung với nhân viên (đổi mật khẩu) thì tắt. */
  bar?: boolean;
  /** Màn nhiều cột trên laptop (Ví): thẻ trắng rộng tối đa 1040px thay vì 560px. */
  wide?: boolean;
  /**
   * Cụm nút chính dính đáy (Ví, Nạp tiền). Điện thoại: thẻ kéo dài tới đáy màn nên nút luôn nằm sát
   * đáy, kể cả khi nội dung ngắn; cụm nút bo theo góc dưới của thẻ.
   */
  footer?: ReactNode;
  /** Lớp thêm cho cụm nút đáy (Ví ẩn ở khổ rộng vì nút đã ở cột trái). */
  footerClassName?: string;
  children: ReactNode;
};

export function AppPage({
  documentTitle,
  headline,
  lede,
  back,
  bar = true,
  wide = false,
  footer,
  footerClassName,
  children,
}: AppPageProps) {
  // Laptop (story 4.18): Người thuê có thanh bên trái; nút "Về bản đồ xe" thừa vì thanh đã có mục đó.
  const rail = useHasRail() && bar;
  return (
    <main
      className={cn(
        "min-h-dvh px-gutter-mobile pt-[calc(1rem+var(--offline-gap,0px))] pb-12 md:px-gutter-desktop md:pt-[calc(1.5rem+var(--offline-gap,0px))]",
        rail && RAIL_GUTTER,
        footer && "max-md:pb-0",
      )}
    >
      <title>{documentTitle}</title>
      {rail ? <RenterRail /> : null}
      <header className="flex items-center justify-between gap-3">
        <Link
          to={back.to}
          className={cn(
            "inline-flex min-h-touch items-center gap-2 rounded-nav bg-card py-1.5 pr-4 pl-3 text-button-md text-ink no-underline",
            rail && back.to === "/app" && "lg:hidden",
          )}
        >
          <Icon name="back" size={18} />
          {back.label}
        </Link>
        {bar ? <AccountBar className="ml-auto" /> : <OfflineBanner />}
      </header>
      <section
        className={cn(
          "mx-auto mt-8 w-full rounded-3xl bg-card p-card md:mt-16 md:p-10",
          wide ? "max-w-[1040px]" : "max-w-[560px]",
          // Từ đỉnh thẻ (1rem + thanh 44px + 2rem) tới đáy màn: nút dính đáy dù nội dung ngắn.
          footer &&
            "max-md:flex max-md:min-h-[calc(100dvh-5.75rem-var(--offline-gap,0px))] max-md:flex-col",
        )}
      >
        <h1 className="m-0 text-balance font-semibold text-ink text-title-page">{headline}</h1>
        {lede ? (
          <div className="mt-3 text-pretty text-body-lg text-ink-secondary">{lede}</div>
        ) : null}
        <div className="mt-8">{children}</div>
        {footer ? (
          <div
            className={cn(
              "sticky bottom-0 -mx-card -mb-card mt-auto flex flex-col gap-3 rounded-b-3xl bg-card px-card pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:-mx-10 md:-mb-10 md:px-10 md:pb-10",
              footerClassName,
            )}
          >
            {footer}
          </div>
        ) : null}
      </section>
    </main>
  );
}
