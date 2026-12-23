// Khung chung của ba bước có bản đồ (chọn nơi đến, chọn xe, đang đi): điện thoại thì bản đồ ở trên và
// thẻ trắng ở dưới, nút chính dính đáy thẻ; laptop thì thẻ là cột trái cạnh thanh bên, bản đồ phủ phần
// còn lại. Một khung cho cả ba để người thuê luôn tìm thấy nút kế tiếp ở cùng một chỗ.
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Icon } from "@/components/Icon";
import { cn } from "@/lib/utils";
import { RenterRail, useHasRail } from "./RenterRail";
import { RenterTabs } from "./RenterTabs";

export function RideShell({
  title,
  map,
  back,
  corner,
  children,
  footer,
  tabs = false,
  overlays,
}: {
  title: string;
  map: ReactNode;
  back?: { to: string; label: string };
  /** Góc trên phải của bản đồ: chuông, hoặc nút Đăng nhập của Khách. */
  corner?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  tabs?: boolean;
  /** Hộp thoại, dải mất mạng. */
  overlays?: ReactNode;
}) {
  const rail = useHasRail();
  return (
    <main
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-card lg:grid lg:grid-cols-[420px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-4 lg:bg-canvas lg:p-4",
        rail && "lg:pl-[280px]",
      )}
    >
      <title>{title}</title>
      <RenterRail />
      <section className="relative h-[300px] max-h-[40dvh] min-h-[180px] shrink-0 overflow-hidden bg-map-base md:h-[42dvh] md:max-h-none lg:order-2 lg:h-auto lg:rounded-2xl">
        {/* Thẻ trắng đè 24px lên mép dưới: chừa chỗ để dòng ghi nguồn bản đồ không bị che. */}
        <div className="absolute inset-x-0 top-0 bottom-6 lg:bottom-0">{map}</div>
        {back ? (
          <Link
            to={back.to}
            aria-label={back.label}
            className="absolute top-[calc(0.875rem+var(--offline-gap,0px))] left-3.5 z-10 grid size-touch place-items-center rounded-full bg-card text-ink hover:bg-mist"
          >
            <Icon name="back" size={20} />
          </Link>
        ) : null}
        {corner ? (
          <div className="absolute top-[calc(0.875rem+var(--offline-gap,0px))] right-3.5 z-10">
            {corner}
          </div>
        ) : null}
      </section>
      <div className="relative z-10 -mt-6 flex min-h-0 flex-1 flex-col rounded-t-3xl bg-card lg:mt-0 lg:rounded-3xl">
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-3 md:px-8 lg:px-6 lg:pt-6">
          {children}
        </div>
        {footer ? (
          <div
            className={cn(
              "shrink-0 px-5 pt-2.5 md:px-8 lg:px-6 lg:pb-6",
              tabs ? "pb-3" : "pb-[max(1.125rem,env(safe-area-inset-bottom))]",
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
      {tabs ? <RenterTabs /> : null}
      {overlays}
    </main>
  );
}

/** Một dòng chọn nơi đến: cả dòng bấm được, quãng đường và dấu › ở bên phải. */
export function PlaceRow({
  name,
  detail,
  to,
  onClick,
  current = false,
}: {
  name: string;
  detail?: ReactNode;
  to?: string;
  onClick?: () => void;
  current?: boolean;
}) {
  const inner = (
    <>
      <span className="min-w-0 flex-1 text-pretty font-semibold">{name}</span>
      {detail ? (
        <span className="num shrink-0 text-body-md text-ink-secondary">{detail}</span>
      ) : null}
      <Icon name={current ? "check" : "chev"} size={18} className="shrink-0 text-ink-tertiary" />
    </>
  );
  const cls =
    "-mx-3 flex min-h-[54px] w-[calc(100%+1.5rem)] cursor-pointer items-center gap-3 rounded-lg px-3 text-left text-body-lg text-ink no-underline hover:bg-mist focus-visible:bg-mist";
  return (
    <li className="list-none border-line border-t first:border-t-0">
      {to ? (
        <Link to={to} className={cls}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className={cls} aria-pressed={current || undefined}>
          {inner}
        </button>
      )}
    </li>
  );
}
