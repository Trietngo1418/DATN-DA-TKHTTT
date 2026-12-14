// Khung các màn phụ của app người thuê (hồ sơ, đổi mật khẩu, mục menu chưa có màn): nút quay lại
// ở trái, chuông và ảnh đại diện ở phải, nội dung trong một thẻ trắng rộng tối đa 560px.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";
import { AccountBar, OfflineBanner } from "./AccountBar";

type AppPageProps = {
  documentTitle: string;
  headline: string;
  lede?: ReactNode;
  back: { to: string; label: string };
  /** Chuông và ảnh đại diện; màn dùng chung với nhân viên (đổi mật khẩu) thì tắt. */
  bar?: boolean;
  /** Màn nhiều cột trên laptop (Ví): thẻ trắng rộng tối đa 1040px thay vì 560px. */
  wide?: boolean;
  children: ReactNode;
};

export function AppPage({
  documentTitle,
  headline,
  lede,
  back,
  bar = true,
  wide = false,
  children,
}: AppPageProps) {
  return (
    <main className="min-h-dvh px-gutter-mobile pt-[calc(1rem+var(--offline-gap,0px))] pb-12 md:px-gutter-desktop md:pt-[calc(1.5rem+var(--offline-gap,0px))]">
      <title>{documentTitle}</title>
      <header className="flex items-center justify-between gap-3">
        <Link
          to={back.to}
          className="inline-flex min-h-touch items-center gap-2 rounded-nav bg-card py-1.5 pr-4 pl-3 text-button-md text-ink no-underline"
        >
          <Icon name="back" size={18} />
          {back.label}
        </Link>
        {bar ? <AccountBar /> : <OfflineBanner />}
      </header>
      <section
        className={cn(
          "mx-auto mt-8 w-full rounded-3xl bg-card p-card md:mt-16 md:p-10",
          wide ? "max-w-[1040px]" : "max-w-[560px]",
        )}
      >
        <h1 className="m-0 text-balance font-display-type text-display-xs uppercase leading-[1.04] text-ink">
          {headline}
        </h1>
        {lede ? (
          <div className="mt-3 text-pretty text-body-lg text-ink-secondary">{lede}</div>
        ) : null}
        <div className="mt-8">{children}</div>
      </section>
    </main>
  );
}
