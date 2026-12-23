// Thanh bốn mục ở đáy màn điện thoại của Người thuê (23/12): Đi xe, Chuyến, Ví, Tài khoản. Laptop đã
// có thanh bên trái (RenterRail) nên ẩn. Đang có Chuyến thì mục "Đi xe" chính là chuyến đó, và khi
// đang ở mục khác thì có chấm xanh nhắc. Không hiện ở các bước phải làm liền tay (chọn xe, quét, chụp
// ảnh, mở khóa, trả xe).
import { Link, useLocation } from "react-router";
import { useCurrentTrip } from "@/api/trips";
import { Icon, type IconName } from "@/components/Icon";
import { TABS_TEXT as T } from "@/copy/ride";
import { cn } from "@/lib/utils";
import { RENTER_PATHS } from "./menu";
import { APP_PATHS } from "./paths";
import { useHasRail } from "./RenterRail";

export type TabKey = "ride" | "trips" | "wallet" | "account";

/** Mục đang ở theo đường dẫn; màn con (Nạp tiền, Chi tiết chuyến, Trợ giúp...) thuộc mục cha. */
export function activeTab(pathname: string): TabKey {
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  if (under(RENTER_PATHS.trips)) return "trips";
  if (under(RENTER_PATHS.wallet)) return "wallet";
  if (
    [
      APP_PATHS.account,
      RENTER_PATHS.support,
      RENTER_PATHS.tariffs,
      RENTER_PATHS.help,
      RENTER_PATHS.profile,
      "/app/doi-mat-khau",
    ].some(under)
  )
    return "account";
  return "ride";
}

const TABS: readonly { key: TabKey; icon: IconName; to: string }[] = [
  { key: "ride", icon: "pin", to: APP_PATHS.map },
  { key: "trips", icon: "clock", to: RENTER_PATHS.trips },
  { key: "wallet", icon: "wallet", to: RENTER_PATHS.wallet },
  { key: "account", icon: "user", to: APP_PATHS.account },
];

/** Chiều cao thanh, để trang cuộn chừa chỗ ở đáy. */
export const TABS_GAP = "max-lg:pb-[calc(4.5rem+env(safe-area-inset-bottom))]";
export const TABS_BOTTOM = "max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))]";

export function RenterTabs({ fixed = false }: { fixed?: boolean }) {
  const renter = useHasRail();
  const { pathname } = useLocation();
  const trip = useCurrentTrip(renter).data ?? null;
  if (!renter) return null;
  const active = activeTab(pathname);
  return (
    <nav
      aria-label={T.nav}
      className={cn(
        "z-20 shrink-0 border-line border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden",
        fixed && "fixed inset-x-0 bottom-0",
      )}
    >
      <ul className="m-0 grid h-16 list-none grid-cols-4 p-0 px-1.5">
        {TABS.map((t) => {
          const on = t.key === active;
          const riding = t.key === "ride" && !!trip;
          return (
            <li key={t.key}>
              <Link
                to={riding ? APP_PATHS.trip : t.to}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center gap-1 rounded-lg text-[13px] leading-none no-underline",
                  on ? "font-semibold text-ink" : "text-ink-tertiary hover:text-ink",
                )}
              >
                <span className="relative">
                  <Icon name={t.icon} size={22} />
                  {riding && !on ? (
                    <span className="absolute -top-0.5 -right-1.5 size-3 rounded-full border-2 border-card bg-status-available">
                      <span className="sr-only">{T.riding}</span>
                    </span>
                  ) : null}
                </span>
                {T[t.key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
