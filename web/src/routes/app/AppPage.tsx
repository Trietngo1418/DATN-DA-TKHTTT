// Khung các màn phụ của app người thuê (hồ sơ, đổi mật khẩu, mục menu chưa có màn): nút quay lại
// ở trái, chuông ở phải, nội dung trong một thẻ trắng rộng tối đa 560px. Người thuê trên điện thoại
// thì màn trắng phẳng, thanh bốn mục ở đáy; màn gốc của một mục (Chuyến, Ví, Tài khoản) không có nút
// quay lại.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { SECTION_TEXT } from "@/copy/account";
import { TABS_TEXT } from "@/copy/ride";
import { cn } from "@/lib/utils";
import { AccountBar, OfflineBanner } from "./AccountBar";
import { APP_PATHS } from "./paths";
import { RAIL_GUTTER, RenterRail, useHasRail } from "./RenterRail";
import { RenterTabs, TABS_BOTTOM, TABS_GAP } from "./RenterTabs";

type AppPageProps = {
  documentTitle: string;
  headline: string;
  lede?: ReactNode;
  /** Màn gốc của một mục thì bỏ trống. */
  back?: { to: string; label: string };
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

/** Màn con của mục Tài khoản: Người thuê quay về đó, Khách (xem Bảng giá) về màn đầu. */
export function useAccountBack(): { to: string; label: string } {
  return useHasRail()
    ? { to: APP_PATHS.account, label: TABS_TEXT.account }
    : { to: APP_PATHS.map, label: SECTION_TEXT.back };
}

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
        rail && ["max-lg:bg-card", TABS_GAP],
      )}
    >
      <title>{documentTitle}</title>
      {rail ? <RenterRail /> : null}
      <header
        className={cn("flex items-center justify-between gap-3", rail && !back && "max-lg:hidden")}
      >
        {back ? (
          <Link
            to={back.to}
            className={cn(
              "inline-flex min-h-touch items-center gap-2 rounded-nav bg-card py-1.5 pr-4 pl-3 text-button-md text-ink no-underline",
              rail && "max-lg:-ml-3 lg:hidden",
              rail &&
                back.to !== APP_PATHS.map &&
                back.to !== APP_PATHS.account &&
                "lg:inline-flex",
            )}
          >
            <Icon name="back" size={18} />
            {back.label}
          </Link>
        ) : null}
        {bar ? <AccountBar className="ml-auto" /> : <OfflineBanner />}
      </header>
      <section
        className={cn(
          "mx-auto mt-8 w-full rounded-3xl bg-card p-card md:mt-16 md:p-10",
          wide ? "max-w-[1040px]" : "max-w-[560px]",
          rail && ["max-lg:rounded-none max-lg:p-0", back ? "max-lg:mt-3" : "max-lg:mt-2"],
          // Từ đỉnh thẻ (1rem + thanh 44px + 2rem) tới đáy màn: nút dính đáy dù nội dung ngắn.
          footer &&
            !rail &&
            "max-md:flex max-md:min-h-[calc(100dvh-5.75rem-var(--offline-gap,0px))] max-md:flex-col",
        )}
      >
        <h1 className="m-0 text-balance font-semibold text-ink text-title-page">{headline}</h1>
        {lede ? (
          <div className="mt-3 text-pretty text-body-lg text-ink-secondary">{lede}</div>
        ) : null}
        <div className={cn("mt-8", rail && "max-lg:mt-5", rail && footer && "max-lg:pb-20")}>
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              "flex flex-col gap-3 bg-card pt-3",
              rail
                ? [
                    "z-10 max-lg:fixed max-lg:inset-x-0 max-lg:px-gutter-mobile max-lg:pb-3 md:max-lg:px-gutter-desktop",
                    "lg:sticky lg:bottom-0 lg:-mx-10 lg:-mb-10 lg:rounded-b-3xl lg:px-10 lg:pb-10",
                    TABS_BOTTOM,
                  ]
                : "sticky bottom-0 -mx-card -mb-card mt-auto rounded-b-3xl px-card pb-[max(1rem,env(safe-area-inset-bottom))] md:-mx-10 md:-mb-10 md:px-10 md:pb-10",
              footerClassName,
            )}
          >
            {footer}
          </div>
        ) : null}
      </section>
      {rail ? <RenterTabs fixed /> : null}
    </main>
  );
}
